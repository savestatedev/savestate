import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('initializes the checkout database from Neon when DATABASE_URL is whitespace', async () => {
  vi.stubEnv('DATABASE_URL', '  \r\n');
  vi.stubEnv('NEON_DATABASE_URL', 'postgresql://buyer@db.example.invalid/savestate');
  const { getDb } = await import('../../api/lib/db.js');

  // Construct the real Neon client without sending a query.
  expect(getDb()).toBeTypeOf('function');
});

it('reports missing configuration when both checkout database URLs are blank', async () => {
  vi.stubEnv('DATABASE_URL', ' ');
  vi.stubEnv('NEON_DATABASE_URL', '\n');
  const { getDb } = await import('../../api/lib/db.js');

  expect(() => getDb()).toThrow('DATABASE_URL or NEON_DATABASE_URL environment variable is required');
});
