import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config.js', async () => {
  const actual = await vi.importActual<typeof import('../../config.js')>('../../config.js');
  return {
    ...actual,
    isInitialized: () => true,
    loadConfig: vi.fn(async () => ({})),
  };
});

vi.mock('../../index-file.js', async () => {
  const actual = await vi.importActual<typeof import('../../index-file.js')>('../../index-file.js');
  return {
    ...actual,
    loadIndex: vi.fn(async () => ({
      version: 1,
      snapshots: [{ id: 'snapshot-1', timestamp: '2026-12-02T00:00:00.000Z', tags: ['work'] }],
    })),
  };
});

vi.mock('../../passphrase.js', async () => {
  const actual = await vi.importActual<typeof import('../../passphrase.js')>('../../passphrase.js');
  return {
    ...actual,
    getPassphrase: vi.fn(() => {
      throw new Error('passphrase should not be requested for an empty filter');
    }),
  };
});

import { searchCommand } from '../search.js';

describe('savestate search empty snapshot filters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty summary without requesting the passphrase', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await searchCommand('cocktail', { jsonSummary: true, tag: 'personal' });

    const summary = JSON.parse(String(log.mock.calls.at(-1)?.[0])) as {
      found: boolean;
      pagination: { total: number; shown: number };
    };
    expect(summary).toMatchObject({
      found: false,
      pagination: { total: 0, shown: 0 },
    });
  });
});
