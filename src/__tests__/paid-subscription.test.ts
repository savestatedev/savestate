import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

import accountHandler from '../../api/account.js';
import webhook from '../../api/webhook.js';

const db = new DatabaseSync(':memory:');
const constructEvent = vi.fn();
const retrieve = vi.fn();
const listLineItems = vi.fn();
vi.mock('../../api/lib/stripe-client.js', () => ({
  getStripe: () => ({ webhooks: { constructEvent }, subscriptions: { retrieve }, checkout: { sessions: { listLineItems } } }),
}));
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: string[]) => {
    // Run the actual account mutations locally, skipping Postgres schema setup.
    const sql = parts.join('?');
    if (sql.includes('SELECT * FROM key_claims WHERE id')) {
      return values[0] === '11111111-1111-4111-8111-111111111111' ? [{ stripe_session_id: 'original' }] : [];
    }
    if (/^\s*UPDATE accounts/i.test(sql)) {
      db.prepare(sql.replace('NOW()', 'CURRENT_TIMESTAMP')).run(...values);
    }
    if (/^\s*SELECT (?:\*|1) FROM accounts/i.test(sql)) {
      return db.prepare(sql).all(...values);
    }
    return [];
  },
}));

db.exec(`CREATE TABLE accounts (stripe_customer_id, stripe_subscription_id,
  stripe_status, tier, storage_limit_bytes, updated_at, api_key, storage_used_bytes)`);
beforeEach(() => {
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'configured-for-mock');
  retrieve.mockReset();
  listLineItems.mockReset();
  vi.stubEnv('DATABASE_URL', 'local');
  db.exec(`DELETE FROM accounts;
    INSERT INTO accounts VALUES ('cus', 'current', 'active', 'team', 100, NULL, 'ss_live_fixture', 0)`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  db.close();
});

async function deliver(type: string, object: object, expectedStatus = 200) {
  if (type === 'customer.subscription.updated') retrieve.mockResolvedValue(object);
  constructEvent.mockReturnValueOnce({ type, livemode: true, data: { object } });
  const req = Object.assign(Readable.from(['{}']), { method: 'POST', headers: {} });
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await webhook(req as VercelRequest, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(expectedStatus);
  return db.prepare('SELECT stripe_status, tier, storage_limit_bytes FROM accounts').get();
}

it('keeps the new paid plan when an older subscription is canceled', async () => {
  const cancel = (id: string) => deliver('customer.subscription.deleted', { customer: 'cus', id });
  expect(await cancel('old')).toEqual({ stripe_status: 'active', tier: 'team', storage_limit_bytes: 100 });
  expect(await cancel('current')).toEqual({ stripe_status: 'canceled', tier: 'free', storage_limit_bytes: 0 });
});

it('ignores plan updates for the previous subscription', async () => {
  const account = await deliver('customer.subscription.updated', {
    customer: 'cus', id: 'old', status: 'active',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDks7Q6SHO' } }] },
  });
  expect(account?.tier).toBe('team');
});

it('only marks the current subscription past due for its own failed invoice', async () => {
  retrieve.mockResolvedValue({ status: 'past_due' });
  const fail = (subscription: string) => deliver('invoice.payment_failed', {
    customer: 'cus', parent: { subscription_details: { subscription } },
  });
  expect((await fail('old'))?.stripe_status).toBe('active');
  expect((await fail('current'))?.stripe_status).toBe('past_due');
});

it('restores agent Pro storage when an unpaid subscription becomes active again', async () => {
  const update = (status: string) => deliver('customer.subscription.updated', {
    customer: 'cus', id: 'current', status,
    metadata: { source: 'agent_v1_keys', product: 'pro', claim_id: 'claim' },
    items: { data: [{ price: { id: 'price_inline' } }] },
  });
  db.prepare("UPDATE accounts SET tier = 'pro', storage_limit_bytes = ?").run(10 * 1024 ** 3);
  expect((await update('unpaid'))?.tier).toBe('free');
  expect(await update('active')).toEqual({
    stripe_status: 'active', tier: 'pro', storage_limit_bytes: 10 * 1024 ** 3,
  });
});

it('does not restore Pro for an unrelated inline price', async () => {
  db.exec("UPDATE accounts SET tier = 'free', storage_limit_bytes = 0");
  const account = await deliver('customer.subscription.updated', {
    customer: 'cus', id: 'current', status: 'active',
    metadata: { product: 'pro' },
    items: { data: [{ price: { id: 'price_inline' } }] },
  });
  expect(account?.tier).toBe('free');
});

it('keeps Pro storage until a past-due Team upgrade becomes active', async () => {
  const update = (status: string) => deliver('customer.subscription.updated', {
    customer: 'cus', id: 'current', status,
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  db.prepare("UPDATE accounts SET tier = 'pro', storage_limit_bytes = ?").run(10 * 1024 ** 3);
  retrieve.mockResolvedValueOnce({ status: 'past_due' });
  expect(await update('past_due')).toEqual({
    stripe_status: 'past_due', tier: 'pro', storage_limit_bytes: 10 * 1024 ** 3,
  });
  expect(await update('active')).toEqual({
    stripe_status: 'active', tier: 'team', storage_limit_bytes: 50 * 1024 ** 3,
  });
});

async function login() {
  const req = { method: 'GET', headers: { authorization: 'Bearer ss_live_fixture' } };
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await accountHandler(req as VercelRequest, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(200);
  return res.json.mock.calls[0][0];
}

it('keeps paid Team login active when an incomplete update arrives after checkout', async () => {
  await deliver('customer.subscription.updated', {
    customer: 'cus', id: 'current', status: 'incomplete',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', features: expect.arrayContaining(['cloud-storage']),
  });
});

it.each(['trialing', 'paused'])('keeps paid Team login active after a delayed %s update', async status => {
  const subscription = {
    customer: 'cus', id: 'current',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  retrieve.mockResolvedValueOnce({ ...subscription, status: 'active' });
  await deliver('customer.subscription.updated', { ...subscription, status });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', features: expect.arrayContaining(['cloud-storage']),
  });

  // A confirmed pause or trial must still restrict access.
  await deliver('customer.subscription.updated', { ...subscription, status });
  expect(await login()).toMatchObject({ status, tier: 'free' });
});

it('returns the existing Pro plan at login during a past-due Team upgrade', async () => {
  db.prepare("UPDATE accounts SET tier = 'pro', storage_limit_bytes = ?").run(10 * 1024 ** 3);
  const subscription = {
    customer: 'cus', id: 'current',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  retrieve.mockResolvedValueOnce({ status: 'past_due' });
  await deliver('customer.subscription.updated', { ...subscription, status: 'past_due' });
  expect(await login()).toMatchObject({
    status: 'past_due', tier: 'pro', storage: { limit: 10 * 1024 ** 3 },
    features: expect.arrayContaining(['cloud-storage']),
  });
  await deliver('customer.subscription.updated', { ...subscription, status: 'unpaid' });
  expect(await login()).toMatchObject({ status: 'unpaid', tier: 'free', storage: { limit: 0 } });
});

it('restores Team at login when a failed invoice retry first reveals successful payment', async () => {
  const subscription = {
    customer: 'cus', id: 'current',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  await deliver('customer.subscription.updated', { ...subscription, status: 'unpaid' });
  expect(await login()).toMatchObject({ tier: 'free', storage: { limit: 0 } });

  retrieve.mockResolvedValueOnce({ ...subscription, status: 'active' });
  await deliver('invoice.payment_failed', { customer: 'cus', subscription: 'current' });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
});

it('acknowledges missing prices for a replaced subscription even when the buyer is on Free', async () => {
  await deliver('customer.subscription.updated', { customer: 'cus', id: 'current', status: 'unpaid' });
  retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [] } });
  await deliver('invoice.payment_failed', { customer: 'cus', subscription: 'old' });
  expect(await login()).toMatchObject({ tier: 'free', storage: { limit: 0 } });
});

it('retries a delayed failed invoice when missing prices leave a recovered buyer on Free', async () => {
  const invoice = { customer: 'cus', subscription: 'current' };
  await deliver('customer.subscription.updated', { customer: 'cus', id: 'current', status: 'unpaid' });
  retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [] } });
  await deliver('invoice.payment_failed', invoice, 500);
  expect(await login()).toMatchObject({ tier: 'free', storage: { limit: 0 } });

  retrieve.mockResolvedValueOnce({
    status: 'active', items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  await deliver('invoice.payment_failed', invoice);
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
});

it('retries a stale failed invoice before partial pricing cuts Team storage to Pro', async () => {
  const invoice = { customer: 'cus', subscription: 'current' };
  const pro = { price: { id: 'price_1SuN4PEJ7b5sfPTDks7Q6SHO' } };
  const team = { price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } };
  db.prepare('UPDATE accounts SET storage_limit_bytes = ?').run(50 * 1024 ** 3);
  retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [pro, { price: null }] } });
  await deliver('invoice.payment_failed', invoice, 500);
  expect(await login()).toMatchObject({ tier: 'team', storage: { limit: 50 * 1024 ** 3 } });

  retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [pro, team] } });
  await deliver('invoice.payment_failed', invoice);
  expect(await login()).toMatchObject({ tier: 'team', storage: { limit: 50 * 1024 ** 3 } });
});

it('keeps paid Team storage when an unpaid retry arrives after recovery', async () => {
  const subscription = {
    customer: 'cus', id: 'current',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  const update = (status: string) => deliver('customer.subscription.updated', { ...subscription, status });
  expect((await update('unpaid'))?.tier).toBe('free');
  await update('active');
  retrieve.mockResolvedValueOnce({ ...subscription, status: 'active' });
  await update('unpaid');
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
  expect(retrieve).toHaveBeenLastCalledWith('current');
});

it('keeps paid Team storage when an older active Pro update arrives after upgrade', async () => {
  const subscription = { customer: 'cus', id: 'current', status: 'active' };
  retrieve.mockResolvedValueOnce({
    ...subscription,
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  await deliver('customer.subscription.updated', {
    ...subscription,
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDks7Q6SHO' } }] },
  });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
});

it.each(['invoice.payment_failed', 'customer.subscription.updated'])(
  'reports active at first login when %s arrives after successful payment', async type => {
    retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [] } });
    await deliver(type, type === 'invoice.payment_failed'
      ? { customer: 'cus', parent: { subscription_details: { subscription: 'current' } } }
      : { customer: 'cus', id: 'current', status: 'past_due', items: { data: [] } });
    expect(await login()).toMatchObject({ status: 'active', tier: 'team' });
    expect(retrieve).toHaveBeenCalledWith('current');
  },
);

it('retries a paid invoice when incomplete pricing would leave Team storage disabled', async () => {
  db.exec("UPDATE accounts SET stripe_status = 'unpaid', tier = 'free', storage_limit_bytes = 0");
  const invoice = { customer: 'cus', subscription: 'current' };
  retrieve.mockResolvedValueOnce({ status: 'active', items: { data: [] } });
  expect((await deliver('invoice.paid', invoice, 500))?.storage_limit_bytes).toBe(0);

  retrieve.mockResolvedValueOnce({
    status: 'active', items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  expect(await deliver('invoice.paid', invoice)).toMatchObject({
    stripe_status: 'active', tier: 'team', storage_limit_bytes: 50 * 1024 ** 3,
  });
});

it.each(['invoice.paid', 'invoice.payment_succeeded'])(
  'restores Team storage on %s despite an unpriced secondary item',
  async type => {
    db.exec("UPDATE accounts SET stripe_status = 'unpaid', tier = 'free', storage_limit_bytes = 0");
    retrieve.mockResolvedValueOnce({
      status: 'active',
      items: { data: [{ price: null }, { price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
    });
    await deliver(type, { customer: 'cus', subscription: 'current' });
    expect(await login()).toMatchObject({
      status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
    });
  },
);

it.each(['invoice.paid', 'invoice.payment_succeeded'])('restores Team at login when %s arrives before the active update', async type => {
  const subscription = {
    customer: 'cus', id: 'current',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  await deliver('customer.subscription.updated', { ...subscription, status: 'unpaid' });
  retrieve.mockResolvedValueOnce({ ...subscription, status: 'active' });
  await deliver(type, {
    customer: 'cus', parent: { subscription_details: { subscription: 'current' } },
  });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
});

it.each(['invoice.paid', 'invoice.payment_succeeded'])('ignores delayed %s when the subscription is still unpaid', async type => {
  const subscription = {
    customer: 'cus', id: 'current', status: 'unpaid',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  await deliver('customer.subscription.updated', subscription);
  retrieve.mockResolvedValueOnce(subscription);
  retrieve.mockClear();
  await deliver(type, { customer: 'cus', subscription: 'current' });
  expect(retrieve).toHaveBeenCalledWith('current');
  expect(await login()).toMatchObject({ status: 'unpaid', tier: 'free', storage: { limit: 0 } });
});

it('restores Team at login when a delayed inline price update lacks plan metadata', async () => {
  db.exec("UPDATE accounts SET stripe_status = 'unpaid', tier = 'free', storage_limit_bytes = 0");
  const subscription = { customer: 'cus', id: 'current', status: 'active' };
  retrieve.mockResolvedValueOnce({
    ...subscription,
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });

  await deliver('customer.subscription.updated', {
    ...subscription, items: { data: [{ price: { id: 'price_inline' } }] },
  });
  expect(await login()).toMatchObject({
    status: 'active', tier: 'team', storage: { limit: 50 * 1024 ** 3 },
  });
});

it.each([
  ['price_inline', 'pro', 10 * 1024 ** 3],
  ['price_replacement', 'free', 0],
] as const)('checks the original price at login after a paid invoice with an additional item and %s', async (priceId, tier, limit) => {
  listLineItems.mockReturnValueOnce([{ price: { id: 'price_inline' } }]);
  db.exec("UPDATE accounts SET stripe_status = 'unpaid', tier = 'free', storage_limit_bytes = 0");
  retrieve.mockResolvedValueOnce({
    customer: 'cus', id: 'current', status: 'active',
    metadata: { source: 'agent_v1_keys', product: 'pro', claim_id: '11111111-1111-4111-8111-111111111111' },
    items: { data: [
      { price: { id: 'price_extra' } },
      { price: { id: priceId } },
    ] },
  });
  await deliver('invoice.paid', { customer: 'cus', subscription: 'current' });
  expect(await login()).toMatchObject({
    status: tier === 'pro' ? 'active' : 'unpaid', tier, storage: { limit },
  });
  expect(listLineItems).toHaveBeenCalledWith('original');
});

it('restores Team from the current subscription when a paid invoice omits the customer', async () => {
  await deliver('customer.subscription.updated', { customer: 'cus', id: 'current', status: 'unpaid' });
  const invoice = { customer: null, parent: { subscription_details: { subscription: 'current' } } };
  const active = {
    id: 'current', status: 'active',
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  };
  retrieve.mockResolvedValueOnce(active);
  expect((await deliver('invoice.paid', invoice, 500))?.tier).toBe('free');

  retrieve.mockResolvedValueOnce({ ...active, customer: 'other' });
  expect((await deliver('invoice.paid', invoice))?.tier).toBe('free');

  retrieve.mockResolvedValueOnce({ ...active, customer: { id: 'cus' } });
  expect(await deliver('invoice.paid', invoice)).toEqual({
    stripe_status: 'active', tier: 'team', storage_limit_bytes: 50 * 1024 ** 3,
  });
});
