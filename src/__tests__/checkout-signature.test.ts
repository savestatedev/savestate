import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

import type { VercelRequest, VercelResponse } from '@vercel/node';
import Stripe from 'stripe';
import { afterEach, expect, it, vi } from 'vitest';

import { createAccount } from '../../api/lib/db.js';

vi.mock('../../api/lib/stripe-client.js', () => ({
  getStripe: () => ({
    webhooks: Stripe.webhooks,
    subscriptions: {
      retrieve: async () => ({
        status: 'active',
        items: { data: [{ price: { id: 'price_1SuN4PEJ7b5sfPTDmE9uHVM6' } }] },
      }),
    },
  }),
}));
vi.mock('../../api/lib/db.js', () => ({
  initDb: vi.fn(),
  isCheckoutSessionProcessed: async () => false,
  markKeyClaimProcessing: vi.fn(),
  createAccount: vi.fn(async () => ({ id: 'account' })),
  issueKeyClaim: vi.fn(),
  markCheckoutSessionProcessed: vi.fn(),
  claimWelcomeEmail: async () => null,
}));

afterEach(() => { vi.unstubAllEnvs(); });

it('leaves fulfillment retryable without a configured signing secret', async () => {
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', '  ');
  const { default: webhook } = await import('../../api/webhook.js');
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await webhook({ method: 'POST', headers: {} } as VercelRequest, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(503);
});

it.each([
  { tampered: false, status: 200, padded: true },
  { tampered: false, status: 200, padded: false },
  { tampered: true, status: 400, padded: false },
])('verifies a split UTF-8 checkout name (tampered=$tampered, padded=$padded)', async ({ tampered, status, padded }) => {
  vi.mocked(createAccount).mockClear();
  const secret = randomUUID();
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', padded ? ` ${secret}\n` : secret);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { default: webhook } = await import('../../api/webhook.js');
    const payload = JSON.stringify({
      type: 'checkout.session.completed',
      livemode: true,
      data: { object: {
        id: 'checkout_unicode',
        customer: 'customer_unicode',
        subscription: 'subscription_unicode',
        payment_status: 'paid',
        customer_details: { name: 'Café', email: 'buyer@example.com' },
        metadata: { product: 'team' },
      } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    const bytes = Buffer.from(tampered ? payload.replace('Café', 'Café!') : payload);
    const split = bytes.indexOf('é') + 1;
    const req = Object.assign(Readable.from([bytes.subarray(0, split), bytes.subarray(split)]), {
      method: 'POST',
      headers: { 'stripe-signature': signature },
    });
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await webhook(req as unknown as VercelRequest, res as unknown as VercelResponse);
    expect(res.status).toHaveBeenCalledWith(status);
    if (tampered) {
      expect(createAccount).not.toHaveBeenCalled();
      return;
    }
    expect(createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: 'Café', tier: 'team' }));
  } finally {
    log.mockRestore();
  }
});
