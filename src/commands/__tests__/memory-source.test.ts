import { describe, expect, it } from 'vitest';
import { parseMemoryFreshness, parseMemorySource, parseMemoryTags } from '../memory-cli.js';
import {
  formatMemoryListContent,
  formatMemoryExplainContent,
  formatMemoryListCreatedAt,
  formatMemoryListUpdatedAt,
  formatMemoryListFreshness,
  formatMemoryListPageFreshnessSummary,
  formatMemoryListPageSourceSummary,
  formatMemoryListFreshnessSummary,
  formatMemoryListImportanceSummary,
  formatMemoryListPageImportanceSummary,
  formatMemoryListPinnedSummary,
  formatMemoryListPagePinnedSummary,
  formatMemoryListLastAccessed,
  formatMemoryListSource,
  formatMemoryListSourceSummary,
  normalizeMemoryListSource,
  formatMemoryListTags,
  filterMemoryListBySource,
  shouldShowMemoryListTags,
} from '../memory.js';

describe('savestate memory list --source', () => {
  it('normalizes a source id or label', () => {
    expect(parseMemorySource('  claude-code  ')).toBe('claude-code');
    expect(parseMemorySource(' Chat\t GPT ')).toBe('Chat GPT');
    expect(parseMemorySource(undefined)).toBeUndefined();
  });

  it.each(['', '   ', 'user,agent'])('rejects invalid source %j', (value) => {
    expect(() => parseMemorySource(value)).toThrow(
      `Invalid --source value "${value}". Expected a single non-empty source id or label.`,
    );
  });

  it('matches source ids case-insensitively', () => {
    const entries = [
      { id: 'claude', content: 'a', source: 'Claude-Code', createdAt: '2026-09-01T00:00:00.000Z' },
      { id: 'chatgpt', content: 'b', source: 'chatgpt', createdAt: '2026-09-01T00:00:00.000Z' },
    ];

    expect(filterMemoryListBySource(entries, ' claude-code ').map(({ id }) => id)).toEqual(['claude']);
    expect(filterMemoryListBySource(entries)).toBe(entries);
  });

  it('normalizes legacy source padding for JSON consumers', () => {
    expect(normalizeMemoryListSource('  claude-code  ')).toBe('claude-code');
    expect(normalizeMemoryListSource(' claude\t code ')).toBe('claude code');
  });
});

describe('savestate memory list --tags', () => {
  it('deduplicates tags case-insensitively while preserving first spelling', () => {
    expect(parseMemoryTags(' Work,urgent,work, URGENT ')).toEqual(['Work', 'urgent']);
  });
});

describe('savestate memory list --freshness', () => {
  it.each(['active', 'stale', 'needs_confirmation'])('accepts %s', (value) => {
    expect(parseMemoryFreshness(value)).toBe(value);
  });

  it('normalizes case and rejects unknown states', () => {
    expect(parseMemoryFreshness(' STALE ')).toBe('stale');
    expect(() => parseMemoryFreshness('expired')).toThrow(
      'Invalid --freshness value "expired". Expected one of active, stale, or needs_confirmation (needs-confirmation, needs confirmation, and needs-attention are also accepted).',
    );
  });
});

describe('memory list table source display', () => {
  it('keeps short sources intact and truncates long sources', () => {
    expect(formatMemoryListSource('claude-code')).toBe('claude-code');
    expect(formatMemoryListSource('  a source with spaces  ')).toBe('a source with s...');
    expect(formatMemoryListSource('openai-assistants-production')).toBe('openai-assistan...');
  });

  it('renders blank legacy sources as an explicit missing value', () => {
    expect(formatMemoryListSource('   ')).toBe('—');
  });
});

describe('memory list table access display', () => {
  it('formats valid access timestamps and handles missing or invalid values', () => {
    expect(formatMemoryListLastAccessed('2026-09-03T08:30:00.000Z')).toBe('2026-09-03');
    expect(formatMemoryListLastAccessed(undefined)).toBe('—');
    expect(formatMemoryListLastAccessed('not-a-date')).toBe('—');
  });
});

describe('memory list table creation display', () => {
  it('formats valid creation timestamps and handles invalid values', () => {
    expect(formatMemoryListCreatedAt('2026-09-03T08:30:00.000Z')).toBe('2026-09-03');
    expect(formatMemoryListCreatedAt('not-a-date')).toBe('—');
  });
});

describe('memory list table updated display', () => {
  it('formats updated timestamps and falls back for older archives', () => {
    expect(formatMemoryListUpdatedAt('2026-09-04T08:30:00.000Z', '2026-09-03T08:30:00.000Z')).toBe('2026-09-04');
    expect(formatMemoryListUpdatedAt(undefined, '2026-09-03T08:30:00.000Z')).toBe('2026-09-03');
    expect(formatMemoryListUpdatedAt('not-a-date', '2026-09-03T08:30:00.000Z')).toBe('—');
  });
});

describe('memory list table freshness display', () => {
  it('formats active and confirmation states compactly', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    expect(formatMemoryListFreshness({
      id: 'fresh', content: 'fresh', source: 'test', createdAt: '2026-10-15T11:00:00.000Z',
      freshnessClass: 'fast', lastVerifiedAt: '2026-10-15T10:00:00.000Z',
    }, now)).toBe('active');
    expect(formatMemoryListFreshness({
      id: 'old', content: 'old', source: 'test', createdAt: '2026-08-01T00:00:00.000Z',
      freshnessClass: 'medium', lastVerifiedAt: '2026-09-01T00:00:00.000Z',
    }, now)).toBe('confirm');
  });

  it('summarizes freshness states for the matching collection', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    expect(formatMemoryListFreshnessSummary([
      { id: 'active', content: 'active', source: 'test', createdAt: '2026-10-15T11:00:00.000Z', freshnessClass: 'fast', lastVerifiedAt: '2026-10-15T10:00:00.000Z' },
      { id: 'stale', content: 'stale', source: 'test', createdAt: '2026-10-10T00:00:00.000Z', freshnessClass: 'medium', lastVerifiedAt: '2026-10-08T11:00:00.000Z' },
      { id: 'confirm', content: 'confirm', source: 'test', createdAt: '2026-08-01T00:00:00.000Z', freshnessClass: 'medium', lastVerifiedAt: '2026-09-01T00:00:00.000Z' },
    ], now)).toBe('1 active, 1 stale, 1 needs confirmation');
  });

  it('labels freshness totals for the visible page', () => {
    const now = new Date('2026-10-15T12:00:00.000Z');
    expect(formatMemoryListPageFreshnessSummary([
      { id: 'active', content: 'active', source: 'test', createdAt: '2026-10-15T11:00:00.000Z', freshnessClass: 'fast', lastVerifiedAt: '2026-10-15T10:00:00.000Z' },
    ], now)).toBe('Page Freshness: 1 active, 0 stale, 0 needs confirmation');
  });

  it('labels source totals for the visible page', () => {
    expect(formatMemoryListPageSourceSummary([
      { id: 'a', content: 'a', source: 'Claude-Code', createdAt: '2026-09-01T00:00:00.000Z' },
      { id: 'b', content: 'b', source: 'user', createdAt: '2026-09-01T00:00:00.000Z' },
    ])).toBe('Page Sources: Claude-Code 1, user 1');
  });
});

describe('memory list table importance display', () => {
  it('summarizes effective importance scores for the matching collection', () => {
    expect(formatMemoryListImportanceSummary([
      { id: 'high', content: 'high', source: 'test', createdAt: '2026-09-01T00:00:00.000Z', metadata: { importance: 0.9 } },
      { id: 'default', content: 'default', source: 'test', createdAt: '2026-09-01T00:00:00.000Z' },
      { id: 'low', content: 'low', source: 'test', createdAt: '2026-09-01T00:00:00.000Z', metadata: { importance: 0.2 } },
    ])).toBe('min 0.20, max 0.90, average 0.53');
    expect(formatMemoryListImportanceSummary([])).toBe('none');
  });

  it('labels importance totals for the visible page', () => {
    expect(formatMemoryListPageImportanceSummary([
      { id: 'high', content: 'high', source: 'test', createdAt: '2026-09-01T00:00:00.000Z', metadata: { importance: 0.9 } },
      { id: 'default', content: 'default', source: 'test', createdAt: '2026-09-01T00:00:00.000Z' },
    ])).toBe('Page Importance: min 0.50, max 0.90, average 0.70');
  });

  it('labels pinned totals for the visible page', () => {
    expect(formatMemoryListPagePinnedSummary([
      { id: 'pinned', content: 'pinned', source: 'test', createdAt: '2026-09-01T00:00:00.000Z', pinned: true },
      { id: 'regular', content: 'regular', source: 'test', createdAt: '2026-09-01T00:00:00.000Z' },
    ])).toBe('Page Pinned: 1 of 2 (50%)');
  });

  it('summarizes pinned totals for the matching collection', () => {
    expect(formatMemoryListPinnedSummary([
      { id: 'pinned', content: 'pinned', source: 'test', createdAt: '2026-09-01T00:00:00.000Z', pinned: true },
      { id: 'regular', content: 'regular', source: 'test', createdAt: '2026-09-01T00:00:00.000Z' },
    ])).toBe('1 of 2 (50%)');
    expect(formatMemoryListPinnedSummary([])).toBe('0 of 0 (0%)');
  });
});

describe('memory list source summary display', () => {
  it('groups source labels case-insensitively while preserving first spelling', () => {
    expect(formatMemoryListSourceSummary([
      { id: 'a', content: 'a', source: 'Claude-Code', createdAt: '2026-09-01T00:00:00.000Z' },
      { id: 'b', content: 'b', source: ' claude-code ', createdAt: '2026-09-01T00:00:00.000Z' },
      { id: 'c', content: 'c', source: 'user', createdAt: '2026-09-01T00:00:00.000Z' },
    ])).toBe('Claude-Code 2, user 1');
  });

  it('reports an empty source summary without a blank line', () => {
    expect(formatMemoryListSourceSummary([])).toBe('none');
  });

  it('keeps large source summaries compact', () => {
    const entries = Array.from({ length: 10 }, (_, index) => ({
      id: `memory-${index}`,
      content: 'content',
      source: `source-${String(index + 1).padStart(2, '0')}`,
      createdAt: '2026-09-01T00:00:00.000Z',
    }));

    expect(formatMemoryListSourceSummary(entries)).toBe(
      'source-01 1, source-02 1, source-03 1, source-04 1, source-05 1, source-06 1, source-07 1, source-08 1, +2 more',
    );
  });
});

describe('memory list table content display', () => {
  it('shows a placeholder for blank imported content', () => {
    expect(formatMemoryListContent('  \r\n\t')).toBe('—');
  });

  it('does not add an ellipsis to short content', () => {
    expect(formatMemoryListContent('Use dark mode')).toBe('Use dark mode');
  });

  it('truncates long content and adds an ellipsis', () => {
    expect(formatMemoryListContent('1234567890', 5)).toBe('12345...');
  });

  it('keeps table previews on one line', () => {
    expect(formatMemoryListContent('line one\nline two')).toBe('line one line two');
  });

  it('flattens CRLF, tabs, and repeated whitespace', () => {
    expect(formatMemoryListContent('\r\n\tline one\r\n\tline   two  ')).toBe('line one line two');
  });

  it('does not split astral Unicode characters when truncating', () => {
    expect(formatMemoryListContent('😀😀😀', 2)).toBe('😀😀...');
  });
});

describe('memory explain content display', () => {
  it('shares the readable preview rules used by memory list', () => {
    expect(formatMemoryExplainContent('A short preference')).toBe('A short preference');
    expect(formatMemoryExplainContent('line one\n\tline two')).toBe('line one line two');
  });

  it('shows a placeholder for blank imported content', () => {
    expect(formatMemoryExplainContent(' \n\t ')).toBe('—');
  });
});

describe('memory list table tag display', () => {
  it('normalizes and truncates tags for compact rows', () => {
    expect(formatMemoryListTags({
      id: 'mem-tags',
      content: 'tagged',
      source: 'user',
      createdAt: '2026-09-01T00:00:00.000Z',
      metadata: { tags: [' work ', 'urgent', 'urgent'] },
    })).toBe('work, urgent');
    expect(formatMemoryListTags({
      id: 'mem-long-tags',
      content: 'tagged',
      source: 'user',
      createdAt: '2026-09-01T00:00:00.000Z',
      metadata: { tags: ['abcdefghijklmnop', 'urgent'] },
    }, 12)).toBe('abcdefghi...');
    expect(formatMemoryListTags({
      id: 'mem-unicode-tags',
      content: 'tagged',
      source: 'user',
      createdAt: '2026-09-01T00:00:00.000Z',
      metadata: { tags: ['😀😀😀', 'x'] },
    }, 8)).toBe('😀😀😀, x');
    expect(formatMemoryListTags({
      id: 'mem-no-tags',
      content: 'untagged',
      source: 'user',
      createdAt: '2026-09-01T00:00:00.000Z',
    })).toBe('—');
  });

  it('shows the tags column only when the collection contains tags', () => {
    const base = {
      id: 'mem',
      content: 'memory',
      source: 'user',
      createdAt: '2026-09-01T00:00:00.000Z',
    };
    expect(shouldShowMemoryListTags([base])).toBe(false);
    expect(shouldShowMemoryListTags([{ ...base, metadata: { tags: ['work'] } }])).toBe(true);
  });
});
