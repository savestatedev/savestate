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
  { used: 0, expected: 200, buffered: true, empty: false },
  { used: 0, expected: 400, buffered: true, empty: true },
  { used: 0, expected: 400, buffered: false, empty: true },
  { used: 200_000, expected: 200, buffered: false, empty: false },
  { used: TIER_LIMITS.pro - 1, expected: 413, buffered: false, empty: false },
])('returns $expected for Pro upload (buffered=$buffered, empty=$empty, used=$used)', async ({ used, expected, buffered, empty }) => {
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
  const archive = Buffer.alloc(empty ? 0 : 100_000, 0xfe);
  const req = Object.assign(Readable.from(buffered ? [] : [archive]), {
    body: buffered ? archive : undefined,
    method: 'PUT',
    headers: { authorization: 'Bearer mock' },
    query: { key: 'second.saf.enc' },
  });
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };

  await storage(req as unknown as VercelRequest, res as unknown as VercelResponse);

  expect(res.status).toHaveBeenCalledWith(expected);
  if (empty) {
    expect(fetchMock).not.toHaveBeenCalled();
    return;
  }
  expect(fetchMock).toHaveBeenCalledTimes(expected === 200 ? 2 : 1);
  if (expected === 200) {
    expect(archive.equals(fetchMock.mock.calls[1][1].body)).toBe(true);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      storageUsed: used + archive.length, storageLimit: TIER_LIMITS.pro,
    }));
    expect(sql).toHaveBeenLastCalledWith(expect.anything(), used + archive.length, 'buyer');
  }
});
