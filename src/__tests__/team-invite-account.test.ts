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

it.each([false, true])('links the exact checkout account without duplicating a pending invite (pending=%s)', async pending => {
  vi.stubEnv('DATABASE_URL', 'local');
  db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE accounts (id TEXT, email TEXT UNIQUE, api_key TEXT, tier TEXT);
      INSERT INTO accounts VALUES
        ('owner', 'owner@example.com', 'ss_live_fixture', 'team'),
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
    if (pending) {
      db.exec("INSERT INTO team_members VALUES ('another', NULL, 'Buyer+Pro@example.com', 'viewer')");
      await handler({ ...req, body: { ...req.body, role: 'viewer' } } as VercelRequest, res as unknown as VercelResponse);
      expect(vi.mocked(sendEmail).mock.calls[0][0].html).toContain('https://savestate.dev/pricing');
      expect(await getTeamForAccount('other')).toBeNull();
      vi.clearAllMocks();
    }

    db.exec("INSERT INTO accounts VALUES ('intended', 'Buyer+Pro@example.com', NULL, 'pro')");
    await handler(req, res as unknown as VercelResponse);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(await getTeamForAccount('intended')).toMatchObject({ id: 'workspace' });
    expect(await getTeamForAccount('other')).toBeNull();
    expect(db.prepare("SELECT account_id, role FROM team_members WHERE team_id = 'workspace'").all())
      .toEqual([{ account_id: 'intended', role: 'member' }]);
    if (pending) {
      expect(db.prepare("SELECT account_id FROM team_members WHERE team_id = 'another'").get())
        .toEqual({ account_id: null });
    }
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'Buyer+Pro@example.com',
      html: expect.stringContaining('savestate team status'),
    }));
    expect(vi.mocked(sendEmail).mock.calls[0][0].html).not.toContain('/pricing');
  } finally {
    vi.clearAllMocks();
    db.close();
    vi.unstubAllEnvs();
  }
});
