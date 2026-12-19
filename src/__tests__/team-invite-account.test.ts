import { DatabaseSync } from 'node:sqlite';

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { expect, it, vi } from 'vitest';

import { sendEmail } from '../../api/lib/email.js';
import { getTeamForAccount } from '../../api/lib/db.js';
import handler from '../../api/team/members.js';

let db: DatabaseSync;

vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: string[]) =>
    db.prepare(parts.join('?').replace(/::uuid/g, '')).all(...values),
}));
vi.mock('../../api/lib/email.js', () => ({ sendEmail: vi.fn() }));
vi.mock('../../api/lib/db.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../api/lib/db.js')>(),
  initDb: vi.fn(),
  appendAuditLog: vi.fn(),
}));

it('links a Team invitation to the exact mixed-case checkout account', async () => {
  vi.stubEnv('DATABASE_URL', 'local');
  db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE accounts (id TEXT, email TEXT UNIQUE, api_key TEXT, tier TEXT);
      INSERT INTO accounts VALUES
        ('owner', 'owner@example.com', 'ss_live_fixture', 'team'),
        ('intended', 'Buyer+Pro@example.com', NULL, 'pro'),
        ('other', 'buyer+pro@example.com', NULL, 'pro');
      CREATE TABLE teams (id TEXT, name TEXT, owner_account_id TEXT);
      INSERT INTO teams VALUES ('workspace', 'Design', 'owner');
      CREATE TABLE team_members (team_id TEXT, account_id TEXT, email TEXT, role TEXT);
    `);
    const req = {
      method: 'POST', url: '/api/team/members',
      headers: { authorization: 'Bearer ss_live_fixture' },
      body: { email: ' Buyer+Pro@example.com ' },
    } as VercelRequest;
    const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
    await handler(req, res as unknown as VercelResponse);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(await getTeamForAccount('intended')).toMatchObject({ id: 'workspace' });
    expect(await getTeamForAccount('other')).toBeNull();
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'Buyer+Pro@example.com' }));
  } finally {
    db.close();
    vi.unstubAllEnvs();
  }
});
