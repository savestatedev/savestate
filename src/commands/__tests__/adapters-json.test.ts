import { describe, expect, it } from 'vitest';
import {
  formatAdaptersJson,
  formatAdaptersSummaryJson,
  isAdaptersJsonMode,
  parseAdaptersPlatform,
  parseAdaptersPage,
  resolveAdaptersLimit,
  resolveAdaptersOffset,
  selectAdaptersPlatform,
  type AdapterListEntry,
} from '../adapters.js';

const adapter: AdapterListEntry = {
  id: 'claude-code',
  name: 'Claude Code',
  platform: 'claude-code',
  version: '1.0.0',
  detected: true,
};

describe('savestate adapters --json', () => {
  it('treats summary output as machine-readable mode', () => {
    expect(isAdaptersJsonMode({ jsonSummary: true })).toBe(true);
    expect(isAdaptersJsonMode({ json: true })).toBe(true);
    expect(isAdaptersJsonMode({})).toBe(false);
  });

  it('prints adapter records as JSON', () => {
    const parsed = JSON.parse(formatAdaptersJson([adapter])) as AdapterListEntry[];
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.id).toBe('claude-code');
    expect(parsed[0]?.name).toBe('Claude Code');
    expect(parsed[0]?.platform).toBe('claude-code');
    expect(parsed[0]?.version).toBe('1.0.0');
    expect(parsed[0]?.detected).toBe(true);
  });

  it('prints an empty array when there are no adapters', () => {
    expect(formatAdaptersJson([])).toBe('[]');
  });

  it('prints recoverable pagination metadata in summary mode', () => {
    const parsed = JSON.parse(formatAdaptersSummaryJson({
      entries: [adapter],
      total: 3,
      offset: 1,
      limit: 1,
    })) as {
      found: boolean;
      entries: AdapterListEntry[];
      pagination: {
        total: number;
        shown: number;
        offset: number;
        page: number;
        totalPages: number;
        hasPrevious: boolean;
        previousOffset: number | null;
        hasMore: boolean;
        nextOffset: number | null;
        emptyReason: string | null;
        guidance: {
          action: string;
          offset: number | null;
          page: number | null;
        };
      };
    };

    expect(parsed.found).toBe(true);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.pagination).toMatchObject({
      total: 3,
      shown: 1,
      offset: 1,
      page: 2,
      totalPages: 3,
      hasPrevious: true,
      previousOffset: 0,
      hasMore: true,
      nextOffset: 2,
      emptyReason: null,
      guidance: { action: 'next', offset: 2, page: 3 },
    });
  });

  it('suggests the nearest populated page when a summary offset is exhausted', () => {
    const parsed = JSON.parse(formatAdaptersSummaryJson({
      entries: [],
      total: 1,
      offset: 2,
      limit: 1,
    })) as {
      pagination: {
        emptyReason: string;
        suggestedOffset: number;
        guidance: { action: string; offset: number; page: number };
      };
    };

    expect(parsed.pagination).toEqual(expect.objectContaining({
      emptyReason: 'page',
      suggestedOffset: 0,
      guidance: { action: 'retry', offset: 0, page: 1 },
    }));
  });

  it('recovers from a distant exhausted offset on the final populated page', () => {
    const parsed = JSON.parse(formatAdaptersSummaryJson({
      entries: [],
      total: 5,
      offset: 1000,
      limit: 2,
    })) as { pagination: { suggestedOffset: number; previousOffset: number } };

    expect(parsed.pagination.suggestedOffset).toBe(4);
    expect(parsed.pagination.previousOffset).toBe(4);
  });

  it('treats stale offsets on an empty collection as terminal', () => {
    const parsed = JSON.parse(formatAdaptersSummaryJson({
      entries: [],
      total: 0,
      offset: 1000,
      limit: 2,
    })) as {
      pagination: {
        emptyReason: string;
        suggestedOffset: number | null;
        hasPrevious: boolean;
        previousOffset: number | null;
        guidance: { action: string; offset: number | null; page: number | null };
      };
    };

    expect(parsed.pagination).toEqual(expect.objectContaining({
      emptyReason: 'collection',
      suggestedOffset: null,
      hasPrevious: false,
      previousOffset: null,
      guidance: { action: 'none', offset: null, page: null },
    }));
  });

  it('matches platform filters without case or whitespace surprises', () => {
    expect(selectAdaptersPlatform([adapter], ' Claude-CODE ')).toEqual([adapter]);
  });

  it('resolves the page-size alias and rejects ambiguous limits', () => {
    expect(resolveAdaptersLimit(undefined, '2')).toBe(2);
    expect(() => resolveAdaptersLimit('2', '3')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('resolves one-based pages and rejects ambiguous or unbounded page input', () => {
    expect(parseAdaptersPage(' 3 ')).toBe(3);
    expect(resolveAdaptersOffset(undefined, '3', 2)).toBe(4);
    expect(() => resolveAdaptersOffset('2', '3', 2)).toThrow(
      'Cannot combine --page with --offset',
    );
    expect(() => resolveAdaptersOffset(undefined, '2', undefined)).toThrow(
      'requires --limit or --page-size',
    );
    expect(() => parseAdaptersPage('0')).toThrow('positive integer page number');
  });

  it('rejects platform filters containing separators', () => {
    expect(() => parseAdaptersPlatform('claude code')).toThrow(
      'one non-empty platform ID with no spaces or commas',
    );
    expect(() => parseAdaptersPlatform('claude,code')).toThrow(
      'one non-empty platform ID with no spaces or commas',
    );
  });
});
