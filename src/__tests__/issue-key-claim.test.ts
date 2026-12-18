import { DatabaseSync } from 'node:sqlite';

import { expect, it, vi } from 'vitest';

import { createAccount, expirePendingKeyClaim, issueKeyClaim, markKeyClaimProcessing } from '../../api/lib/db.js';

vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: string[]) => {
    const sql = parts.join('?').replace(/::(uuid|timestamptz)/g, '');
    return db.prepare(sql).all(...values);
  },
}));

let db: DatabaseSync;

it('issues the key to the paid session even when metadata names another claim', async () => {
  vi.stubEnv('DATABASE_URL', 'local');
  db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE key_claims (
      id TEXT PRIMARY KEY, stripe_session_id TEXT UNIQUE, status TEXT,
      api_key TEXT, account_id TEXT, expires_at TEXT
    );
    INSERT INTO key_claims (id, stripe_session_id, status) VALUES
      ('buyer', 'paid-session', 'unpaid'), ('other', 'other-session', 'unpaid')`);

    await expirePendingKeyClaim('paid-session', 'payment_failed');
    expect(db.prepare("SELECT status FROM key_claims WHERE id = 'buyer'").get())
      .toEqual({ status: 'expired' });
    // A later signed payment can recover this session even after failure.
    await markKeyClaimProcessing('paid-session');
    await expirePendingKeyClaim('paid-session', 'expired');
    await expirePendingKeyClaim('paid-session', 'payment_failed');
    const checkout = {
      sessionId: 'paid-session',
      claimId: 'other',
      apiKey: 'fixture',
      accountId: 'buyer-account',
      expiresAt: new Date(Date.now() + 60000),
    };
    const issued = await issueKeyClaim(checkout);
    expect(issued?.id).toBe('buyer');

    expect(db.prepare("SELECT status, api_key FROM key_claims WHERE id = 'other'").get())
      .toEqual({ status: 'unpaid', api_key: null });
    await markKeyClaimProcessing('other-session');
    await expirePendingKeyClaim('other-session', 'canceled');
    await expirePendingKeyClaim('paid-session', 'canceled');
    expect(db.prepare("SELECT status FROM key_claims WHERE id = 'buyer'").get())
      .toEqual({ status: 'issued' });
    expect(db.prepare("SELECT status, api_key FROM key_claims WHERE id = 'other'").get())
      .toEqual({ status: 'expired', api_key: null });
  } finally {
    db.close();
    vi.unstubAllEnvs();
  }
});

it('closes a repeat purchase without persisting the account key in the claim', async () => {
  vi.stubEnv('DATABASE_URL', 'local');
  db = new DatabaseSync(':memory:');
  try {
    db.function('NOW', () => new Date().toISOString());
    db.exec(`CREATE TABLE accounts (
      id TEXT DEFAULT 'buyer', email TEXT UNIQUE, name TEXT, api_key TEXT, tier TEXT,
      stripe_customer_id TEXT, stripe_subscription_id TEXT, stripe_status TEXT,
      storage_limit_bytes INTEGER, updated_at TEXT
    );
    CREATE TABLE key_claims (
      stripe_session_id TEXT UNIQUE, status TEXT, api_key TEXT, account_id TEXT,
      expires_at TEXT, claimed_at TEXT
    );
    INSERT INTO key_claims (stripe_session_id, status) VALUES ('repeat', 'processing')`);
    const buyer = {
      email: 'buyer@example.com', stripeCustomerId: 'customer', stripeSubscriptionId: 'first',
      tier: 'pro' as const,
    };
    expect((await createAccount(buyer)).keyCreated).toBe(true);
    const account = await createAccount({ ...buyer, stripeSubscriptionId: 'repeat' });
    expect(account.keyCreated).toBe(false);
    const claim = await issueKeyClaim({
      sessionId: 'repeat', accountId: account.id, apiKey: null, expiresAt: new Date(),
    });
    expect(claim).toMatchObject({ status: 'claimed', api_key: null, claimed_at: null });
  } finally {
    db.close();
    vi.unstubAllEnvs();
  }
});
