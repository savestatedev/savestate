import { describe, expect, it } from 'vitest';
import { formatConfigJson, formatConfigPaginationJson, formatConfigSetJson } from '../config.js';
import type { SaveStateConfig } from '../../types.js';

const config: SaveStateConfig = {
  version: '1',
  storage: { type: 'local', options: {} },
  adapters: [{ id: 'claude-code', enabled: true }],
};

describe('savestate config --json', () => {
  it('prints config updates as a safe JSON summary without echoing the value', () => {
    const parsed = JSON.parse(formatConfigSetJson({
      updated: true,
      path: 'storage.options.apiKey',
      version: '1',
    })) as Record<string, unknown>;

    expect(parsed).toEqual({
      updated: true,
      path: 'storage.options.apiKey',
      version: '1',
    });
    expect(JSON.stringify(parsed)).not.toContain('secret');
  });

  it('lists paths when multiple config updates are applied', () => {
    const parsed = JSON.parse(formatConfigSetJson({
      updated: true,
      paths: ['storage.type', 'defaultAdapter'],
      version: '1',
    })) as Record<string, unknown>;

    expect(parsed).toEqual({
      updated: true,
      paths: ['storage.type', 'defaultAdapter'],
      version: '1',
    });
  });

  it('prints config as JSON without the saved API key', () => {
    const parsed = JSON.parse(
      formatConfigJson({
        ...config,
        storage: {
          type: 's3',
          options: {
            bucket: 'savestate-backups',
            accessKeyId: 'access-secret',
            credentials: { secretAccessKey: 'secret-value' },
          },
        },
        apiKey: 'ss_live_SECRET',
        account: { email: 'fixture@savestate.dev', tier: 'pro' },
      } as SaveStateConfig),
    ) as SaveStateConfig & { apiKey?: string; account?: unknown };
    expect(parsed.version).toBe('1');
    expect(parsed.storage).toEqual({
      type: 's3',
      options: {
        bucket: 'savestate-backups',
        accessKeyId: '[redacted]',
        credentials: { secretAccessKey: '[redacted]' },
      },
    });
    expect(parsed.adapters).toEqual([{ id: 'claude-code', enabled: true }]);
    expect(parsed.apiKey).toBeUndefined();
    expect(parsed.account).toBeUndefined();
  });

  it('records schedule and default adapter', () => {
    const parsed = JSON.parse(
      formatConfigJson({
        ...config,
        defaultAdapter: 'claude-code',
        schedule: '6h',
      }),
    ) as SaveStateConfig;
    expect(parsed.defaultAdapter).toBe('claude-code');
    expect(parsed.schedule).toBe('6h');
  });

  it('includes recoverable pagination metadata for a stale page', () => {
    const parsed = JSON.parse(
      formatConfigJson(
        { ...config, adapters: [{ id: 'a', enabled: true }, { id: 'b', enabled: true }] },
        formatConfigPaginationJson(2, 0, 4, 2),
      ),
    ) as { pagination: ReturnType<typeof formatConfigPaginationJson> };

    expect(parsed.pagination).toMatchObject({
      total: 2,
      shown: 0,
      offset: 4,
      limit: 2,
      emptyReason: 'page',
      suggestedOffset: 0,
      hasPrevious: true,
      previousOffset: 0,
      hasMore: false,
      nextOffset: null,
      guidance: { action: 'retry', offset: 0, page: 1 },
    });
  });
});
