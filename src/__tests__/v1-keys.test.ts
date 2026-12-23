/**
 * Agent key issuance: POST /v1/keys → 402, webhook mints, claim once.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type Stripe from 'stripe';
import { initDb, getKeyClaim, consumeKeyClaim, type KeyClaim } from '../../api/lib/db.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const claimId = '11111111-1111-4111-8111-111111111111';
const sessionUrl = 'https://checkout.stripe.com/c/pay/cs_test_agent';

const db = vi.hoisted(() => {
  const store: { claim: KeyClaim | null; processed: Set<string>; accounts: number } = {
    claim: null,
    processed: new Set(),
    accounts: 0,
  };
  return { newAccount: true, store, pending: new Set<string>() };
});

const stripeState = vi.hoisted(() => ({
  retrieve: { payment_status: 'unpaid', status: 'open' } as {
    customer?: string;
    customer_details?: { email: string };
    subscription?: string;
    payment_status: string;
    status: string;
  },
  liveSession: false,
  createError: undefined as { statusCode: number; param: string } | undefined,
  constructEvent: vi.fn(),
  created: [] as unknown[],
  retrieveSubscription: vi.fn(),
  listItems: vi.fn(),
  listLineItems: vi.fn(),
  retrieveCustomer: vi.fn(),
  retrieveSession: vi.fn(),
}));

vi.mock('../../api/lib/db.js', () => ({
  initDb: vi.fn(async () => undefined),
  createKeyClaim: vi.fn(async (params: {
    id: string;
    stripeSessionId: string;
    stripeSessionUrl: string;
    expiresAt: Date;
  }) => {
    db.store.claim = {
      id: params.id,
      stripe_session_id: params.stripeSessionId,
      stripe_session_url: params.stripeSessionUrl,
      status: 'unpaid',
      api_key: null,
      account_id: null,
      created_at: new Date().toISOString(),
      expires_at: params.expiresAt.toISOString(),
      claimed_at: null,
    };
    return db.store.claim;
  }),
  getKeyClaim: vi.fn(async (id: string) =>
    db.store.claim && db.store.claim.id === id ? db.store.claim : null,
  ),
  getKeyClaimBySessionId: vi.fn(async (sessionId: string) =>
    db.store.claim && db.store.claim.stripe_session_id === sessionId
      ? db.store.claim
      : null,
  ),
  expirePendingKeyClaim: vi.fn(async (sessionId: string, reason: string) => {
    const claim = db.store.claim;
    if (claim?.stripe_session_id === sessionId &&
        (claim.status === 'unpaid' || (reason === 'canceled' && claim.status === 'processing'))) {
      claim.status = 'expired';
    }
  }),
  markKeyClaimProcessing: vi.fn(async (sessionId: string) => {
    if (db.store.claim && db.store.claim.stripe_session_id === sessionId && ['unpaid', 'expired'].includes(db.store.claim.status)) {
      db.store.claim.status = 'processing';
    }
  }),
  issueKeyClaim: vi.fn(async (params: { sessionId: string; apiKey: string | null; accountId: string }) => {
    if (!db.store.claim) return null;
    if (db.store.claim.stripe_session_id !== params.sessionId) return null;
    if (db.store.claim.status !== 'unpaid' && db.store.claim.status !== 'processing') {
      return db.store.claim;
    }
    db.store.claim.status = params.apiKey === null ? 'claimed' : 'issued';
    db.store.claim.api_key = params.apiKey;
    db.store.claim.account_id = params.accountId;
    return db.store.claim;
  }),
  consumeKeyClaim: vi.fn(async (id: string) => {
    if (!db.store.claim || db.store.claim.id !== id || db.store.claim.status !== 'issued') {
      return null;
    }
    const key = db.store.claim.api_key;
    db.store.claim.status = 'claimed';
    db.store.claim.claimed_at = new Date().toISOString();
    db.store.claim.api_key = null;
    return key;
  }),
  claimWelcomeEmail: vi.fn(async (sessionId: string) => {
    if (!db.pending.delete(sessionId)) return null;
    return vi.mocked(createAccount).mock.results.at(-1)?.value;
  }),
  finishWelcomeEmail: vi.fn(async (sessionId: string, delivered: boolean) => {
    if (!delivered) db.pending.add(sessionId);
  }),
  isCheckoutSessionProcessed: vi.fn(async (sessionId: string) => db.store.processed.has(sessionId)),
  markCheckoutSessionProcessed: vi.fn(async (sessionId: string) => {
    if (db.store.processed.has(sessionId)) return false;
    db.store.processed.add(sessionId);
    db.pending.add(sessionId);
    return true;
  }),
  createAccount: vi.fn(async (params: { tier: string; email: string }) => {
    db.store.accounts += 1;
    return {
      keyCreated: db.newAccount,
      id: 'acct_1',
      email: params.email,
      name: null,
      api_key: 'ss_live_MINTEDSECRET',
      tier: params.tier,
      stripe_customer_id: 'cus_1',
      stripe_subscription_id: 'sub_1',
      stripe_status: 'active',
      storage_used_bytes: 0,
      storage_limit_bytes: 10 * 1024 * 1024 * 1024,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }),
  updateSubscriptionStatus: vi.fn(async () => undefined),
  getAccountByStripeCustomer: vi.fn(async () => null),
}));

vi.mock('../../api/lib/stripe-client.js', () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (params: unknown) => {
          stripeState.created.push(params);
          if (stripeState.createError && stripeState.created.length === 1) throw stripeState.createError;
          if (stripeState.liveSession) {
            return { id: 'cs_live_example', url: 'https://checkout.stripe.com/c/pay/cs_live_example', livemode: true };
          }
          return { id: 'cs_test_agent', url: sessionUrl, livemode: false };
        },
        retrieve: stripeState.retrieveSession,
        listLineItems: stripeState.listLineItems,
      },
    },
    customers: { retrieve: stripeState.retrieveCustomer },
    subscriptionItems: { list: stripeState.listItems },
    subscriptions: {
      retrieve: stripeState.retrieveSubscription,
    },
    webhooks: { constructEvent: stripeState.constructEvent },
  }),
  setStripeForTests: () => undefined,
}));

vi.mock('../../api/lib/email.js', () => ({
  sendEmail: vi.fn(async () => undefined),
  welcomeEmailHtml: () => '<p>key</p>',
}));

import keysHandler from '../../api/v1/keys.js';
import claimHandler from '../../api/v1/keys/claims/[id].js';
import webhookHandler, { fulfillCheckoutSession } from '../../api/webhook.js';
import { createProCheckoutSession } from '../../api/lib/create-pro-session.js';
import { paymentRequiredBody } from '../../api/lib/http.js';
import { sendEmail } from '../../api/lib/email.js';
import { createAccount, updateSubscriptionStatus } from '../../api/lib/db.js';

function mockReq(partial: Partial<VercelRequest>): VercelRequest {
  return {
    method: 'POST',
    headers: { host: 'savestate.dev', 'x-forwarded-proto': 'https' },
    body: {},
    query: {},
    ...partial,
  } as VercelRequest;
}

function mockRes(): VercelResponse & { statusCode: number; body: unknown } {
  const out = {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) {
      out.headers[k] = v;
    },
    status(code: number) {
      out.statusCode = code;
      return out;
    },
    json(payload: unknown) {
      out.body = payload;
      return out;
    },
    end() {
      return out;
    },
  };
  return out as unknown as VercelResponse & { statusCode: number; body: unknown };
}

afterEach(() => { vi.unstubAllEnvs(); });

beforeEach(() => {
  vi.stubEnv('SMTP_PASSWORD', 'configured-for-mock');
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'configured-for-mock');
  stripeState.retrieveSubscription.mockResolvedValue({
    items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
  });
  db.store.claim = null;
  db.store.processed.clear();
  db.pending.clear();
  db.newAccount = true;
  db.store.accounts = 0;
  stripeState.listItems.mockReset();
  stripeState.retrieveCustomer.mockReset();
  stripeState.retrieveSession.mockReset().mockImplementation(async () => stripeState.retrieve);
  stripeState.liveSession = false;
  stripeState.createError = undefined;
  stripeState.created.length = 0;
  stripeState.retrieve = { payment_status: 'unpaid', status: 'open' };
});

describe('createProCheckoutSession', () => {
  it('uses price_data at $9/mo and never a price_ ID', async () => {
    let captured: Stripe.Checkout.SessionCreateParams | undefined;
    const stripe = {
      checkout: {
        sessions: {
          create: async (params: Stripe.Checkout.SessionCreateParams) => {
            captured = params;
            return { id: 'cs_x', url: 'https://checkout.stripe.com/c/pay/cs_x' };
          },
        },
      },
    };

    await createProCheckoutSession({
      stripe: stripe as unknown as Stripe,
      claimId,
      successUrl: `https://savestate.dev/v1/keys/claims/${claimId}?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `https://savestate.dev/v1/keys/claims/${claimId}`,
    });

    expect(captured?.mode).toBe('subscription');
    const item = captured?.line_items?.[0];
    expect(item?.price).toBeUndefined();
    expect(item?.price_data?.unit_amount).toBe(900);
    expect(item?.price_data?.recurring?.interval).toBe('month');
    expect(item?.price_data?.product_data?.name).toBe('SaveState Pro');
    expect(JSON.stringify(captured)).not.toMatch(/price_1/);
    expect(captured?.success_url).toContain('{CHECKOUT_SESSION_ID}');
    expect(captured?.metadata?.claim_id).toBe(claimId);
  });
});

const teamPrice = 'price_1SuN4PEJ7b5sfPTDmE9uHVM6';

describe('production Stripe mode', () => {
  it.each(['STRIPE_WEBHOOK_SECRET', 'SMTP_PASSWORD'])('prevents payment without %s in production', async (setting) => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv(setting, undefined);
    stripeState.liveSession = true;
    const res = mockRes();
    await keysHandler(mockReq({}), res);
    expect(res.statusCode).toBe(503);
    expect(stripeState.created).toHaveLength(0);
    expect(db.store.claim).toBeNull();
  });

  it.each(['STRIPE_WEBHOOK_SECRET', 'SMTP_PASSWORD'])('withholds unpaid checkout if %s disappears after signup', async (setting) => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    vi.stubEnv(setting, '\r\n');
    const req = mockReq({ method: 'GET', query: { id: db.store.claim!.id } });
    const res = mockRes();
    await claimHandler(req, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toHaveProperty('pay_url');

    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const paid = mockRes();
    await claimHandler(req, paid);
    expect(paid.statusCode).toBe(202);
  });

  it('lets Stripe collect email when it rejects the agent prefill', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    stripeState.createError = { statusCode: 400, param: 'customer_email' };
    const res = mockRes();
    await keysHandler(mockReq({ body: { email: 'buyer@' } }), res);

    expect(res.statusCode).toBe(402);
    expect(stripeState.created).toHaveLength(2);
    const { customer_email, ...withoutEmail } = stripeState.created[0] as Stripe.Checkout.SessionCreateParams;
    expect(customer_email).toBe('buyer@');
    expect(stripeState.created[1]).toEqual(withoutEmail);
    expect(db.store.claim?.id).toBe(withoutEmail.metadata?.claim_id);
  });

  it('does not retry an ambiguous checkout failure', async () => {
    stripeState.createError = { statusCode: 500, param: 'customer_email' };
    const res = mockRes();
    await keysHandler(mockReq({ body: { email: 'buyer@example.com' } }), res);
    expect(res.statusCode).toBe(503);
    expect(stripeState.created).toHaveLength(1);
    expect(db.store.claim).toBeNull();
  });

  it('offers a live checkout in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    const res = mockRes();
    await keysHandler(mockReq({}), res);
    expect(res.statusCode).toBe(402);
    expect(res.body).toMatchObject({ pay_url: 'https://checkout.stripe.com/c/pay/cs_live_example' });
  });

  it('keeps production checkout returns and key claims on the public site behind a proxy', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    const headers = {
      host: 'savestate.dev',
      'x-forwarded-host': 'proxy.internal',
      'x-forwarded-proto': 'http',
    };
    const res = mockRes();
    await keysHandler(mockReq({ headers }), res);
    expect(res.statusCode).toBe(402);
    expect(stripeState.created[0]).toMatchObject({
      success_url: 'https://savestate.dev/agent-checkout-return',
      cancel_url: 'https://savestate.dev/agent-checkout-return#cancelled',
    });

    const id = db.store.claim!.id;
    const claimUrl = `https://savestate.dev/v1/keys/claims/${id}`;
    expect(res.body).toMatchObject({ claim_url: claimUrl });
    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const poll = mockRes();
    await claimHandler(mockReq({ method: 'GET', headers, query: { id } }), poll);
    expect(poll.statusCode).toBe(202);
    expect(poll.body).toMatchObject({ claim_url: claimUrl });
  });

  it('does not offer a test checkout in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = mockRes();
    await keysHandler(mockReq({}), res);
    expect(res.statusCode).toBe(503);
    expect(db.store.claim).toBeNull();
  });

  it.each([
    { 'sec-fetch-mode': 'navigate' },
    { accept: 'text/html,application/xhtml+xml' },
    { accept: 'application/xhtml+xml,text/html;q=0.9,*/*;q=0.8' },
    { accept: 'text/html,application/json;q=0' },
  ])('opens unpaid Pro checkout in a browser from the original claim %j', async headers => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    const claim = db.store.claim!;
    const url = claim.stripe_session_url;
    claim.stripe_session_url = sessionUrl;
    stripeState.retrieveSession.mockResolvedValueOnce({
      status: 'open', payment_status: 'unpaid', livemode: true, url,
    });
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claim.id }, headers }), res);
    expect(res.statusCode).toBe(303);
    expect(res).toMatchObject({ headers: {
      Location: url,
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    } });
    expect(claim.status).toBe('unpaid');
  });

  it('keeps a test session out of production browser redirects', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    stripeState.retrieveSession.mockResolvedValueOnce({
      status: 'open', payment_status: 'unpaid', livemode: false, url: sessionUrl,
    });
    const res = mockRes();
    await claimHandler(mockReq({
      method: 'GET', query: { id: db.store.claim!.id }, headers: { 'sec-fetch-mode': 'navigate' },
    }), res);
    expect(res.statusCode).toBe(503);
    expect(res).not.toHaveProperty('headers.Location');
  });

  it('resumes the live Stripe session instead of returning a stale stored test URL', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    const claim = db.store.claim!;
    const url = claim.stripe_session_url;
    claim.stripe_session_url = sessionUrl;
    stripeState.retrieveSession.mockResolvedValueOnce({
      status: 'open', payment_status: 'unpaid', livemode: true, url,
    });
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claim.id } }), res);
    expect(res.statusCode).toBe(402);
    expect(res.body).toMatchObject({ pay_url: url, human_pay_url: url });
  });

  it.each([
    { livemode: false, url: sessionUrl },
    { livemode: true, url: null },
  ])('withholds an unconfirmed live payment link on resume (%j)', async session => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    stripeState.retrieveSession.mockResolvedValueOnce({
      status: 'open', payment_status: 'unpaid', ...session,
    });
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: db.store.claim!.id } }), res);
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toHaveProperty('pay_url');
    expect(res.body).not.toHaveProperty('human_pay_url');
  });

  it('does not resend a stored test checkout in production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    await keysHandler(mockReq({}), mockRes());
    vi.stubEnv('VERCEL_ENV', 'production');
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: db.store.claim!.id } }), res);
    expect(res.statusCode).toBe(503);
  });

  const proPrice = 'price_1SuN4PEJ7b5sfPTDks7Q6SHO';
  it.each([
    [proPrice, 'pro', teamPrice],
    [teamPrice, 'team', teamPrice],
    [teamPrice, 'team', proPrice],
    [teamPrice, 'team', 'price_other_product'],
    [teamPrice, 'team', undefined],
    [proPrice, 'pro', undefined],
  ])('honors the Payment Link purchase of %s (%s) when the past-due price ID is %s', async (price, tier, currentPrice) => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'past_due', items: { data: [{ price: { id: currentPrice } }] },
    });
    stripeState.listLineItems.mockReturnValueOnce([{ price: { id: price } }]);
    await fulfillCheckoutSession({
      id: 'link_checkout', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'subscription', customer_email: 'buyer@example.com',
    } as Stripe.Checkout.Session);

    expect(db.store.accounts).toBe(1);
    expect(vi.mocked(createAccount).mock.lastCall?.[0].tier).toBe(tier);
    expect(stripeState.listLineItems).toHaveBeenCalledWith('link_checkout');
  });

  it.each([
    ['missing references', {}],
    ['complete buyer details', { customer: 'customer', subscription: 'subscription' }],
  ] as const)('recovers the omitted Team Payment Link with %s', async (_, references) => {
    stripeState.retrieveSession.mockResolvedValueOnce({
      customer: 'customer', subscription: 'subscription', payment_link: 'link',
    });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'past_due', items: { data: [{ price: { id: proPrice } }] },
    });
    stripeState.listLineItems.mockReturnValueOnce([{ price: { id: teamPrice } }]);

    await fulfillCheckoutSession({
      ...references, id: 'refreshed_link', mode: 'subscription', payment_status: 'paid',
      customer_email: 'buyer@example.com',
    } as Stripe.Checkout.Session);

    expect(vi.mocked(createAccount).mock.lastCall?.[0].tier).toBe('team');
    expect(stripeState.listLineItems).toHaveBeenCalledWith('refreshed_link');
    expect(db.store.processed.has('refreshed_link')).toBe(true);
  });

  it.each(['checkout.session.completed', 'checkout.session.async_payment_succeeded'])(
    'keeps the signed Team Payment Link when %s refresh returns null',
    async (type) => {
      const id = 'paid_team_link';
      stripeState.constructEvent.mockReturnValueOnce({
        type, livemode: true, data: { object: {
          id, payment_link: 'link', customer: 'customer', subscription: 'subscription',
          customer_email: 'buyer@example.com',
        } },
      });
      stripeState.retrieveSession.mockResolvedValueOnce({ id, payment_status: 'paid', payment_link: null });
      stripeState.retrieveSubscription.mockResolvedValueOnce({
        status: 'past_due', items: { data: [{ price: { id: proPrice } }] },
      });
      stripeState.listLineItems.mockReturnValueOnce([{ price: { id: teamPrice } }]);

      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

      expect(res.statusCode).toBe(200);
      expect(vi.mocked(createAccount).mock.lastCall?.[0].tier).toBe('team');
      expect(stripeState.listLineItems).toHaveBeenCalledWith(id);
    },
  );

  it.each([
    ['later pages', { has_more: true, data: [{ id: 'si_pro', price: { id: proPrice } }] }],
    ['the entire item list', undefined],
  ] as const)('delivers paid Team access when the overdue subscription omits %s', async (_, items) => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({ status: 'past_due', items });
    stripeState.listItems.mockImplementationOnce(async function* () {
      throw new Error('Subscription page unavailable');
    });
    stripeState.listLineItems.mockReturnValueOnce([{ price: { id: teamPrice } }]);

    await fulfillCheckoutSession({
      id: 'paid_link', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'subscription',
      customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session);

    expect(stripeState.listItems).not.toHaveBeenCalled();
    expect(createAccount).toHaveBeenCalledWith(expect.objectContaining({ tier: 'team' }));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('retries an unrecognized purchase when a later overdue item identifies SaveState', async () => {
    const other = { id: 'si_other', price: { id: 'price_other_product' } };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_multi', status: 'unpaid', items: { has_more: true, data: [other] },
    });
    stripeState.listLineItems.mockReturnValueOnce([other]);
    stripeState.listItems.mockReturnValueOnce([{ price: { id: teamPrice } }]);

    await expect(fulfillCheckoutSession({
      id: 'unknown_link', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'sub_multi',
      customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session)).rejects.toThrow('Missing SaveState price');

    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has('unknown_link')).toBe(false);
  });

  it('ignores an unrelated past-due Payment Link on the shared Stripe account', async () => {
    const other = { price: { id: 'price_other_product' } };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'past_due', items: { data: [other] },
    });
    stripeState.listLineItems.mockReturnValueOnce([other]);
    await fulfillCheckoutSession({
      id: 'other_checkout', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'subscription', customer_email: 'buyer@example.com',
    } as Stripe.Checkout.Session);

    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has('other_checkout')).toBe(false);
  });

  it('retries a paid Payment Link when a missing line price could hide Team', async () => {
    stripeState.retrieveSubscription.mockResolvedValue({
      status: 'past_due', items: { data: [{ price: { id: teamPrice } }] },
    });
    const session = {
      id: 'partial_link', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'subscription', customer_email: 'buyer@example.com',
    } as Stripe.Checkout.Session;
    const pro = { price: { id: proPrice } };
    stripeState.listLineItems.mockReturnValueOnce([pro, { price: null }]);
    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Missing SaveState price');
    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has(session.id)).toBe(false);

    stripeState.listLineItems.mockReturnValueOnce([pro, { price: { id: teamPrice } }]);
    await fulfillCheckoutSession(session);
    expect(db.store.accounts).toBe(1);
    expect(vi.mocked(createAccount).mock.lastCall?.[0].tier).toBe('team');
  });

  it('keeps a Payment Link retryable when the purchased price is missing', async () => {
    stripeState.retrieveSubscription.mockResolvedValue({
      status: 'unpaid', items: { data: [{ price: { id: teamPrice } }] },
    });
    const session = {
      id: 'retry_link', payment_link: 'link', payment_status: 'paid',
      customer: 'customer', subscription: 'subscription', customer_email: 'buyer@example.com',
    } as Stripe.Checkout.Session;
    stripeState.listLineItems.mockReturnValueOnce([]);
    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Missing SaveState price');
    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has(session.id)).toBe(false);

    stripeState.listLineItems.mockReturnValueOnce([{ price: { id: proPrice } }]);
    await fulfillCheckoutSession(session);
    expect(db.store.accounts).toBe(1);
    expect(vi.mocked(createAccount).mock.lastCall?.[0].tier).toBe('pro');
  });

  it.each([
    ['another product before Team', 'price_other_product', teamPrice],
    ['Pro before Team', proPrice, teamPrice],
    ['Team before Pro', teamPrice, proPrice],
  ])('applies a paid Team upgrade with %s', async (_, firstPrice, secondPrice) => {
    const subscription = {
      id: 'sub_upgrade', customer: 'customer', status: 'active',
      items: { data: [
        { price: { id: firstPrice } },
        { price: { id: secondPrice } },
      ] },
    };
    stripeState.retrieveSubscription.mockResolvedValueOnce(subscription);
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'customer.subscription.updated',
      livemode: true,
      data: { object: subscription },
    });
    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
    expect(res.statusCode).toBe(200);
    expect(updateSubscriptionStatus).toHaveBeenLastCalledWith('customer', 'sub_upgrade', 'active', 'team');
  });

  it('restores paid Team storage when the active update omits its price', async () => {
    const subscription = { id: 'sub_recovered', customer: 'customer', status: 'active' };
    const incomplete = { ...subscription, items: { data: [{}] } };
    const deliver = async () => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'customer.subscription.updated', livemode: true, data: { object: incomplete },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      return res.statusCode;
    };

    vi.mocked(updateSubscriptionStatus).mockClear();
    stripeState.retrieveSubscription.mockResolvedValueOnce(incomplete);
    expect(await deliver()).toBe(500);
    expect(updateSubscriptionStatus).not.toHaveBeenCalled();

    stripeState.retrieveSubscription.mockResolvedValueOnce({
      ...subscription, items: { data: [{ price: { id: teamPrice } }] },
    });
    expect(await deliver()).toBe(200);
    expect(updateSubscriptionStatus).toHaveBeenLastCalledWith('customer', 'sub_recovered', 'active', 'team');
  });

  it.each([
    [teamPrice, 200],
    [proPrice, 500],
  ] as const)('handles active recovery with an unpriced item alongside %s', async (id, expected) => {
    const subscription = { id: 'sub_recovery', customer: 'customer', status: 'active' };
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'customer.subscription.updated', livemode: true, data: { object: subscription },
    });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      ...subscription, items: { data: [{}, { price: { id } }] },
    });
    vi.mocked(updateSubscriptionStatus).mockClear();
    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(expected);
    if (id === teamPrice) {
      expect(updateSubscriptionStatus).toHaveBeenCalledWith('customer', 'sub_recovery', 'active', 'team');
    } else {
      expect(updateSubscriptionStatus).not.toHaveBeenCalled();
    }
  });

  it('delivers paid Team checkout when a second item lacks pricing', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_team', status: 'active',
      items: { data: [{ price: { id: teamPrice } }, {}] },
    });
    await fulfillCheckoutSession({
      id: 'checkout_team', customer: 'customer', subscription: 'sub_team',
      payment_link: 'plink_team', payment_status: 'paid',
      customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
    expect(db.store.processed.has('checkout_team')).toBe(true);
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('keeps Pro checkout retryable when an unpriced item could be Team', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_pro', status: 'active',
      items: { data: [{ price: { id: proPrice } }, {}] },
    });
    await expect(fulfillCheckoutSession({
      id: 'checkout_pro', customer: 'customer', subscription: 'sub_pro',
      payment_link: 'plink_pro', payment_status: 'paid',
      customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session)).rejects.toThrow('Checkout subscription is missing its price');

    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has('checkout_pro')).toBe(false);
  });

  it.each(['embedded', 'later'])('delivers confirmed Team access before a subsequent Stripe outage (%s item)', async page => {
    const team = { id: 'si_team', price: { id: teamPrice } };
    const first = page === 'embedded' ? team : { id: 'si_pro', price: { id: proPrice } };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_team', status: 'active', items: { has_more: true, data: [first] },
    });
    stripeState.listItems.mockImplementationOnce(async function* () {
      if (page === 'later') yield team;
      throw new Error('Next Stripe page unavailable');
    });

    await fulfillCheckoutSession({
      id: 'checkout_team', customer: 'customer', subscription: 'sub_team',
      customer_details: { email: 'buyer@example.com' }, payment_status: 'paid',
    } as Stripe.Checkout.Session);

    expect(stripeState.listItems).toHaveBeenCalledTimes(page === 'embedded' ? 0 : 1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('activates Team when Stripe returns the Team price after the embedded Pro item', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_multi', status: 'active',
      items: { has_more: true, data: [{ id: 'si_pro', price: { id: proPrice } }] },
    });
    stripeState.listItems.mockReturnValueOnce([{ id: 'si_team', price: { id: teamPrice } }]);
    await fulfillCheckoutSession({
      id: 'checkout_multi', customer: 'customer', subscription: 'sub_multi',
      customer_email: 'buyer@example.com', payment_status: 'paid',
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
    expect(stripeState.listItems).toHaveBeenCalledWith({
      subscription: 'sub_multi', starting_after: 'si_pro',
    });
  });

  it('leaves checkout retryable when later subscription items cannot be read', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      id: 'sub_partial', status: 'active',
      items: { has_more: true, data: [{ id: 'si_pro', price: { id: proPrice } }] },
    });
    stripeState.listItems.mockImplementationOnce(async function* () {
      throw new Error('Stripe unavailable');
    });
    await expect(fulfillCheckoutSession({
      id: 'checkout_partial', customer: 'customer', subscription: 'sub_partial',
      customer_email: 'buyer@example.com', payment_status: 'paid',
    } as Stripe.Checkout.Session)).rejects.toThrow('Stripe unavailable');

    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has('checkout_partial')).toBe(false);
  });

  it('ignores a partial paid event when Checkout confirms a one-time payment', async () => {
    stripeState.retrieveSession.mockResolvedValueOnce({ mode: 'payment', subscription: null });
    await fulfillCheckoutSession({
      id: 'one_time', payment_status: 'paid', customer: 'customer',
    } as Stripe.Checkout.Session);
    expect(stripeState.retrieveSession).toHaveBeenCalledWith('one_time');
    expect(db.store.accounts).toBe(0);
  });

  it('emails paid Pro access when only the subscription identifies the agent purchase', async () => {
    const id = 'subscription_only_agent';
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.completed', livemode: true,
      data: { object: {
        id, mode: 'subscription', payment_status: 'paid', payment_link: null,
        customer: 'customer', subscription: 'subscription', customer_details: { email: 'buyer@example.com' },
      } },
    });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: 'price_inline' } }] },
      metadata: { source: 'agent_v1_keys', product: 'pro', claim_id: claimId },
    });

    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(200);
    expect(db.store.processed.has(id)).toBe(true);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      tier: 'pro', email: 'buyer@example.com', stripeSubscriptionId: 'subscription',
    }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it.each([
    { payment_link: 'other_link', items: 1, claim_id: claimId },
    { payment_link: null, items: 2, claim_id: claimId },
    { payment_link: null, items: 1, claim_id: '' },
  ])('does not infer agent access from ambiguous subscription metadata %j', async ({ payment_link, items, claim_id }) => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: Array(items).fill({ price: { id: 'price_inline' } }) },
      metadata: { source: 'agent_v1_keys', product: 'pro', claim_id },
    });
    await fulfillCheckoutSession({
      id: 'ambiguous_checkout', mode: 'subscription', payment_status: 'paid', payment_link,
      customer: 'customer', subscription: 'subscription', customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session);
    expect(db.store.accounts).toBe(0);
  });

  it('emails paid Pro access when only the retrieved Checkout identifies the agent purchase', async () => {
    const id = 'partial_paid_agent';
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.completed', livemode: true,
      data: { object: { id, mode: 'subscription', payment_status: 'paid', customer: 'customer' } },
    });
    stripeState.retrieveSession.mockResolvedValueOnce({
      id, mode: 'subscription', payment_status: 'paid', subscription: 'subscription',
      metadata: { source: 'agent_v1_keys', product: 'pro', claim_id: claimId },
      customer_details: { email: 'buyer@example.com' },
    });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: 'price_inline' } }] },
    });

    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(200);
    expect(db.store.processed.has(id)).toBe(true);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      tier: 'pro', email: 'buyer@example.com', stripeSubscriptionId: 'subscription',
    }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('delivers agent Pro access to the collected inbox when the event only has a prefill', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: 'price_inline' } }] },
    });
    stripeState.retrieveSession.mockResolvedValueOnce({
      customer_details: { email: 'buyer@example.com' },
    });
    await fulfillCheckoutSession({
      id: 'agent_inbox', mode: 'subscription', payment_status: 'paid', payment_link: null,
      metadata: { source: 'agent_v1_keys' },
      customer: 'customer', subscription: 'subscription', customer_email: 'prefill@example.com',
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      tier: 'pro', email: 'buyer@example.com',
    }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it.each(['link', undefined])('delivers paid Team access to the collected inbox with payment_link %s', async (link) => {
    stripeState.retrieveSession.mockResolvedValueOnce({
      payment_link: 'link', customer_details: { email: 'buyer@example.com' },
    });
    await fulfillCheckoutSession({
      id: 'link_inbox', mode: 'subscription', payment_status: 'paid', payment_link: link,
      customer: 'customer', subscription: 'subscription', customer_email: 'prefill@example.com',
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      tier: 'team', email: 'buyer@example.com',
    }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('uses the collected inbox when recovering a paid Team subscription ID', async () => {
    stripeState.retrieve = {
      status: 'complete', payment_status: 'paid', subscription: 'sub_recovered',
      customer_details: { email: 'buyer@example.com' },
    };
    await fulfillCheckoutSession({
      id: 'recovered_inbox', mode: 'subscription', payment_status: 'paid',
      customer: 'customer', customer_email: 'prefill@example.com', subscription: null,
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      stripeSubscriptionId: 'sub_recovered', tier: 'team', email: 'buyer@example.com',
    }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('delivers Team access when only the paid subscription identifies the customer', async () => {
    const session = {
      id: 'checkout_customer', mode: 'subscription', payment_status: 'paid',
      subscription: 'sub_team', customer: null, customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session;
    stripeState.retrieveSession.mockResolvedValue(session);
    const subscription = {
      id: 'sub_team', status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    };
    vi.mocked(sendEmail).mockClear();
    stripeState.retrieveSubscription.mockResolvedValueOnce(subscription);
    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Missing checkout customer');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    stripeState.retrieveSubscription.mockResolvedValueOnce({ ...subscription, customer: { id: 'cus_team' } });

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);

    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      stripeCustomerId: 'cus_team', stripeSubscriptionId: 'sub_team', tier: 'team',
      email: 'buyer@example.com',
    }));
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(['subscription', undefined])('recovers a paid checkout missing its subscription ID with mode %s', async (mode) => {
    vi.mocked(sendEmail).mockClear();
    const deliver = async () => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.completed',
        livemode: true,
        data: { object: {
          id: 'checkout_incomplete', mode, payment_status: 'paid',
          customer: 'customer', customer_email: 'buyer@example.com', subscription: null,
        } },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      return res.statusCode;
    };

    stripeState.retrieve = { status: 'complete', payment_status: 'paid', customer: 'customer' };
    expect(await deliver()).toBe(500);
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    stripeState.retrieve.subscription = 'sub_recovered';
    expect(await deliver()).toBe(200);
    expect(await deliver()).toBe(200);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      stripeSubscriptionId: 'sub_recovered', tier: 'team', email: 'buyer@example.com',
    }));
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['active', 'price_inline', 'pro'],
    ['past_due', undefined, 'pro'],
    ['unpaid', undefined, 'pro'],
    ['past_due', 'price_1SuN4PEJ7b5sfPTDmE9uHVM6', 'pro'],
    ['active', 'price_1SuN4PEJ7b5sfPTDmE9uHVM6', 'team'],
  ])('delivers %s %s as %s when Checkout source metadata is missing', async (status, price, tier) => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    const checkout = mockRes();
    await keysHandler(mockReq({}), checkout);
    expect(checkout.statusCode).toBe(402);
    const claim = db.store.claim!;
    stripeState.retrieveSubscription.mockResolvedValue({
      status, items: { data: [{ price: { id: price } }] },
    });
    stripeState.retrieveSession.mockResolvedValueOnce({
      customer_details: { email: 'buyer@example.com' },
    });
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.completed',
      livemode: true,
      data: { object: {
        id: claim.stripe_session_id, customer: 'customer', subscription: 'subscription',
        payment_link: null, customer_email: 'prefill@example.com', metadata: {}, payment_status: 'paid',
      } },
    });
    const webhook = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), webhook);
    expect(webhook.statusCode).toBe(200);
    expect(claim.status).toBe('issued');
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier, email: 'buyer@example.com' }));
    expect(sendEmail).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
    for (const expectedStatus of [200, 409]) {
      const res = mockRes();
      await claimHandler(mockReq({ method: 'GET', query: { id: claim.id } }), res);
      expect(res.statusCode).toBe(expectedStatus);
    }
  });

  it('keeps a returning buyer’s existing key out of a new checkout claim', async () => {
    db.newAccount = false;
    vi.mocked(sendEmail).mockClear();
    await keysHandler(mockReq({}), mockRes());
    const claim = db.store.claim!;
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.completed',
      livemode: true,
      data: { object: {
        id: claim.stripe_session_id, customer: 'customer', subscription: 'subscription',
        customer_email: 'buyer@example.com', metadata: { source: 'agent_v1_keys' }, payment_status: 'paid',
      } },
    });
    const webhook = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), webhook);
    expect(webhook.statusCode).toBe(200);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
    expect(claim.api_key === null).toBe(true);

    const browser = mockRes();
    await claimHandler(mockReq({
      method: 'GET', query: { id: claim.id }, headers: { 'sec-fetch-mode': 'navigate' },
    }), browser);
    expect(browser.statusCode).toBe(303);
    expect(browser.body).toBeUndefined();
    expect(browser).toMatchObject({ headers: {
      Location: '/pricing#claim',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    } });

    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claim.id } }), res);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: 'email_only', message: 'Check the checkout inbox for your account key.' });
    const spec = JSON.parse(readFileSync(join(root, 'site/openapi.json'), 'utf8'));
    const conflict = spec.paths['/v1/keys/claims/{id}'].get.responses['409'];
    const ref = conflict.content['application/json'].schema.$ref;
    const schema = spec.components.schemas[ref.split('/').pop()];
    expect(schema.properties.error.enum).toEqual(expect.arrayContaining(['already_claimed', 'email_only']));
  });

  it('recovers a paid Team completion missing payment status', async () => {
    const session = {
      id: 'partial_completion', mode: 'subscription', customer: 'customer',
      subscription: 'subscription', customer_email: 'buyer@example.com', payment_link: 'link',
    };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    });
    const deliver = async (current: Record<string, string>) => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.completed', livemode: true, data: { object: session },
      });
      stripeState.retrieveSession.mockResolvedValueOnce({ id: session.id, ...current });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      return res.statusCode;
    };

    expect(await deliver({})).toBe(500);
    expect(await deliver({ payment_status: 'unpaid' })).toBe(200);
    expect(db.store.accounts).toBe(0);
    expect(await deliver({ payment_status: 'paid' })).toBe(200);
    expect(stripeState.retrieveSession).toHaveBeenCalledWith(session.id);
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
  });

  it.each([undefined, null, {}])('delivers settled Pro when the refresh returns metadata %j', async (metadata) => {
    vi.mocked(sendEmail).mockClear();
    const id = 'partial_agent';
    const deliver = async (payment_status: 'unpaid' | 'paid') => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.completed', livemode: true,
        data: { object: {
          id, payment_status: 'unpaid',
          metadata: { source: 'agent_v1_keys', product: 'pro', claim_id: claimId },
        } },
      });
      stripeState.retrieveSession.mockResolvedValueOnce({
        id, mode: 'subscription', payment_status, customer: 'customer',
        ...(metadata === undefined ? {} : { metadata }),
        subscription: 'subscription', customer_details: { email: 'buyer@example.com' },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      expect(res.statusCode).toBe(200);
    };

    await deliver('unpaid');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: 'inline_pro' } }] },
    });
    await deliver('paid');
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'pro' }));
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('delivers settled Pro when only the stored claim identifies the unpaid replay', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.liveSession = true;
    await keysHandler(mockReq({}), mockRes());
    const claim = db.store.claim!;
    const replay = async (id = claim.stripe_session_id) => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.completed', livemode: true,
        data: { object: { id, payment_status: 'unpaid' } },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      expect(res.statusCode).toBe(200);
    };

    await replay('unrelated_session');
    expect(stripeState.retrieveSession).not.toHaveBeenCalled();

    stripeState.retrieve = { status: 'complete', payment_status: 'unpaid' };
    await replay();
    expect(claim.status).toBe('unpaid');
    expect(db.store.accounts).toBe(0);

    stripeState.retrieve = {
      status: 'complete', payment_status: 'paid', customer: 'customer',
      subscription: 'subscription', customer_details: { email: 'buyer@example.com' },
    };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: 'inline_pro' } }] },
    });
    await replay();
    expect(claim.status).toBe('issued');
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'pro' }));
    await replay();
    expect(db.store.accounts).toBe(1);
  });

  it('delivers settled Team access when only the Payment Link identifies a partial completion', async () => {
    vi.mocked(sendEmail).mockClear();
    const deliver = async (mode: 'payment' | 'subscription') => {
      const session = {
        id: `partial_link_${mode}`, payment_link: 'link', payment_status: 'unpaid',
      };
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.completed', livemode: true, data: { object: session },
      });
      stripeState.retrieveSession.mockResolvedValueOnce({
        id: session.id, mode, payment_status: 'paid', customer: 'customer',
        subscription: mode === 'subscription' ? 'subscription' : null,
        customer_details: { email: 'buyer@example.com' },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      expect(res.statusCode).toBe(200);
    };

    await deliver('payment');
    expect(db.store.accounts).toBe(0);
    await deliver('subscription');
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(['subscription', undefined])('delivers Team on a settled replay with mode %s', async (mode) => {
    vi.mocked(sendEmail).mockClear();
    const session = {
      id: 'settled_team', mode, payment_link: 'link',
      customer: 'customer', subscription: 'subscription', payment_status: 'unpaid',
      customer_details: { email: 'buyer@example.com' },
    };
    const deliver = async (type: string, snapshot = session) => {
      stripeState.constructEvent.mockReturnValueOnce({
        type, livemode: true, data: { object: snapshot },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      expect(res.statusCode).toBe(200);
    };

    stripeState.retrieve = { status: 'complete', payment_status: 'unpaid' };
    await deliver('checkout.session.completed');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    stripeState.retrieve = { status: 'complete', payment_status: 'paid' };
    await deliver('checkout.session.completed');
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
    await deliver('checkout.session.async_payment_succeeded', { ...session, payment_status: 'paid' });
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('rechecks a stale async success before delivering paid Team access', async () => {
    const session = {
      id: 'delayed_team', customer: 'customer', subscription: 'subscription',
      customer_email: 'buyer@example.com', payment_link: 'link', payment_status: 'unpaid',
    };
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    });
    const deliver = async (status: string) => {
      stripeState.constructEvent.mockReturnValueOnce({
        type: 'checkout.session.async_payment_succeeded', livemode: true,
        data: { object: session },
      });
      stripeState.retrieveSession.mockResolvedValueOnce({ ...session, payment_status: status });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      return res.statusCode;
    };

    expect(await deliver('unpaid')).toBe(500);
    expect(db.store.accounts).toBe(0);
    expect(await deliver('paid')).toBe(200);
    expect(stripeState.retrieveSession).toHaveBeenCalledWith(session.id);
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'team' }));
  });

  it.each([null, 'prefill@example.com'])('keeps the checkout inbox when refresh leaves only prefill %s', async (prefill) => {
    const id = 'delayed_inbox';
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.async_payment_succeeded', livemode: true,
      data: { object: {
        id, mode: 'subscription', customer: 'customer', subscription: 'subscription',
        customer_details: { email: 'buyer@example.com' }, payment_status: 'unpaid',
      } },
    });
    stripeState.retrieveSession.mockResolvedValue({
      id, payment_status: 'paid', customer_details: null, customer_email: prefill,
    });
    stripeState.retrieveCustomer.mockResolvedValueOnce({ email: 'profile@example.com' });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: proPrice } }] },
    });

    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(createAccount).mock.lastCall?.[0].email).toBe('buyer@example.com');
    expect(stripeState.retrieveCustomer).not.toHaveBeenCalled();
  });

  it.each([
    ['omits them', {}],
    ['returns null IDs', { customer: null, subscription: null }],
  ] as const)('retains signed Team checkout references when payment confirmation %s', async (_, references) => {
    const id = 'partial_confirmation';
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.async_payment_succeeded', livemode: true,
      data: { object: {
        id, mode: 'subscription', customer: 'customer', subscription: 'subscription',
        customer_email: 'buyer@example.com', payment_link: 'link', payment_status: 'unpaid',
      } },
    });
    stripeState.retrieveSession.mockResolvedValue({ id, payment_status: 'paid', ...references });
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    });

    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(200);
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      email: 'buyer@example.com', tier: 'team', stripeCustomerId: 'customer', stripeSubscriptionId: 'subscription',
    }));
  });

  it('delivers delayed Team access from the customer email without a second session lookup', async () => {
    const session = {
      id: 'delayed_profile', mode: 'subscription', customer: 'customer',
      subscription: 'subscription', payment_link: 'link', payment_status: 'unpaid',
    };
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.async_payment_succeeded', livemode: true, data: { object: session },
    });
    stripeState.retrieveSession
      .mockResolvedValueOnce({ ...session, payment_status: 'paid', customer_details: null, customer_email: null })
      .mockRejectedValueOnce(new Error('Duplicate Checkout request rate limited'));
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    });
    stripeState.retrieveCustomer.mockResolvedValueOnce({ email: 'buyer@example.com' });

    const res = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);

    expect(res.statusCode).toBe(200);
    expect(stripeState.retrieveSession).toHaveBeenCalledTimes(1);
    expect(createAccount).toHaveBeenLastCalledWith(expect.objectContaining({
      email: 'buyer@example.com', tier: 'team',
    }));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'buyer@example.com' }));
  });

  it('waits for delayed payment and fulfills the checkout once', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.mocked(sendEmail).mockClear();
    const deliver = async (type: string, paymentStatus: Stripe.Checkout.Session.PaymentStatus) => {
      stripeState.constructEvent.mockReturnValueOnce({
        type,
        livemode: true,
        data: { object: {
          id: 'delayed', customer: 'customer', subscription: 'subscription',
          customer_email: 'buyer@example.com', metadata: { product: 'team' },
          payment_status: paymentStatus,
        } },
      });
      const res = mockRes();
      await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), res);
      expect(res.statusCode).toBe(200);
    };

    await deliver('checkout.session.completed', 'unpaid');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await deliver('checkout.session.async_payment_succeeded', 'paid');
    await deliver('checkout.session.async_payment_succeeded', 'paid');
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('gates production fulfillment for livemode=%s', async (livemode) => {
    vi.stubEnv('VERCEL_ENV', 'production');
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.completed',
      livemode,
      data: { object: {
        id: 'session', customer: 'customer', subscription: 'subscription', payment_status: 'paid',
        customer_email: 'buyer@example.com', metadata: { source: 'agent_v1_keys' },
      } },
    });
    const req = Object.assign(Readable.from(['{}']), mockReq({}));
    const res = mockRes();
    await webhookHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(db.store.accounts).toBe(livemode ? 1 : 0);
  });
});

describe('POST /v1/keys', () => {
  it('leaves the one-time key for the agent when the browser returns after fulfillment', async () => {
    const response = mockRes();
    await keysHandler(mockReq({}), response);
    const { claim_url } = response.body as { claim_url: string };
    const checkout = stripeState.created[0] as Stripe.Checkout.SessionCreateParams;
    await fulfillCheckoutSession({
      id: db.store.claim!.stripe_session_id,
      customer: 'cus_agent',
      subscription: 'sub_agent',
      customer_email: 'buyer@example.com',
      metadata: checkout.metadata,
    } as Stripe.Checkout.Session);

    const poll = async () => {
      const res = mockRes();
      await claimHandler(mockReq({ method: 'GET', query: { id: db.store.claim!.id } }), res);
      return res.statusCode;
    };
    // Follow the browser return first if Stripe was sent to the consuming GET route.
    if (new URL(checkout.success_url!).pathname === new URL(claim_url).pathname) await poll();
    expect(await poll()).toBe(200);
    expect(await poll()).toBe(409);
    expect(checkout.success_url).toBe('https://savestate.dev/agent-checkout-return');
    expect(checkout.cancel_url).toBe('https://savestate.dev/agent-checkout-return#cancelled');
  });

  it('accepts empty {} and returns 402 with pay_url and claim_url', async () => {
    const res = mockRes();
    await keysHandler(mockReq({ method: 'POST', body: {} }), res);

    expect(res.statusCode).toBe(402);
    const body = res.body as { pay_url: string; human_pay_url: string; claim_url: string };
    expect(body.pay_url).toBe(sessionUrl);
    expect(body.human_pay_url).toBe(sessionUrl);
    expect(body.claim_url).toMatch(/^https:\/\/savestate\.dev\/v1\/keys\/claims\/[0-9a-f-]{36}$/);
    expect(body.pay_url).toBeTruthy();
    expect(body.claim_url).toBeTruthy();
    expect(stripeState.created[0] as { line_items: Array<{ price?: string }> }).toBeDefined();
    expect(JSON.stringify(stripeState.created[0])).not.toMatch(/price_1/);
    expect(JSON.stringify(stripeState.created[0])).toContain('"unit_amount":900');
  });

  it('does not invent a Stripe price_ ID in the handler source', () => {
    const src = readFileSync(join(root, 'api/v1/keys.ts'), 'utf8');
    expect(src).not.toMatch(/price_1/);
    expect(src).toContain('createProCheckoutSession');
  });
});

describe('GET /v1/keys/claims/:id', () => {
  function unpaidClaim(): KeyClaim {
    return {
      id: claimId,
      stripe_session_id: 'cs_test_agent',
      stripe_session_url: sessionUrl,
      status: 'unpaid',
      api_key: null,
      account_id: null,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      claimed_at: null,
    };
  }

  it.each(['payment link', 'unpaid', 'processing'] as const)('ends canceled checkout delivery for %s', async source => {
    const agent = source !== 'payment link';
    if (agent) db.store.claim = { ...unpaidClaim(), status: source };
    vi.mocked(sendEmail).mockClear();
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'canceled',
      items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDks7Q6SHO' } }] },
    });
    await fulfillCheckoutSession({
      id: db.store.claim?.stripe_session_id ?? 'old_checkout',
      customer: 'customer', subscription: 'old_subscription',
      customer_email: 'buyer@example.com', payment_status: 'paid',
      metadata: agent ? { source: 'agent_v1_keys', product: 'pro' } : null,
    } as Stripe.Checkout.Session);

    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
    if (agent) {
      const res = mockRes();
      await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
      expect(res.statusCode).toBe(410);
    }
  });

  it('returns 402 with pay_url and claim_url while unpaid', async () => {
    db.store.claim = unpaidClaim();
    const res = mockRes();
    await claimHandler(
      mockReq({ method: 'GET', query: { id: claimId } }),
      res,
    );
    expect(res.statusCode).toBe(402);
    const body = res.body as { pay_url: string; human_pay_url: string; claim_url: string };
    expect(body.pay_url).toBe(sessionUrl);
    expect(body.human_pay_url).toBe(sessionUrl);
    expect(body.claim_url).toBe(`https://savestate.dev/v1/keys/claims/${claimId}`);
  });

  it.each([
    ['initialization', initDb],
    ['lookup', getKeyClaim],
    ['pickup', consumeKeyClaim],
  ] as const)('retries the paid claim after a store failure during %s', async (_, operation) => {
    db.store.claim = { ...unpaidClaim(), status: 'issued', api_key: 'fixture' };
    vi.mocked(operation).mockRejectedValueOnce(new Error('store offline'));
    const req = mockReq({ method: 'GET', query: { id: claimId } });
    const res = mockRes();
    await claimHandler(req, res);
    expect(res).toMatchObject({
      statusCode: 503,
      headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' },
      body: { error: 'claim_store_unavailable', claim_url: `https://savestate.dev/v1/keys/claims/${claimId}` },
    });
    expect(res.body).not.toHaveProperty('pay_url');

    const retry = mockRes();
    await claimHandler(req, retry);
    expect(retry.body).toEqual({ api_key: 'fixture', claimed: true });
  });

  it('retries the same claim without requesting payment when Stripe status is unavailable', async () => {
    db.store.claim = unpaidClaim();
    stripeState.retrieveSession.mockRejectedValueOnce(new Error('Stripe timeout'));
    const req = mockReq({ method: 'GET', query: { id: claimId } });
    const res = mockRes();
    await claimHandler(req, res);
    expect(res.statusCode).toBe(503);
    expect(res).toMatchObject({ headers: { 'Retry-After': '5' } });
    expect(res.body).toEqual({
      error: 'checkout_status_unavailable',
      claim_url: `https://savestate.dev/v1/keys/claims/${claimId}`,
    });

    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const retry = mockRes();
    await claimHandler(req, retry);
    expect(retry.statusCode).toBe(202);
  });

  it('ends expired checkout retries when Stripe lookup is unavailable', async () => {
    db.store.claim = unpaidClaim();
    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.expired',
      livemode: true,
      data: { object: { id: db.store.claim.stripe_session_id } },
    });
    const response = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), response);
    expect(response.statusCode).toBe(200);

    stripeState.retrieveSession.mockRejectedValueOnce(new Error('Stripe timeout'));
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(410);
    expect(res.body).toEqual({ error: 'claim_expired' });
  });

  it('returns 410 instead of a dead payment link when Stripe expires checkout first', async () => {
    db.store.claim = unpaidClaim();
    stripeState.retrieve = { payment_status: 'unpaid', status: 'expired' };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(410);
    expect(res.body).toEqual({ error: 'claim_expired' });
  });

  it.each([10000, -10000])('keeps delayed checkout pollable until payment fails with %i ms left', async remaining => {
    db.store.claim = { ...unpaidClaim(), expires_at: new Date(Date.now() + remaining).toISOString() };
    stripeState.retrieve = { payment_status: 'unpaid', status: 'complete' };
    const poll = async () => {
      const res = mockRes();
      await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
      return res;
    };
    expect((await poll()).statusCode).toBe(202);

    stripeState.constructEvent.mockReturnValueOnce({
      type: 'checkout.session.async_payment_failed',
      livemode: true,
      data: { object: { id: db.store.claim.stripe_session_id } },
    });
    const response = mockRes();
    await webhookHandler(Object.assign(Readable.from(['{}']), mockReq({})), response);
    expect(response.statusCode).toBe(200);
    expect(await poll()).toMatchObject({ statusCode: 410, body: { error: 'claim_expired' } });
    expect(db.store.accounts).toBe(0);
  });

  it('keeps a late paid checkout claim pollable until the webhook issues its key', async () => {
    db.store.claim = { ...unpaidClaim(), expires_at: new Date(Date.now() - 1000).toISOString() };
    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(202);
    expect(res.body).toEqual({
      status: 'processing',
      claim_url: `https://savestate.dev/v1/keys/claims/${claimId}`,
    });
    expect(db.store.accounts).toBe(0);
  });

  it.each(['unpaid', 'processing'] as const)('returns buyers to setup while completed checkout is %s locally', async status => {
    db.store.claim = { ...unpaidClaim(), status };
    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const query = { id: claimId };
    const browser = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers: { 'sec-fetch-mode': 'navigate' } }), browser);
    expect(browser.statusCode).toBe(303);
    expect(browser.body).toBeUndefined();
    expect(browser).toMatchObject({ headers: {
      Location: '/agent-checkout-return',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    } });
    expect(db.store.claim.status).toBe(status);

    const agent = mockRes();
    await claimHandler(mockReq({ method: 'GET', query }), agent);
    expect(agent).toMatchObject({ statusCode: 202, body: { status: 'processing' } });
  });

  it('returns 202 when Stripe shows paid but the webhook has not issued', async () => {
    db.store.claim = unpaidClaim();
    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(202);
  });

  it.each([-1000, 1000])('returns 202 while processing with %i ms left on the initial claim', async remaining => {
    db.store.claim = {
      ...unpaidClaim(), status: 'processing', expires_at: new Date(Date.now() + remaining).toISOString(),
    };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(202);
  });

  it.each(['image', 'script'])('preserves the paid key when a browser requests it as %s', async destination => {
    db.store.claim = { ...unpaidClaim(), status: 'issued', api_key: 'fixture' };
    const query = { id: claimId };
    const resource = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers: { 'sec-fetch-dest': destination } }), resource);
    expect(resource.statusCode).toBe(204);
    expect(resource.body).toBeUndefined();

    const agent = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers: { 'sec-fetch-dest': 'empty' } }), agent);
    expect(agent.body).toEqual({ api_key: 'fixture', claimed: true });
  });

  it.each([
    { 'sec-purpose': 'prefetch' },
    { 'sec-purpose': 'prefetch;prerender' },
    { purpose: 'prefetch' },
    { 'x-moz': 'prefetch' },
    { 'x-purpose': 'preview' },
    { purpose: 'preview' },
    { 'user-agent': 'Slackbot-LinkExpanding 1.0' },
    { 'user-agent': 'Mozilla/5.0 (compatible; SkypeUriPreview/0.5)' },
    { 'user-agent': 'Twitterbot/1.0' },
    { 'user-agent': 'Mozilla/5.0 (compatible; Discordbot/2.0)' },
    { 'user-agent': 'TelegramBot (like TwitterBot)' },
    { 'user-agent': 'WhatsApp/2.24.1 A' },
    { 'user-agent': 'facebookexternalhit/1.1' },
  ])('preserves the paid key for the agent after link preview %j', async headers => {
    db.store.claim = { ...unpaidClaim(), status: 'issued', api_key: 'fixture' };
    const query = { id: claimId };
    const preview = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers }), preview);
    expect(db.store.claim.status).toBe('issued');
    expect(preview.statusCode).toBe(204);
    expect(preview.body).toBeUndefined();
    expect(preview).toMatchObject({ headers: { 'Cache-Control': 'no-store' } });

    const agent = mockRes();
    await claimHandler(mockReq({ method: 'GET', query }), agent);
    expect(agent.statusCode).toBe(200);
    expect(agent.body).toEqual({ api_key: 'fixture', claimed: true });
    expect(agent).toMatchObject({ headers: { 'Cache-Control': 'no-store' } });
  });

  it.each([
    { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' },
    { 'sec-fetch-dest': 'document' },
    { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    { accept: 'text/html;q=1.0,application/xhtml+xml;q=0.9,*/*;q=0.8' },
    { accept: 'application/xhtml+xml,text/html;q=0.9,*/*;q=0.8' },
    { accept: 'text/html,application/json;q=0' },
  ])('keeps the paid key for the agent when a buyer opens the claim link %j', async headers => {
    db.store.claim = { ...unpaidClaim(), status: 'issued', api_key: 'fixture' };
    const query = { id: claimId };
    const browser = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers }), browser);
    expect(db.store.claim.status).toBe('issued');
    expect(browser.statusCode).toBe(303);
    expect(browser.body).toBeUndefined();
    expect(browser).toMatchObject({ headers: {
      Location: '/agent-checkout-return',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    } });

    const agent = mockRes();
    await claimHandler(mockReq({ method: 'GET', query, headers: { accept: 'application/json' } }), agent);
    expect(agent.body).toEqual({ api_key: 'fixture', claimed: true });
  });

  it.each(['text/html;q=0, */*', 'text/html;q=0.5, application/json', '*/*', '*/*, text/html;q=0.1'])(
    'delivers the paid key to an agent accepting %s',
    async accept => {
      db.store.claim = { ...unpaidClaim(), status: 'issued', api_key: 'fixture' };
      const agent = mockRes();
      await claimHandler(mockReq({ method: 'GET', query: { id: claimId }, headers: { accept } }), agent);
      expect(agent.body).toEqual({ api_key: 'fixture', claimed: true });
    },
  );

  it('returns the api_key once on issued, then 409', async () => {
    db.store.claim = {
      ...unpaidClaim(),
      status: 'issued',
      api_key: 'ss_live_MINTEDSECRET',
    };

    const first = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), first);
    expect(first.statusCode).toBe(200);
    expect((first.body as { api_key: string }).api_key).toBe('ss_live_MINTEDSECRET');

    const second = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), second);
    expect(second.statusCode).toBe(409);
    expect(second.body as { error: string }).toEqual({ error: 'already_claimed' });
  });

  it('does not reopen an expired issued key for a paid checkout', async () => {
    db.store.claim = {
      ...unpaidClaim(), status: 'issued', api_key: 'fixture',
      expires_at: new Date(Date.now() - 1000).toISOString(),
    };
    stripeState.retrieve = { payment_status: 'paid', status: 'complete' };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(410);
    expect(db.store.claim.status).toBe('issued');
  });

  it('returns 410 when the claim is expired', async () => {
    db.store.claim = {
      ...unpaidClaim(),
      expires_at: new Date(Date.now() - 1000).toISOString(),
    };
    const res = mockRes();
    await claimHandler(mockReq({ method: 'GET', query: { id: claimId } }), res);
    expect(res.statusCode).toBe(410);
  });
});

describe('fulfillCheckoutSession', () => {
  it.each([
    ['active', 'team'],
    ['past_due', 'pro'],
  ])('handles a %s Team upgrade before delayed agent checkout fulfillment', async (status, tier) => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status,
      items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
    });
    await fulfillCheckoutSession({
      id: 'upgraded_checkout',
      customer: 'customer',
      subscription: 'upgraded_subscription',
      customer_email: 'buyer@example.com',
      payment_status: 'paid',
      metadata: { source: 'agent_v1_keys', product: 'pro' },
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(
      expect.objectContaining({ tier, stripeSubscriptionId: 'upgraded_subscription' }),
    );
  });

  it('activates Pro by its price ID even when another item comes first', async () => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      items: { data: [
        { price: { id: 'price_other_product', unit_amount: 2900 } },
        { price: { id: 'price_1SuN4PEJ7b5sfPTDks7Q6SHO' } },
      ] },
    });
    await fulfillCheckoutSession({
      id: 'pro_checkout',
      customer: 'customer_pro',
      subscription: 'pro_subscription',
      customer_email: 'buyer@example.com',
      payment_status: 'paid',
    } as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenLastCalledWith(
      expect.objectContaining({ tier: 'pro', stripeSubscriptionId: 'pro_subscription' }),
    );
  });

  it.each([null, { product: 'team' }])('ignores unrelated subscriptions priced like SaveState Team (metadata %j)', async (metadata) => {
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      items: { data: [{ price: { id: 'price_other_product', unit_amount: 2900 } }] },
    });
    vi.mocked(sendEmail).mockClear();
    await fulfillCheckoutSession({
      id: 'other_checkout',
      customer: 'customer_shared',
      subscription: 'other_subscription',
      metadata,
      customer_email: 'buyer@example.com',
      payment_status: 'paid',
    } as Stripe.Checkout.Session);

    expect(db.store.accounts).toBe(0);
    expect(db.store.processed.has('other_checkout')).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([null, 'sub_team'])('recovers the paid Team email from Checkout with subscription=%s', async subscription => {
    stripeState.retrieve = {
      status: 'complete', payment_status: 'paid',
      customer: 'customer_team', subscription: 'sub_team',
      customer_details: { email: 'team@example.com' },
    };
    stripeState.retrieveCustomer.mockResolvedValueOnce({ email: null });
    vi.mocked(sendEmail).mockClear();
    const session = {
      id: 'checkout_team', mode: 'subscription', payment_status: 'paid',
      customer: 'customer_team', subscription,
    } as Stripe.Checkout.Session;

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);

    expect(stripeState.retrieveSession).toHaveBeenCalledTimes(1);
    expect(stripeState.retrieveCustomer).not.toHaveBeenCalled();
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'team@example.com' }));
  });

  it('recovers a paid buyer email from Stripe when checkout omits it', async () => {
    const session = {
      id: 'checkout_customer_email',
      customer: 'customer_email',
      subscription: 'subscription_email',
      payment_status: 'paid',
      metadata: { product: 'team' },
    } as Stripe.Checkout.Session;
    stripeState.retrieveCustomer
      .mockResolvedValueOnce({ email: null })
      .mockResolvedValueOnce({ email: 'buyer@example.com' });
    vi.mocked(sendEmail).mockClear();

    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Missing checkout email');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);
    expect(stripeState.retrieveCustomer).toHaveBeenCalledWith(session.customer);
    expect(stripeState.retrieveCustomer).toHaveBeenCalledTimes(2);
    expect(createAccount).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'buyer@example.com', tier: 'team' }),
    );
    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('delivers the Pro key to the Stripe customer when agent checkout omits email', async () => {
    await keysHandler(mockReq({}), mockRes());
    const checkout = stripeState.created[0] as Stripe.Checkout.SessionCreateParams;
    const session = {
      id: db.store.claim!.stripe_session_id,
      customer: 'customer_agent',
      subscription: 'subscription_agent',
      payment_status: 'paid',
      metadata: checkout.metadata,
    } as Stripe.Checkout.Session;
    stripeState.retrieveCustomer
      .mockResolvedValueOnce({ email: null })
      .mockResolvedValueOnce({ email: 'subscriber@example.com' });
    vi.mocked(sendEmail).mockClear();

    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Missing checkout email');
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);

    expect(db.store.claim?.status).toBe('issued');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'subscriber@example.com' }));
  });

  it('retries welcome email without provisioning the paid account twice', async () => {
    const session = {
      id: 'checkout_mail',
      customer: 'customer_mail',
      subscription: 'subscription_mail',
      customer_details: { email: 'buyer@example.com' },
      metadata: { product: 'team' },
    } as Stripe.Checkout.Session;
    vi.mocked(sendEmail).mockClear().mockRejectedValueOnce(new Error('SMTP unavailable'));

    await expect(fulfillCheckoutSession(session)).rejects.toThrow('Welcome email delivery failed');
    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);

    expect(db.store.accounts).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendEmail).mock.calls[1]).toEqual(vi.mocked(sendEmail).mock.calls[0]);
  });


  it.each([
    ['lookup fails', 'Stripe unavailable', null],
    ['price is missing', 'Checkout subscription is missing its price', null],
    ['price is missing after agent upgrade', 'Checkout subscription is missing its price',
      { source: 'agent_v1_keys', product: 'pro' }],
  ] as const)('leaves Team checkout retryable when Stripe subscription %s', async (scenario, message, metadata) => {
    const session = {
      id: 'checkout_team',
      metadata,
      customer: 'customer_team',
      subscription: 'subscription_team',
      customer_details: { email: 'buyer@example.com' },
    } as Stripe.Checkout.Session;
    if (scenario === 'lookup fails') {
      stripeState.retrieveSubscription.mockRejectedValueOnce(new Error(message));
    } else {
      stripeState.retrieveSubscription.mockResolvedValueOnce({ status: 'active', items: { data: [] } });
    }
    stripeState.retrieveSubscription.mockResolvedValueOnce({
      status: 'active', items: { data: [{ price: { id: teamPrice } }] },
    });
    vi.mocked(sendEmail).mockClear();

    await expect(fulfillCheckoutSession(session)).rejects.toThrow(message);
    expect(db.store.processed.has(session.id)).toBe(false);
    expect(db.store.accounts).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);
    expect(db.store.processed.has(session.id)).toBe(true);
    expect(db.store.accounts).toBe(1);
    expect(createAccount).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'buyer@example.com', tier: 'team' }),
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('mints a real Pro secret and attaches it to the claim', async () => {
    db.store.claim = {
      id: claimId,
      stripe_session_id: 'cs_test_agent',
      stripe_session_url: sessionUrl,
      status: 'unpaid',
      api_key: null,
      account_id: null,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      claimed_at: null,
    };

    await fulfillCheckoutSession({
      id: 'cs_test_agent',
      customer: 'cus_1',
      subscription: 'sub_1',
      customer_email: 'agent@example.com',
      customer_details: { email: 'agent@example.com', name: 'Agent' },
      metadata: { claim_id: claimId, source: 'agent_v1_keys', product: 'pro' },
    } as unknown as Stripe.Checkout.Session);

    expect(createAccount).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'pro', email: 'agent@example.com' }),
    );
    expect(db.store.claim?.status).toBe('issued');
    expect(db.store.claim?.api_key).toBe('ss_live_MINTEDSECRET');
    expect(db.store.accounts).toBe(1);
  });

  it('is idempotent on session.id and never mints Free', async () => {
    db.store.claim = {
      id: claimId,
      stripe_session_id: 'cs_test_agent',
      stripe_session_url: sessionUrl,
      status: 'unpaid',
      api_key: null,
      account_id: null,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      claimed_at: null,
    };

    const session = {
      id: 'cs_test_agent',
      customer: 'cus_1',
      subscription: 'sub_1',
      customer_email: 'agent@example.com',
      customer_details: { email: 'agent@example.com' },
      metadata: { claim_id: claimId, source: 'agent_v1_keys', product: 'pro' },
    } as unknown as Stripe.Checkout.Session;

    await fulfillCheckoutSession(session);
    await fulfillCheckoutSession(session);

    expect(db.store.accounts).toBe(1);
    expect(createAccount).not.toHaveBeenCalledWith(expect.objectContaining({ tier: 'free' }));
  });
});

describe('402 schema helper', () => {
  it('requires pay_url and claim_url', () => {
    const body = paymentRequiredBody({
      pay_url: sessionUrl,
      claim_url: `https://savestate.dev/v1/keys/claims/${claimId}`,
    });
    expect(body.pay_url).toBe(sessionUrl);
    expect(body.claim_url).toContain('/v1/keys/claims/');
    expect(body.human_pay_url).toBe(body.pay_url);
  });
});
