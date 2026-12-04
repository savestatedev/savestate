import { describe, expect, it } from 'vitest';
import {
  formatSearchMissingJson,
  formatSearchResultsJson,
  formatSearchMissingSummaryJson,
  formatSearchResultsSummaryJson,
} from '../search.js';
import type { SearchResult } from '../../types.js';

const match: SearchResult = {
  snapshotId: 'ss-2026-01-26T09-30-00-b7c1m4',
  snapshotTimestamp: '2026-01-26T09:30:00.000Z',
  type: 'memory',
  content: 'cocktail recommendations',
  context: 'Favorite cocktail recommendations from last week',
  score: 0.84,
  path: 'memory/core.json',
};

describe('savestate search --json', () => {
  it('prints ranked results as JSON', () => {
    const parsed = JSON.parse(formatSearchResultsJson([match])) as SearchResult[];
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.snapshotId).toBe(match.snapshotId);
    expect(parsed[0]?.type).toBe('memory');
    expect(parsed[0]?.score).toBe(0.84);
    expect(parsed[0]?.path).toBe('memory/core.json');
  });

  it('prints an empty array when there are no matches', () => {
    expect(formatSearchResultsJson([])).toBe('[]');
  });

  it('canonicalizes missing metadata for compact JSON output', () => {
    const parsed = JSON.parse(
      formatSearchMissingJson('  missing\n\t query  ', '  ss-missing  '),
    ) as { query: string; snapshot: string };

    expect(parsed).toEqual({
      found: false,
      query: 'missing query',
      snapshot: 'ss-missing',
      count: 0,
    });
  });

  it('prints pagination metadata without changing the result fields', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match],
        offset: 10,
        limit: 5,
        total: 12,
      }),
    ) as {
      found: boolean;
      query: string;
      results: SearchResult[];
      pagination: Record<string, unknown>;
    };

    expect(parsed.found).toBe(true);
    expect(parsed.query).toBe('cocktail recommendations');
    expect(parsed.filters).toEqual({
      type: null,
      exclude: null,
      since: null,
      until: null,
      snapshot: null,
      adapter: null,
      tag: null,
      label: null,
    });
    expect(parsed.results).toEqual([match]);
    expect(parsed.pagination).toEqual({
      total: 12,
      remaining: 1,
      offset: 10,
      limit: 5,
      maxOffset: 1000,
      pageSize: 5,
      page: 3,
      totalPages: 3,
      lastPage: 3,
      lastPageOffset: 10,
      shown: 1,
      emptyReason: null,
      suggestedOffset: null,
      hasMore: true,
      isLastPage: false,
      nextOffset: 11,
      nextPage: null,
      hasPrevious: true,
      previousOffset: 5,
      previousPage: 2,
      guidance: { action: 'next', offset: 11, page: null },
    });
  });

  it('includes a page equivalent when guidance is page-addressable', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match, { ...match, path: 'memory/core.json#second' }],
        offset: 10,
        limit: 2,
      }),
    ) as { pagination: { guidance: { action: string; offset: number; page: number | null } } };

    expect(parsed.pagination.guidance).toEqual({
      action: 'next',
      offset: 12,
      page: 7,
    });
  });

  it('does not advertise another page when a known total is exhausted', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match, { ...match, path: 'memory/core.json#second' }],
        offset: 2,
        limit: 2,
        total: 4,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      total: 4,
      maxOffset: 1000,
      pageSize: 2,
      page: 2,
      totalPages: 2,
      remaining: 0,
      shown: 2,
      hasMore: false,
      isLastPage: true,
      nextOffset: null,
    });
  });

  it('exposes page metadata when the total is not known', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        offset: 10,
        limit: 5,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      offset: 10,
      limit: 5,
      maxOffset: 1000,
      pageSize: 5,
      page: 3,
      total: null,
      totalPages: null,
    });
  });

  it('does not advertise a page beyond the bounded maximum offset', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match],
        offset: 1000,
        limit: 1,
        total: 1002,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      total: 1002,
      offset: 1000,
      shown: 1,
      hasMore: false,
      nextOffset: null,
    });
  });

  it('caps total pages at the bounded search offset', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match],
        offset: 0,
        limit: 20,
        total: 5000,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      total: 5000,
      page: 1,
      totalPages: 51,
      lastPage: 51,
      lastPageOffset: 1000,
      maxOffset: 1000,
    });
  });

  it('exposes the last reachable page offset for non-divisible page sizes', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match],
        offset: 0,
        limit: 128,
        total: 5000,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      totalPages: 8,
      lastPage: 8,
      lastPageOffset: 896,
    });
  });

  it('suggests the last reachable page when a known total is far behind the offset', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [],
        offset: 1000,
        limit: 20,
        total: 3,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      emptyReason: 'page',
      suggestedOffset: 0,
      previousOffset: 980,
    });
  });

  it('suggests the first page for an empty known collection', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [],
        offset: 100,
        limit: 20,
        total: 0,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      emptyReason: 'page',
      suggestedOffset: 0,
      guidance: { action: 'retry', offset: 0, page: 1 },
    });
  });

  it('does not advertise a repeating continuation when a page reaches the boundary', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match, { ...match, path: 'memory/core.json#second' }],
        offset: 999,
        limit: 5,
        total: 1002,
        hasMore: true,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      offset: 999,
      shown: 2,
      hasMore: false,
      nextOffset: null,
    });
  });
  it('caps an explicitly supplied hasMore flag at the bounded maximum offset', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match],
        offset: 1000,
        limit: 1,
        total: 1002,
        hasMore: true,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      offset: 1000,
      hasMore: false,
      nextOffset: null,
    });
  });

  it('does not emit a non-progressing next page for an empty unknown-total page', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [],
        offset: 10,
        limit: 5,
        hasMore: true,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      shown: 0,
      hasMore: false,
      nextOffset: null,
    });
  });

  it('does not let an explicit hasMore flag exceed a known total', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail recommendations',
        results: [match, { ...match, path: 'memory/core.json#second' }],
        offset: 2,
        limit: 2,
        total: 4,
        hasMore: true,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      total: 4,
      shown: 2,
      hasMore: false,
      nextOffset: null,
    });
  });
  it('canonicalizes query whitespace for stable script metadata', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: '  cocktail\n\t recommendations  ',
        results: [match],
      }),
    ) as { query: string };

    expect(parsed.query).toBe('cocktail recommendations');
  });

  it('records the filters used to produce a summary page', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        filters: {
          type: ['memory'],
          exclude: ['conversation'],
          since: ' 2026-01-01 ',
          until: ' 2026-01-02 ',
          adapter: 'CHATGPT',
          tag: ' WORK ',
          label: ' Nightly Backup ',
        },
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters).toEqual({
      type: ['memory'],
      exclude: ['conversation'],
      since: '2026-01-01T00:00:00.000Z',
      until: '2026-01-02T23:59:59.999Z',
      snapshot: null,
      adapter: 'chatgpt',
      tag: 'work',
      label: 'nightly backup',
    });
  });

  it('canonicalizes equivalent date filters for stable script metadata', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        filters: {
          since: '2026-01-01T00:00:00.000Z',
          until: '2026-01-02T23:59:59.999Z',
        },
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters.since).toBe('2026-01-01T00:00:00.000Z');
    expect(parsed.filters.until).toBe('2026-01-02T23:59:59.999Z');
  });

  it('canonicalizes type filters for stable script metadata', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        filters: {
          type: ['MEMORY', 'memory'] as never,
          exclude: [' CONVERSATION '] as never,
        },
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters).toMatchObject({
      type: ['memory'],
      exclude: ['conversation'],
    });
  });

  it('orders type filters canonically for stable script metadata', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        filters: {
          type: ['knowledge', 'memory', 'conversation'] as never,
          exclude: ['identity', 'memory', 'conversation'] as never,
        },
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters).toMatchObject({
      type: ['memory', 'conversation', 'knowledge'],
      exclude: ['memory', 'conversation', 'identity'],
    });
  });

  it('normalizes blank filter values to null', () => {
    const parsed = JSON.parse(
      formatSearchMissingSummaryJson('missing', '', 0, 20, {
        since: '  ',
        snapshot: '',
        adapter: '  ',
        tag: '',
        label: '   ',
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters).toEqual({
      type: null,
      exclude: null,
      since: null,
      until: null,
      snapshot: null,
      adapter: null,
      tag: null,
      label: null,
    });
  });

  it('accepts explicit null filter values from summary callers', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'missing',
        results: [],
        filters: {
          type: null,
          exclude: null,
          since: null,
          until: null,
          snapshot: null,
          adapter: null,
          tag: null,
          label: null,
        },
      }),
    ) as { filters: Record<string, unknown> };

    expect(parsed.filters).toEqual({
      type: null,
      exclude: null,
      since: null,
      until: null,
      snapshot: null,
      adapter: null,
      tag: null,
      label: null,
    });
  });

  it('points full pages at the next and previous offsets', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match, match],
        offset: 10,
        limit: 2,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      total: null,
      remaining: null,
      hasMore: true,
      nextOffset: 12,
      nextPage: 7,
      hasPrevious: true,
      previousOffset: 8,
      previousPage: 5,
    });
  });

  it('exposes page-number navigation for scripts using --page', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        offset: 10,
        limit: 5,
        total: 11,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      page: 3,
      nextOffset: null,
      nextPage: null,
      previousOffset: 5,
      previousPage: 2,
    });
  });

  it('omits page navigation when a short continuation is only offset-addressable', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        offset: 10,
        limit: 5,
        total: 12,
        hasMore: true,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      offset: 10,
      nextOffset: 11,
      nextPage: null,
      previousOffset: 5,
      previousPage: 2,
    });
  });

  it('omits previous page navigation for an unaligned offset', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'cocktail',
        results: [match],
        offset: 11,
        limit: 5,
        total: 12,
      }),
    ) as { pagination: Record<string, unknown> };

    expect(parsed.pagination).toMatchObject({
      offset: 11,
      previousOffset: 6,
      previousPage: null,
    });
  });

  it('identifies an empty collection separately from an exhausted page', () => {
    const firstPage = JSON.parse(
      formatSearchResultsSummaryJson({ query: 'missing', results: [] }),
    ) as { found: boolean; pagination: Record<string, unknown> };
    const laterPage = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'missing',
        results: [],
        offset: 10,
        limit: 5,
      }),
    ) as { found: boolean; pagination: Record<string, unknown> };

    expect(firstPage.found).toBe(false);
    expect(laterPage.found).toBe(false);
    expect(firstPage.pagination.emptyReason).toBe('collection');
    expect(laterPage.pagination.emptyReason).toBe('page');
    expect(laterPage.pagination.suggestedOffset).toBe(5);
  });

  it('reports an exact empty total when every search type is excluded', () => {
    const parsed = JSON.parse(
      formatSearchResultsSummaryJson({
        query: 'missing',
        results: [],
        total: 0,
        hasMore: false,
        filters: { type: [], exclude: ['memory', 'conversation', 'identity', 'knowledge'] },
      }),
    ) as { pagination: Record<string, unknown>; filters: Record<string, unknown> };

    expect(parsed.filters.type).toEqual([]);
    expect(parsed.pagination).toMatchObject({
      total: 0,
      remaining: 0,
      hasMore: false,
      nextOffset: null,
      emptyReason: 'collection',
    });
  });

  it('keeps the summary envelope complete for missing snapshots', () => {
    const parsed = JSON.parse(
      formatSearchMissingSummaryJson('missing', '  ss-missing  ', 5, 2, {
        adapter: 'CHATGPT',
        tag: ' WORK ',
        label: ' Nightly Backup ',
        snapshot: ' stale-snapshot ',
      }),
    ) as {
      found: boolean;
      filters: Record<string, unknown>;
      pagination: Record<string, unknown>;
    };

    expect(parsed.found).toBe(false);
    expect(parsed.snapshot).toBe('ss-missing');
    expect(parsed.filters).toEqual({
      type: null,
      exclude: null,
      since: null,
      until: null,
      snapshot: 'ss-missing',
      adapter: 'chatgpt',
      tag: 'work',
      label: 'nightly backup',
    });
    expect(parsed.pagination).toMatchObject({
      total: 0,
      remaining: 0,
      offset: 5,
      limit: 2,
      maxOffset: 1000,
      shown: 0,
      emptyReason: 'page',
      suggestedOffset: 0,
      hasMore: false,
      isLastPage: true,
      nextOffset: null,
      nextPage: null,
      hasPrevious: true,
      previousOffset: 3,
      previousPage: 2,
      guidance: { action: 'retry', offset: 0, page: 1 },
    });
  });

  it('canonicalizes query whitespace for missing summaries', () => {
    const parsed = JSON.parse(
      formatSearchMissingSummaryJson('  missing\n\t query  ', 'ss-missing'),
    ) as { query: string };

    expect(parsed.query).toBe('missing query');
  });

  it('uses null for an unscoped missing snapshot', () => {
    const parsed = JSON.parse(
      formatSearchMissingSummaryJson('missing', '   '),
    ) as { snapshot: string | null; filters: Record<string, unknown> };

    expect(parsed.snapshot).toBeNull();
    expect(parsed.filters.snapshot).toBeNull();
  });
});
