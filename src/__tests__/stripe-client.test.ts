import { afterEach, expect, it, vi } from 'vitest';

import { getStripe, setStripeForTests } from '../../api/lib/stripe-client.js';

const initialize = vi.hoisted(() => vi.fn());
vi.mock('stripe', () => ({
  default: class {
    constructor(key: string) {
      initialize(key);
    }
  },
}));

afterEach(() => {
  setStripeForTests(null);
  initialize.mockClear();
  vi.unstubAllEnvs();
});

it.each(['sk', 'rk'])('initializes production checkout with a padded live %s key', prefix => {
  vi.stubEnv('VERCEL_ENV', 'production');
  const fixture = prefix + '_live_fixture';
  vi.stubEnv('STRIPE_SECRET_KEY', '  ' + fixture + '\r\n');

  getStripe();

  expect(initialize).toHaveBeenCalledWith(fixture);
});

it.each(['sk', 'rk'])('rejects a padded test %s key in production', prefix => {
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('STRIPE_SECRET_KEY', '  ' + prefix + '_test_fixture\n');

  expect(getStripe).toThrow('Production requires a live Stripe key');
  expect(initialize).not.toHaveBeenCalled();
});
