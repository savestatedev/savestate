import type { VercelRequest, VercelResponse } from '@vercel/node';
import { expect, it, vi } from 'vitest';

vi.mock('../../api/lib/db.js', () => ({
  initDb: vi.fn(),
  getAccountByApiKey: async () => ({ id: 'buyer', tier: 'team' }),
  getTeamForAccount: async (id: string) => id === 'buyer' ? { id: 'workspace' } : null,
  listTeamMembers: async (id: string) => id === 'workspace'
    ? [{ account_id: 'buyer', role: 'owner', email: 'buyer@example.com', accepted_at: '2026-12-15' }]
    : [],
}));

it('serves the new Team owner at the dashboard members route', async () => {
  const { default: handler } = await import('../../api/team/members.js');
  const req = {
    method: 'GET',
    url: '/api/team/members',
    headers: { authorization: 'Bearer ss_live_fixture' },
  } as VercelRequest;
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await handler(req, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(200);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    members: [expect.objectContaining({
      role: 'owner', email: 'buyer@example.com', acceptedAt: '2026-12-15',
    })],
  }));
});

it('rejects anonymous requests before listing members', async () => {
  const { default: handler } = await import('../../api/team/members.js');
  const req = { method: 'GET', url: '/api/team/members', headers: {} } as VercelRequest;
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
  await handler(req, res as unknown as VercelResponse);
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith({ error: 'Missing API key' });
});
