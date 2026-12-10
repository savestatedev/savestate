import { describe, expect, it } from 'vitest';
import type { MemoryEntry } from '../../types.js';
import { sortMemoryListEntries } from '../memory.js';

const entry = (id: string, createdAt: string): MemoryEntry => ({
  id,
  content: id,
  source: 'test',
  createdAt,
});

describe('savestate memory list ordering', () => {
  const entries = [
    entry('newer', '2026-01-03T00:00:00.000Z'),
    entry('older', '2026-01-01T00:00:00.000Z'),
    entry('middle', '2026-01-02T00:00:00.000Z'),
  ];

  it('shows newest memories first by default', () => {
    expect(sortMemoryListEntries(entries).map(({ id }) => id)).toEqual([
      'newer',
      'middle',
      'older',
    ]);
  });

  it('supports oldest-first ordering without mutating input', () => {
    expect(sortMemoryListEntries(entries, true).map(({ id }) => id)).toEqual([
      'older',
      'middle',
      'newer',
    ]);
    expect(entries.map(({ id }) => id)).toEqual(['newer', 'older', 'middle']);
  });

  it('keeps malformed timestamps after valid dates in either direction', () => {
    const imported = [
      entry('invalid-b', 'not-a-date'),
      entry('newer', '2026-01-03T00:00:00.000Z'),
      entry('invalid-a', 'also-not-a-date'),
      entry('older', '2026-01-01T00:00:00.000Z'),
    ];

    expect(sortMemoryListEntries(imported).map(({ id }) => id)).toEqual([
      'newer', 'older', 'invalid-a', 'invalid-b',
    ]);
    expect(sortMemoryListEntries(imported, true).map(({ id }) => id)).toEqual([
      'older', 'newer', 'invalid-a', 'invalid-b',
    ]);
  });

  it('can prioritize importance while keeping equal scores date-ordered', () => {
    const ranked = [
      { ...entry('low-new', '2026-01-03T00:00:00.000Z'), metadata: { importance: 0.2 } },
      { ...entry('high-old', '2026-01-01T00:00:00.000Z'), metadata: { importance: 0.9 } },
      { ...entry('high-new', '2026-01-02T00:00:00.000Z'), metadata: { importance: 0.9 } },
    ];

    expect(sortMemoryListEntries(ranked, false, true).map(({ id }) => id)).toEqual([
      'high-new', 'high-old', 'low-new',
    ]);
  });

  it('can prioritize recently updated memories with creation-date ties', () => {
    const updated = [
      { ...entry('created-new', '2026-01-03T00:00:00.000Z'), updatedAt: '2026-01-03T00:00:00.000Z' },
      { ...entry('edited-late', '2026-01-01T00:00:00.000Z'), updatedAt: '2026-01-04T00:00:00.000Z' },
      { ...entry('edited-tie-newer', '2026-01-02T00:00:00.000Z'), updatedAt: '2026-01-04T00:00:00.000Z' },
    ];

    expect(sortMemoryListEntries(updated, false, false, false, undefined, true).map(({ id }) => id)).toEqual([
      'edited-tie-newer', 'edited-late', 'created-new',
    ]);
  });

  it('falls back to creation dates when updated timestamps are malformed', () => {
    const imported = [
      { ...entry('invalid-updated', '2026-01-02T00:00:00.000Z'), updatedAt: 'not-a-date' },
      { ...entry('newer', '2026-01-03T00:00:00.000Z'), updatedAt: '2026-01-03T00:00:00.000Z' },
      { ...entry('older', '2026-01-01T00:00:00.000Z'), updatedAt: '2026-01-01T00:00:00.000Z' },
    ];

    expect(sortMemoryListEntries(imported, false, false, false, undefined, true).map(({ id }) => id)).toEqual([
      'newer', 'invalid-updated', 'older',
    ]);
  });

  it('prioritizes memories needing freshness review', () => {
    const now = new Date('2026-12-07T00:00:00.000Z');
    const review = { ...entry('review', '2026-01-01T00:00:00.000Z'), freshnessClass: 'fast' as const };
    const stale = { ...entry('stale', '2026-11-20T00:00:00.000Z'), freshnessClass: 'medium' as const };
    const active = { ...entry('active', '2026-12-06T00:00:00.000Z'), freshnessClass: 'static' as const };

    expect(sortMemoryListEntries([active, stale, review], false, false, true, now).map(({ id }) => id)).toEqual([
      'review', 'stale', 'active',
    ]);
  });
});
