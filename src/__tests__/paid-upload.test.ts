import { Readable } from 'node:stream';

import { types } from '@neondatabase/serverless';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterEach, expect, it, vi } from 'vitest';

import { TIER_LIMITS } from '../../api/lib/db.js';

const sql = vi.hoisted(() => vi.fn());
vi.mock('@neondatabase/serverless', async (importOriginal) => ({
  ...await importOriginal<typeof import('@neondatabase/serverless')>(),
  neon: () => sql,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  { used: 200_000, expected: 200 },
  { used: TIER_LIMITS.pro - 1, expected: 413 },
])('checks a second Pro upload against $used bytes already stored', async ({ used, expected }) => {
  vi.stubEnv('DATABASE_URL', 'mock');
  vi.stubEnv('R2_ENDPOINT', 'https://storage.invalid');
  vi.stubEnv('R2_BUCKET', 'mock');
  vi.stubEnv('R2_ACCESS_KEY_ID', 'mock');
  vi.stubEnv('R2_SECRET_ACCESS_KEY', 'mock');
  const { default: storage } = await import('../../api/storage.js');
  const bigint = types.getTypeParser(20, 'text');
  sql.mockImplementation(async ([query]: TemplateStringsArray) =>
    query.includes('SELECT * FROM accounts') ? [{
      id: 'buyer',
      tier: 'pro',
      storage_used_bytes: bigint(String(used)),
      storage_limit_bytes: bigint(String(TIER_LIMITS.pro)),
    }] : [],
  );
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const req = Object.assign(Readable.from([Buffer.alloc(100_000)]), {
    method: 'PUT',
    headers: { authorization: 'Bearer mock' },
    query: { key: 'second.saf.enc' },
  });
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };

  await storage(req as unknown as VercelRequest, res as unknown as VercelResponse);

  expect(res.status).toHaveBeenCalledWith(expected);
  expect(fetchMock).toHaveBeenCalledTimes(expected === 200 ? 2 : 1);
  if (expected === 200) {
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      storageUsed: 300_000, storageLimit: TIER_LIMITS.pro,
    }));
    expect(sql).toHaveBeenLastCalledWith(expect.anything(), 300_000, 'buyer');
  }
});
