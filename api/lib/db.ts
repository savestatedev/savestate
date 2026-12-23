/**
 * SaveState Account Database
 *
 * Uses Neon (serverless Postgres) via Vercel integration.
 * Stores accounts, API keys, and subscription status.
 */

import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

let _sql: NeonQueryFunction<false, false> | null = null;

export function getDb(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL?.trim() || process.env.NEON_DATABASE_URL?.trim();
    if (!url) {
      throw new Error('DATABASE_URL or NEON_DATABASE_URL environment variable is required');
    }
    _sql = neon(url);
  }
  return _sql;
}

/**
 * Initialize the database schema.
 */
export async function initDb(): Promise<void> {
  const sql = getDb();

  await sql`
    CREATE TABLE IF NOT EXISTS accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      api_key TEXT UNIQUE NOT NULL,
      tier TEXT NOT NULL DEFAULT 'free',
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      stripe_status TEXT DEFAULT 'inactive',
      storage_used_bytes BIGINT DEFAULT 0,
      storage_limit_bytes BIGINT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_accounts_api_key ON accounts(api_key)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_accounts_stripe_customer ON accounts(stripe_customer_id)
  `;

  // ─── Team-tier tables ──────────────────────────────────────
  await sql`
    CREATE TABLE IF NOT EXISTS teams (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      owner_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      stripe_subscription_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS team_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('owner','admin','member','viewer')),
      invited_at TIMESTAMPTZ DEFAULT NOW(),
      accepted_at TIMESTAMPTZ
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_team_members_account ON team_members(account_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      actor_account_id UUID,
      action TEXT NOT NULL,
      resource_type TEXT,
      resource_id TEXT,
      metadata JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_audit_log_team_created
      ON audit_log(team_id, created_at DESC)
  `;

  // ─── Agent key-claim tables ────────────────────────────────
  // Agents cannot read the welcome-email inbox. Claims let them
  // collect a Pro key once after checkout.session.completed.
  await sql`
    CREATE TABLE IF NOT EXISTS key_claims (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      stripe_session_id TEXT UNIQUE NOT NULL,
      stripe_session_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('unpaid', 'processing', 'issued', 'claimed', 'expired')),
      api_key TEXT,
      account_id UUID,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      claimed_at TIMESTAMPTZ
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_key_claims_session
      ON key_claims(stripe_session_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS processed_checkout_sessions (
      stripe_session_id TEXT PRIMARY KEY,
      account_id UUID,
      processed_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  // NULL keeps historical checkouts complete. A future timestamp leases a send.
  await sql`
    ALTER TABLE processed_checkout_sessions
    ADD COLUMN IF NOT EXISTS welcome_due_at TIMESTAMPTZ
  `;
}

// ─── Account Operations ──────────────────────────────────────

export interface Account {
  id: string;
  email: string;
  name: string | null;
  api_key: string;
  tier: 'free' | 'pro' | 'team';
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_status: string;
  storage_used_bytes: number;
  storage_limit_bytes: number;
  created_at: string;
  updated_at: string;
}

/**
 * Generate a secure API key.
 */
export function generateApiKey(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const prefix = 'ss_live_';
  let key = '';
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  for (const b of bytes) {
    key += chars[b % chars.length];
  }
  return prefix + key;
}

/**
 * Storage limits by tier.
 */
export const TIER_LIMITS: Record<string, number> = {
  free: 0,                          // No cloud storage
  pro: 10 * 1024 * 1024 * 1024,    // 10 GB
  team: 50 * 1024 * 1024 * 1024,   // 50 GB
};

/**
 * Create a new account from a Stripe checkout.
 */
export async function createAccount(params: {
  email: string;
  name?: string;
  tier: 'pro' | 'team';
  stripeCustomerId: string;
  stripeSubscriptionId: string;
}): Promise<Account & { keyCreated: boolean }> {
  const sql = getDb();
  const apiKey = generateApiKey();
  const storageLimit = TIER_LIMITS[params.tier] || 0;

  // Check if account already exists (upgrade case)
  const existing = await sql`
    SELECT * FROM accounts WHERE email = ${params.email}
  `;

  if (existing.length > 0) {
    // Upgrade existing account
    const updated = await sql`
      UPDATE accounts SET 
        tier = ${params.tier}, 
        stripe_customer_id = ${params.stripeCustomerId}, 
        stripe_subscription_id = ${params.stripeSubscriptionId},
        stripe_status = 'active',
        storage_limit_bytes = ${storageLimit},
        updated_at = NOW()
      WHERE email = ${params.email}
      RETURNING *
    `;
    return { ...(updated[0] as unknown as Account), keyCreated: false };
  }

  // Create new account
  const result = await sql`
    INSERT INTO accounts (email, name, api_key, tier, stripe_customer_id, stripe_subscription_id, stripe_status, storage_limit_bytes)
    VALUES (${params.email}, ${params.name || null}, ${apiKey}, ${params.tier}, ${params.stripeCustomerId}, ${params.stripeSubscriptionId}, 'active', ${storageLimit})
    RETURNING *
  `;
  return { ...(result[0] as unknown as Account), keyCreated: true };
}

/**
 * Look up an account by API key.
 */
export async function getAccountByApiKey(apiKey: string): Promise<Account | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM accounts WHERE api_key = ${apiKey}
  `;
  if (!result.length) return null;
  const account = result[0] as unknown as Account;
  // Neon returns BIGINT as text. Both plan quotas fit safely in JS numbers.
  return {
    ...account,
    storage_used_bytes: Number(account.storage_used_bytes),
    storage_limit_bytes: Number(account.storage_limit_bytes),
  };
}

/**
 * Look up an account by Stripe customer ID.
 */
export async function getAccountByStripeCustomer(customerId: string): Promise<Account | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM accounts WHERE stripe_customer_id = ${customerId}
  `;
  return result.length > 0 ? (result[0] as unknown as Account) : null;
}

export async function hasFreeSubscription(customerId: string, subscriptionId: string): Promise<boolean> {
  const sql = getDb();
  const rows = await sql`
    SELECT 1 FROM accounts
    WHERE stripe_customer_id = ${customerId}
      AND stripe_subscription_id = ${subscriptionId}
      AND tier = 'free'
  `;
  return rows.length > 0;
}

/**
 * Update subscription status (from webhook events).
 */
export async function updateSubscriptionStatus(
  stripeCustomerId: string,
  stripeSubscriptionId: string,
  status: string,
  tier?: string,
): Promise<void> {
  const sql = getDb();

  if (status === 'canceled' || status === 'unpaid') {
    // Downgrade to free on cancellation
    await sql`
      UPDATE accounts SET 
        stripe_status = ${status},
        tier = 'free',
        storage_limit_bytes = 0,
        updated_at = NOW()
      WHERE stripe_customer_id = ${stripeCustomerId}
        AND stripe_subscription_id = ${stripeSubscriptionId}
    `;
  } else if (tier) {
    const storageLimit = TIER_LIMITS[tier] || 0;
    await sql`
      UPDATE accounts SET 
        stripe_status = ${status},
        tier = ${tier},
        storage_limit_bytes = ${storageLimit},
        updated_at = NOW()
      WHERE stripe_customer_id = ${stripeCustomerId}
        AND stripe_subscription_id = ${stripeSubscriptionId}
    `;
  } else {
    await sql`
      UPDATE accounts SET 
        stripe_status = ${status},
        updated_at = NOW()
      WHERE stripe_customer_id = ${stripeCustomerId}
        AND stripe_subscription_id = ${stripeSubscriptionId}
    `;
  }
}

/**
 * Update storage usage for an account (by API key).
 */
export async function updateStorageUsage(apiKey: string, bytesUsed: number): Promise<void> {
  const sql = getDb();
  await sql`
    UPDATE accounts SET 
      storage_used_bytes = ${bytesUsed}, 
      updated_at = NOW() 
    WHERE api_key = ${apiKey}
  `;
}

/**
 * Update storage usage for an account (by account ID).
 */
export async function updateStorageUsageById(accountId: string, bytesUsed: number): Promise<void> {
  const sql = getDb();
  await sql`
    UPDATE accounts SET
      storage_used_bytes = ${bytesUsed},
      updated_at = NOW()
    WHERE id = ${accountId}::uuid
  `;
}

// ─── Team Operations ──────────────────────────────────────────

export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Team {
  id: string;
  name: string;
  owner_account_id: string;
  stripe_subscription_id: string | null;
  created_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  account_id: string | null;
  email: string;
  role: TeamRole;
  invited_at: string;
  accepted_at: string | null;
}

export interface AuditLogEntry {
  id: string;
  team_id: string;
  actor_account_id: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

/**
 * Look up an account by email.
 */
export async function getAccountByEmail(email: string): Promise<Account | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM accounts WHERE email = ${email}
  `;
  return result.length > 0 ? (result[0] as unknown as Account) : null;
}

/**
 * Create a new team and seat the calling owner as the first member.
 */
export async function createTeam(params: {
  name: string;
  ownerAccountId: string;
  ownerEmail: string;
  stripeSubscriptionId?: string | null;
}): Promise<Team> {
  const sql = getDb();
  // A partial team would block the buyer's next attempt with a 409.
  const inserted = await sql`
    WITH new_team AS (
      INSERT INTO teams (name, owner_account_id, stripe_subscription_id)
      VALUES (${params.name}, ${params.ownerAccountId}::uuid, ${params.stripeSubscriptionId ?? null})
      RETURNING *
    ), owner_seat AS (
      INSERT INTO team_members (team_id, account_id, email, role, accepted_at)
      SELECT id, owner_account_id, ${params.ownerEmail}, 'owner', NOW() FROM new_team
      RETURNING team_id
    )
    SELECT t.* FROM new_team t JOIN owner_seat s ON s.team_id = t.id
  `;
  return inserted[0] as unknown as Team;
}

/**
 * Find the team that an account owns or is a member of.
 * Returns the first match (an account is expected to belong to at most one team for this iteration).
 */
export async function getTeamForAccount(accountId: string): Promise<Team | null> {
  const sql = getDb();
  const result = await sql`
    SELECT t.* FROM teams t
    LEFT JOIN team_members m ON m.team_id = t.id
    WHERE t.owner_account_id = ${accountId}::uuid
       OR m.account_id = ${accountId}::uuid
    LIMIT 1
  `;
  return result.length > 0 ? (result[0] as unknown as Team) : null;
}

/**
 * Look up a team by id.
 */
export async function getTeamById(teamId: string): Promise<Team | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM teams WHERE id = ${teamId}::uuid
  `;
  return result.length > 0 ? (result[0] as unknown as Team) : null;
}

/**
 * Add a member (or pending invite) to a team.
 * If an account with that email already exists, link account_id; otherwise leave null until they sign up.
 */
export async function addTeamMember(params: {
  teamId: string;
  email: string;
  role: TeamRole;
}): Promise<TeamMember> {
  const sql = getDb();
  const account = await getAccountByEmail(params.email);

  // An owner can resend after checkout. Keep the original invitation and
  // its audit history, without changing any already-linked member's role.
  if (account) {
    const linked = await sql`
      UPDATE team_members
      SET account_id = ${account.id}::uuid, role = ${params.role}
      WHERE team_id = ${params.teamId}::uuid AND email = ${params.email}
        AND account_id IS NULL
      RETURNING *
    `;
    if (linked.length) return linked[0] as unknown as TeamMember;
  }

  // SMTP can fail after the invitation is saved. A resend must reuse the
  // same membership and must never replace a linked account's role.
  const existing = await sql`
    SELECT * FROM team_members
    WHERE team_id = ${params.teamId}::uuid AND email = ${params.email}
    LIMIT 1
  `;
  if (existing.length) return existing[0] as unknown as TeamMember;

  const inserted = account
    ? await sql`
        INSERT INTO team_members (team_id, account_id, email, role)
        VALUES (${params.teamId}::uuid, ${account.id}::uuid, ${params.email}, ${params.role})
        RETURNING *
      `
    : await sql`
        INSERT INTO team_members (team_id, account_id, email, role)
        VALUES (${params.teamId}::uuid, NULL, ${params.email}, ${params.role})
        RETURNING *
      `;
  return inserted[0] as unknown as TeamMember;
}

/**
 * List all members of a team.
 */
export async function listTeamMembers(teamId: string): Promise<TeamMember[]> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM team_members
    WHERE team_id = ${teamId}::uuid
    ORDER BY invited_at ASC
  `;
  return result as unknown as TeamMember[];
}

/**
 * Look up a single team member by account id within a team.
 */
export async function getTeamMember(teamId: string, accountId: string): Promise<TeamMember | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM team_members
    WHERE team_id = ${teamId}::uuid AND account_id = ${accountId}::uuid
    LIMIT 1
  `;
  return result.length > 0 ? (result[0] as unknown as TeamMember) : null;
}

/**
 * Remove a member from a team by account_id.
 */
export async function removeTeamMember(teamId: string, accountId: string): Promise<boolean> {
  const sql = getDb();
  const result = await sql`
    DELETE FROM team_members
    WHERE team_id = ${teamId}::uuid AND account_id = ${accountId}::uuid
    RETURNING id
  `;
  return result.length > 0;
}

/**
 * Append an audit-log row.
 */
export async function appendAuditLog(params: {
  teamId: string;
  actorAccountId: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const sql = getDb();
  const metadataJson = params.metadata ? JSON.stringify(params.metadata) : null;

  if (params.actorAccountId) {
    await sql`
      INSERT INTO audit_log (team_id, actor_account_id, action, resource_type, resource_id, metadata)
      VALUES (
        ${params.teamId}::uuid,
        ${params.actorAccountId}::uuid,
        ${params.action},
        ${params.resourceType ?? null},
        ${params.resourceId ?? null},
        ${metadataJson}::jsonb
      )
    `;
  } else {
    await sql`
      INSERT INTO audit_log (team_id, actor_account_id, action, resource_type, resource_id, metadata)
      VALUES (
        ${params.teamId}::uuid,
        NULL,
        ${params.action},
        ${params.resourceType ?? null},
        ${params.resourceId ?? null},
        ${metadataJson}::jsonb
      )
    `;
  }
}

/**
 * Query the audit log for a team. Caller is responsible for authorization.
 *
 * Pagination: results are ordered by created_at DESC (id DESC tiebreak). Pass a
 * `cursor` from a prior page (the last row's id, ISO timestamp tuple) to get
 * the next slice. Returns at most `limit` rows.
 */
export async function queryAuditLog(params: {
  teamId: string;
  since?: Date | null;
  until?: Date | null;
  limit: number;
  cursorCreatedAt?: Date | null;
  cursorId?: string | null;
}): Promise<AuditLogEntry[]> {
  const sql = getDb();
  const since = params.since ? params.since.toISOString() : null;
  const until = params.until ? params.until.toISOString() : null;
  const cursorCreatedAt = params.cursorCreatedAt ? params.cursorCreatedAt.toISOString() : null;
  const cursorId = params.cursorId ?? null;

  const result = await sql`
    SELECT * FROM audit_log
    WHERE team_id = ${params.teamId}::uuid
      AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
      AND (${until}::timestamptz IS NULL OR created_at <= ${until}::timestamptz)
      AND (
        ${cursorCreatedAt}::timestamptz IS NULL
        OR (created_at, id) < (${cursorCreatedAt}::timestamptz, ${cursorId}::uuid)
      )
    ORDER BY created_at DESC, id DESC
    LIMIT ${params.limit}
  `;
  return result as unknown as AuditLogEntry[];
}

// ─── Agent key claims ─────────────────────────────────────────

export type KeyClaimStatus = 'unpaid' | 'processing' | 'issued' | 'claimed' | 'expired';

export interface KeyClaim {
  id: string;
  stripe_session_id: string;
  stripe_session_url: string;
  status: KeyClaimStatus;
  api_key: string | null;
  account_id: string | null;
  created_at: string;
  expires_at: string;
  claimed_at: string | null;
}

export async function createKeyClaim(params: {
  id: string;
  stripeSessionId: string;
  stripeSessionUrl: string;
  expiresAt: Date;
}): Promise<KeyClaim> {
  const sql = getDb();
  const expiresAt = params.expiresAt.toISOString();
  const result = await sql`
    INSERT INTO key_claims (id, stripe_session_id, stripe_session_url, status, expires_at)
    VALUES (
      ${params.id}::uuid,
      ${params.stripeSessionId},
      ${params.stripeSessionUrl},
      'unpaid',
      ${expiresAt}::timestamptz
    )
    RETURNING *
  `;
  return result[0] as unknown as KeyClaim;
}

export async function getKeyClaim(claimId: string): Promise<KeyClaim | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM key_claims WHERE id = ${claimId}::uuid
  `;
  return result.length > 0 ? (result[0] as unknown as KeyClaim) : null;
}

export async function getKeyClaimBySessionId(sessionId: string): Promise<KeyClaim | null> {
  const sql = getDb();
  const result = await sql`
    SELECT * FROM key_claims WHERE stripe_session_id = ${sessionId}
  `;
  return result.length > 0 ? (result[0] as unknown as KeyClaim) : null;
}

export async function expirePendingKeyClaim(
  sessionId: string,
  reason: 'payment_failed' | 'expired' | 'canceled',
): Promise<void> {
  const sql = getDb();
  // A stale payment failure or expiration must not interrupt confirmed fulfillment.
  // Cancellation can also end a stalled attempt before a key was issued.
  const pendingStatus = reason === 'canceled' ? 'processing' : 'unpaid';
  await sql`
    UPDATE key_claims SET status = 'expired'
    WHERE stripe_session_id = ${sessionId} AND status IN ('unpaid', ${pendingStatus})
  `;
}

export async function markKeyClaimProcessing(sessionId: string): Promise<void> {
  const sql = getDb();
  await sql`
    UPDATE key_claims SET status = 'processing'
    WHERE stripe_session_id = ${sessionId} AND status IN ('unpaid', 'expired')
  `;
}

export async function issueKeyClaim(params: {
  sessionId: string;
  apiKey: string | null;
  accountId: string;
  expiresAt: Date;
}): Promise<KeyClaim | null> {
  const sql = getDb();
  const expiresAt = params.expiresAt.toISOString();
  // The unique Checkout session links payment to the buyer's original claim.
  // Stripe metadata can change after the claim URL has been handed out.
  // Email-only delivery closes the claim without a redemption timestamp.
  const status = params.apiKey === null ? 'claimed' : 'issued';
  const result = await sql`
    UPDATE key_claims SET
      status = ${status},
      api_key = ${params.apiKey},
      account_id = ${params.accountId}::uuid,
      expires_at = ${expiresAt}::timestamptz
    WHERE stripe_session_id = ${params.sessionId}
      AND status IN ('unpaid', 'processing')
    RETURNING *
  `;
  return result.length > 0 ? (result[0] as unknown as KeyClaim) : null;
}

/**
 * Return the minted key exactly once. Concurrent callers: only one wins.
 * Lock the issued row so we can return its original key and erase it in
 * the same statement. A second cleanup query could fail after consumption.
 */
export async function consumeKeyClaim(claimId: string): Promise<string | null> {
  const sql = getDb();
  const result = await sql`
    WITH issued AS (
      SELECT id, api_key FROM key_claims
      WHERE id = ${claimId}::uuid AND status = 'issued'
      FOR UPDATE
    )
    UPDATE key_claims AS claim
    SET status = 'claimed', claimed_at = NOW(), api_key = NULL
    FROM issued
    WHERE claim.id = issued.id
    RETURNING issued.api_key
  `;
  if (result.length === 0) return null;
  return (result[0] as { api_key: string | null }).api_key;
}

// A crashed sender can be retried after the lease expires.
export async function claimWelcomeEmail(sessionId: string): Promise<Pick<Account, 'email' | 'name' | 'tier' | 'api_key'> | null> {
  const sql = getDb();
  const rows = await sql`
    UPDATE processed_checkout_sessions AS p
    SET welcome_due_at = NOW() + INTERVAL '1 minute'
    FROM accounts AS a
    WHERE p.stripe_session_id = ${sessionId} AND p.account_id = a.id
      AND p.welcome_due_at <= NOW()
    RETURNING a.email, a.name, a.tier, a.api_key
  `;
  if (rows.length) return rows[0] as unknown as Account;
  // A duplicate arriving during a send must not acknowledge a crashed attempt.
  const pending = await sql`
    SELECT 1 FROM processed_checkout_sessions
    WHERE stripe_session_id = ${sessionId} AND welcome_due_at IS NOT NULL
  `;
  if (pending.length) throw new Error('Welcome email delivery pending');
  return null;
}

export async function finishWelcomeEmail(sessionId: string, delivered: boolean): Promise<void> {
  const sql = getDb();
  await sql`
    UPDATE processed_checkout_sessions
    SET welcome_due_at = CASE WHEN ${delivered} THEN NULL ELSE NOW() END
    WHERE stripe_session_id = ${sessionId}
  `;
}

export async function isCheckoutSessionProcessed(sessionId: string): Promise<boolean> {
  const sql = getDb();
  const result = await sql`
    SELECT 1 FROM processed_checkout_sessions WHERE stripe_session_id = ${sessionId}
  `;
  return result.length > 0;
}

/**
 * Record that a Stripe Checkout session has been fulfilled.
 * Returns true if this caller won the insert (first fulfillment).
 */
export async function markCheckoutSessionProcessed(
  sessionId: string,
  accountId: string,
): Promise<boolean> {
  const sql = getDb();
  const result = await sql`
    INSERT INTO processed_checkout_sessions (stripe_session_id, account_id, welcome_due_at)
    VALUES (${sessionId}, ${accountId}::uuid, NOW())
    ON CONFLICT (stripe_session_id) DO NOTHING
    RETURNING stripe_session_id
  `;
  return result.length > 0;
}
