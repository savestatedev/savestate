import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

import webhook from '../../api/webhook.js';

const db = new DatabaseSync(':memory:');
const constructEvent = vi.fn();
vi.mock('../../api/lib/stripe-client.js', () => ({
  getStripe: () => ({ webhooks: { constructEvent } }),
}));
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: string[]) => {
    // Run the actual account mutations locally, skipping Postgres schema setup.
    const sql = parts.join('?');
    if (/^\s*UPDATE accounts/i.test(sql)) {
      db.prepare(sql.replace('NOW()', 'CURRENT_TIMESTAMP')).run(...values);
    }
    return [];
  },
}));

db.exec(`CREATE TABLE accounts (stripe_customer_id, stripe_subscription_id,
  stripe_status, tier, storage_limit_bytes, updated_at)`);
beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'local');
  db.exec(`DELETE FROM accounts;
    INSERT INTO accounts VALUES ('cus', 'current', 'active', 'team', 100, NULL)`);
});
afterAll(() => {
  vi.unstubAllEnvs();
  db.close();
});

async function deliver(type: string, object: object) {
  constructEvent.mockReturnValueOnce({ type, livemode: true, data: { object } });
  const req = Object.assign(Readable.from(['{}']), { method: 'POST', headers: {} });
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await webhook(req as VercelRequest, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(200);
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
  expect(await update('past_due')).toEqual({
    stripe_status: 'past_due', tier: 'pro', storage_limit_bytes: 10 * 1024 ** 3,
  });
  expect(await update('active')).toEqual({
    stripe_status: 'active', tier: 'team', storage_limit_bytes: 50 * 1024 ** 3,
  });
});
