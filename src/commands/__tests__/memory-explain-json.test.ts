import { describe, expect, it } from 'vitest';
import {
  formatMemoryExplainJson,
  formatMemoryExplainMissingJson,
  normalizeMemoryExplainQuery,
  normalizeMemoryExplainRank,
  parseMemoryExplainLimit,
  parseMemoryExplainOffset,
  type MemoryExplainJson,
} from '../memory.js';

describe('savestate memory explain --json', () => {
  it('normalizes whitespace for programmatic explain callers', () => {
    expect(normalizeMemoryExplainQuery('  preferred\t  editor  ')).toBe('preferred editor');
    expect(normalizeMemoryExplainQuery('\n')).toBe('');
  });

  it('accepts CLI-normalized numeric pagination values', () => {
    expect(parseMemoryExplainLimit(25)).toBe(25);
    expect(parseMemoryExplainOffset(50)).toBe(50);
  });

  it('normalizes content filters in the JSON envelope', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        {},
        { content: '  preferred\n editor:   vim  ' },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters?.content).toBe('preferred editor: vim');

    const missing = JSON.parse(
      formatMemoryExplainMissingJson(
        'inbox preference',
        {},
        { content: '  preferred\n editor:   vim  ' },
      ),
    ) as MemoryExplainJson;
    expect(missing.filters?.content).toBe('preferred editor: vim');
  });

  it('prints retrieval scores and summaries as JSON without content', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [
        {
          id: 'mem-123',
          createdAt: '2026-10-17T12:00:00.000Z',
          score: 0.82,
          summary: 'Strong match for "inbox preference" in active short-term memory.',
          pinned: true,
          tier: 'L1',
          freshness: 'active',
        },
        {
          id: 'mem-456',
          createdAt: '2026-10-16T08:30:00.000Z',
          score: 0.41,
          summary: 'Partial match for query in working memory.',
          pinned: false,
          tier: 'L2',
          freshness: 'stale',
        },
      ]),
    ) as MemoryExplainJson & {
      content?: unknown;
      previous_content?: unknown;
      results: Array<MemoryExplainJson['results'][number] & { content?: unknown }>;
    };
    expect(parsed).toEqual({
      found: true,
      query: 'inbox preference',
      shown: 2,
      empty: false,
      emptyReason: null,
      suggestedOffset: null,
      guidance: { action: 'none', offset: 0 },
      pagination: {
        offset: 0,
        limit: null,
        total: 2,
        remaining: 0,
        pageSize: 2,
        page: 1,
        totalPages: 1,
        hasPrevious: false,
        previousOffset: null,
        hasMore: false,
        nextOffset: null,
      },
      results: [
        {
          id: 'mem-123',
          rank: 1,
          createdAt: '2026-10-17T12:00:00.000Z',
          score: 0.82,
          summary: 'Strong match for "inbox preference" in active short-term memory.',
          namespace: null,
          pinned: true,
          tier: 'L1',
          freshness: 'active',
        },
        {
          id: 'mem-456',
          rank: 2,
          createdAt: '2026-10-16T08:30:00.000Z',
          score: 0.41,
          summary: 'Partial match for query in working memory.',
          namespace: null,
          pinned: false,
          tier: 'L2',
          freshness: 'stale',
        },
      ],
    });
    expect(parsed.content).toBeUndefined();
    expect(parsed.previous_content).toBeUndefined();
    expect(parsed.results[0]?.content).toBeUndefined();
  });

  it('supports a summary payload without retrieval details', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [{
          id: 'mem-123',
          score: 0.82,
          summary: 'Strong match for the query.',
          pinned: true,
          tier: 'L1',
          freshness: 'active',
        }],
        { offset: 0, limit: 1, total: 1 },
        undefined,
        undefined,
        undefined,
        false,
      ),
    ) as MemoryExplainJson;

    expect(parsed.shown).toBe(1);
    expect(parsed.pagination.total).toBe(1);
    expect(parsed.results).toEqual([]);
  });

  it('preserves the unassigned namespace filter for JSON consumers', () => {
    const parsed = JSON.parse(formatMemoryExplainJson(
      'preference',
      [],
      { total: 0 },
      { unassigned: true },
    )) as MemoryExplainJson;

    expect(parsed.filters).toEqual({ unassigned: true });
  });

  it('records no matches as an empty list', () => {
    const parsed = JSON.parse(formatMemoryExplainJson('unknown query', [])) as MemoryExplainJson;
    expect(parsed).toEqual({
      found: true,
      query: 'unknown query',
      shown: 0,
      empty: true,
      emptyReason: 'collection',
      suggestedOffset: null,
      guidance: { action: 'none', offset: 0 },
      pagination: {
        offset: 0,
        limit: null,
        total: 0,
        remaining: 0,
        pageSize: 5,
        page: 0,
        totalPages: 0,
        hasPrevious: false,
        previousOffset: null,
        hasMore: false,
        nextOffset: null,
      },
      results: [],
    });
  });

  it('includes normalized source counts for the matching collection and page', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [
          { id: 'mem-a', source: 'Claude-Code', score: 0.8, summary: 'A', pinned: false, tier: 'L1', freshness: 'active' },
          { id: 'mem-b', source: 'user', score: 0.7, summary: 'B', pinned: false, tier: 'L2', freshness: 'active' },
        ],
        { offset: 0, limit: 1, total: 3 },
        undefined,
        undefined,
        { bySource: { 'Claude-Code': 2, user: 1 }, shownBySource: { 'Claude-Code': 1 } },
      ),
    ) as MemoryExplainJson;

    expect(parsed.bySource).toEqual({ 'Claude-Code': 2, user: 1 });
    expect(parsed.shownBySource).toEqual({ 'Claude-Code': 1 });
  });

  it('includes normalized namespace counts and unassigned totals', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [
          { id: 'mem-a', namespace: ' Work:Mail:Assistant ', score: 0.8, summary: 'A', pinned: false, tier: 'L1', freshness: 'active' },
          { id: 'mem-b', namespace: 'work:mail:assistant', score: 0.7, summary: 'B', pinned: false, tier: 'L2', freshness: 'active' },
        ],
        { offset: 0, limit: 2, total: 3 },
        undefined,
        undefined,
        {
          bySource: {},
          shownBySource: {},
          byNamespace: { 'Work:Mail:Assistant': 2 },
          shownByNamespace: { 'Work:Mail:Assistant': 1 },
          unassignedNamespaceCount: 1,
          shownUnassignedNamespaceCount: 1,
        },
      ),
    ) as MemoryExplainJson;

    expect(parsed.byNamespace).toEqual({ 'Work:Mail:Assistant': 2 });
    expect(parsed.shownByNamespace).toEqual({ 'Work:Mail:Assistant': 1 });
    expect(parsed.unassignedNamespaceCount).toBe(1);
    expect(parsed.shownUnassignedNamespaceCount).toBe(1);
  });

  it('does not advertise a previous page for an empty collection with an offset', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'unknown query',
        [],
        { offset: 10, limit: 5, total: 0 },
      ),
    ) as MemoryExplainJson;

    expect(parsed.pagination).toMatchObject({
      offset: 10,
      total: 0,
      hasPrevious: false,
      previousOffset: null,
      hasMore: false,
      nextOffset: null,
    });
  });

  it('reports continuation metadata for a paged result', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [{ id: 'mem-3', score: 0.4, summary: 'Another match.', pinned: false, tier: 'L3', freshness: 'needs_confirmation' }],
        { offset: 2, limit: 1, total: 4 },
      ),
    ) as MemoryExplainJson;

    expect(parsed.pagination).toEqual({
      offset: 2,
      limit: 1,
      total: 4,
      remaining: 1,
      pageSize: 1,
      page: 3,
      totalPages: 4,
      hasPrevious: true,
      previousOffset: 1,
      hasMore: true,
      nextOffset: 3,
    });
  });

  it('keeps an empty offset page distinct from no matching memories', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        { offset: 4, limit: 2, total: 4 },
      ),
    ) as MemoryExplainJson & { found?: unknown };

    expect(parsed).toEqual({
      found: true,
      query: 'inbox preference',
      shown: 0,
      empty: true,
      emptyReason: 'page',
      suggestedOffset: 2,
      guidance: { action: 'retry', offset: 2 },
      pagination: {
        offset: 4,
        limit: 2,
        total: 4,
        remaining: 0,
        pageSize: 2,
        page: 3,
        totalPages: 2,
        hasPrevious: true,
        previousOffset: 2,
        hasMore: false,
        nextOffset: null,
      },
      results: [],
    });
    expect(parsed.found).toBe(true);
  });

  it('points exhausted bounded pages to the nearest populated page', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        { offset: 100, limit: 20, total: 45 },
      ),
    ) as MemoryExplainJson;

    expect(parsed.suggestedOffset).toBe(40);
    expect(parsed.pagination.previousOffset).toBe(40);
  });

  it('uses the CLI default page size for exhausted pages without a limit', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        { offset: 5, total: 6 },
      ),
    ) as MemoryExplainJson;

    expect(parsed.suggestedOffset).toBe(5);
    expect(parsed.pagination.pageSize).toBe(5);
    expect(parsed.pagination.previousOffset).toBe(5);
    expect(parsed.pagination.hasMore).toBe(false);
    expect(parsed.pagination.nextOffset).toBeNull();
  });

  it('includes an active freshness filter for JSON consumers', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        { total: 0 },
        { freshness: 'needs_confirmation' },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters).toEqual({ freshness: 'needs_confirmation' });
  });

  it('includes the freshness profile and verification timestamp when provided', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        summary: 'Strong match for "inbox preference" in active short-term memory.',
        pinned: true,
        tier: 'L1',
        freshness: 'stale',
        freshnessClass: 'fast',
        lastVerifiedAt: '2026-10-17T12:00:00.000Z',
        verificationSource: 'operator-review',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]).toMatchObject({
      freshness: 'stale',
      freshnessClass: 'fast',
      lastVerifiedAt: '2026-10-17T12:00:00.000Z',
      verificationSource: 'operator-review',
    });
  });

  it('normalizes padding in verification sources', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
        verificationSource: ' profile\t sync ',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.verificationSource).toBe('profile sync');
  });

  it('includes normalized tags when a result carries tag metadata', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-tagged',
        score: 0.82,
        summary: 'Tagged match for the query.',
        pinned: false,
        tier: 'L2',
        freshness: 'active',
        tags: ['Work', 'urgent'],
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.tags).toEqual(['Work', 'urgent']);
  });

  it('omits tags when metadata normalizes to an empty list', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-empty-tags',
        score: 0.82,
        summary: 'Match with blank tag metadata.',
        pinned: false,
        tier: 'L2',
        freshness: 'active',
        tags: [' ', ''],
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]).not.toHaveProperty('tags');
  });

  it('includes the effective importance used by ranking when provided', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        importance: 0.9,
        summary: 'High-importance match.',
        pinned: false,
        tier: 'L2',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.importance).toBe(0.9);
  });

  it('includes the effective criticality used by ranking when provided', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        criticality: 0.9,
        summary: 'High-criticality match.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.criticality).toBe(0.9);
  });

  it('includes score components for agent-readable retrieval explanations', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        scoreBreakdown: {
          semanticSimilarity: 0.8,
          recencyDecay: 0.7,
          importance: 0.9,
          taskCriticality: 0.6,
          confidenceBoost: 1,
        },
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.scoreBreakdown).toEqual({
      semanticSimilarity: 0.8,
      recencyDecay: 0.7,
      importance: 0.9,
      taskCriticality: 0.6,
      confidenceBoost: 1,
    });
  });

  it('includes a normalized source id for retrieval tracing', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        source: ' Chat\t GPT ',
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.source).toBe('Chat GPT');
  });

  it('includes a trimmed namespace for retrieval tracing', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        namespace: '  work:mail:assistant  ',
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.namespace).toBe('work:mail:assistant');
  });

  it('includes every active scope filter for JSON consumers', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        {},
        {
          tier: 'L1',
          namespace: 'org:app:agent',
          source: 'chatgpt',
          content: 'editor',
          tags: ['work', 'urgent'],
          freshness: 'active',
          pinned: true,
        },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters).toEqual({
      tier: 'L1',
      namespace: 'org:app:agent',
      source: 'chatgpt',
      content: 'editor',
      tags: ['work', 'urgent'],
      freshness: 'active',
      pinned: true,
    });
  });

  it('includes the resolved snapshot when provided', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        { total: 0 },
        undefined,
        'ss-2026-10-18',
      ),
    ) as MemoryExplainJson;

    expect(parsed.snapshot).toBe('ss-2026-10-18');
  });

  it('normalizes padded source ids in explain filters', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        {},
        { source: '  Claude-Code  ' },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters?.source).toBe('Claude-Code');
  });

  it('normalizes padded namespaces in explain filters', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        {},
        { namespace: '  work:mail:assistant  ' },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters?.namespace).toBe('work:mail:assistant');
  });

  it('canonicalizes explain tag filters for JSON consumers', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [],
        {},
        { tags: [' Work ', 'work', '', 'Urgent'] },
      ),
    ) as MemoryExplainJson;

    expect(parsed.filters?.tags).toEqual(['Work', 'Urgent']);
  });

  it('preserves an explicit retrieval rank for paginated JSON consumers', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        rank: 6,
        score: 0.82,
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.rank).toBe(6);
  });

  it('derives a retrieval rank when the formatter receives a paged result without one', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson(
        'inbox preference',
        [{
          id: 'mem-123',
          score: 0.82,
          summary: 'Strong match for the query.',
          pinned: false,
          tier: 'L1',
          freshness: 'active',
        }],
        { offset: 5, limit: 1, total: 6 },
      ),
    ) as MemoryExplainJson;

    expect(parsed.results[0]?.rank).toBe(6);
  });

  it('falls back when a caller supplies an invalid retrieval rank', () => {
    expect(normalizeMemoryExplainRank(0, 4)).toBe(4);
    expect(normalizeMemoryExplainRank(-2, 4)).toBe(4);
    expect(normalizeMemoryExplainRank(Number.NaN, 4)).toBe(4);
    expect(normalizeMemoryExplainRank(3.5, 4)).toBe(4);
    expect(normalizeMemoryExplainRank(3, 4)).toBe(3);
  });

  it('exposes rank as a required field on every serialized result', () => {
    const parsed = JSON.parse(
      formatMemoryExplainJson('inbox preference', [{
        id: 'mem-123',
        score: 0.82,
        summary: 'Strong match for the query.',
        pinned: false,
        tier: 'L1',
        freshness: 'active',
      }]),
    ) as MemoryExplainJson;

    expect(parsed.results[0]).toHaveProperty('rank', 1);
  });
});
