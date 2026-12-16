import { afterEach, expect, it, vi } from 'vitest';

import { consumeKeyClaim } from '../../api/lib/db.js';

const query = vi.fn();
vi.mock('@neondatabase/serverless', () => ({ neon: () => query }));

afterEach(() => {
  vi.unstubAllEnvs();
  query.mockReset();
});

it('delivers the paid key even when the database disconnects after the claim commits', async () => {
  vi.stubEnv('DATABASE_URL', 'local');
  query.mockResolvedValueOnce([{ api_key: 'fixture' }])
    .mockRejectedValue(new Error('Database disconnected after claim'));

  await expect(consumeKeyClaim('claim')).resolves.toBe('fixture');
  expect(query).toHaveBeenCalledTimes(1);
  const sql = query.mock.calls[0][0].join('?');
  expect(sql).toMatch(/api_key\s*=\s*NULL/i);
  expect(sql).toMatch(/status\s*=\s*'claimed'/i);
});
