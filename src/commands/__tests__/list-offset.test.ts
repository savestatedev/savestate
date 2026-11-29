import { describe, expect, it } from 'vitest';
import type { SnapshotIndexEntry } from '../../index-file.js';
import {
  formatListEmptyState,
  formatListPageSummary,
  formatListLabelCell,
  formatListTags,
  formatListDate,
  hasListFilters,
  applyListFilters,
  parseListOffset,
  parseListUntil,
  selectListOffsetEntries,
  shouldShowListPageSummary,
  sortListEntries,
  validateListDateRange,
} from '../list.js';

describe('savestate list --offset', () => {
  it('recognizes filters even when the initialized store is empty', () => {
    expect(hasListFilters({ tag: 'weekly' })).toBe(true);
    expect(hasListFilters({ limit: '10' })).toBe(false);
  });

  it('pads labels before styling an empty placeholder', () => {
    expect(formatListLabelCell(null, 5)).toBe('—    ');
    expect(formatListLabelCell('work', 5)).toBe('work ');
  });

  it('normalizes tags for the human-readable table', () => {
    expect(formatListTags([' weekly ', 'weekly', '  '])).toBe('weekly');
    expect(formatListTags(undefined)).toBe('—');
  });

  it('defaults to undefined', () => {
    expect(parseListOffset(undefined)).toBeUndefined();
  });

  it('accepts zero, positive integers, and surrounding whitespace', () => {
    expect(parseListOffset('0')).toBe(0);
    expect(parseListOffset(' 12 ')).toBe(12);
  });

  it('accepts surrounding whitespace from scripted callers', () => {
    expect(parseListOffset(' 12 ')).toBe(12);
  });

  it.each(['-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseListOffset(value)).toThrow(
      `Invalid --offset value "${value}". Expected a non-negative integer up to 1000.`,
    );
  });

  it('rejects values above the bounded skip count', () => {
    expect(parseListOffset('1000')).toBe(1000);
    expect(() => parseListOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('skips the first N snapshots', () => {
    expect(
      selectListOffsetEntries(
        [{ id: 's1' }, { id: 's2' }, { id: 's3' }],
        1,
      ).map((entry) => entry.id),
    ).toEqual(['s2', 's3']);
  });

  it('returns all snapshots when offset is omitted', () => {
    const entries = [{ id: 's1' }, { id: 's2' }];
    expect(selectListOffsetEntries(entries, undefined)).toEqual(entries);
  });

  it('reports the filtered total and offset for a human-readable page', () => {
    expect(formatListPageSummary(12, 2, 10, 2)).toBe(
      '(showing 2 of 12 after filters; page 6 of 6; 0 remaining; offset 10; limit 2; previous offset 8)',
    );
  });

  it('keeps an empty filtered list from advertising pagination', () => {
    expect(formatListPageSummary(0, 0, 10, 50)).toBe('(no snapshots found after filters)');
  });

  it('points to the next page when more snapshots remain', () => {
    expect(formatListPageSummary(12, 2, 0, 2)).toBe(
      '(showing 2 of 12 after filters; page 1 of 6; 10 remaining; offset 0; limit 2; next offset 2)',
    );
  });

  it('does not show pagination metadata for an unpaged single page', () => {
    expect(shouldShowListPageSummary(false, 2, 50)).toBe(false);
    expect(shouldShowListPageSummary(false, 51, 50)).toBe(true);
    expect(shouldShowListPageSummary(true, 2, 50)).toBe(true);
  });

  it('shows pagination metadata when the caller explicitly sets a page size', () => {
    expect(shouldShowListPageSummary(false, 2, 50, true)).toBe(true);
  });

  it('shows pagination metadata for the page-size alias too', () => {
    expect(shouldShowListPageSummary(false, 2, 20, true)).toBe(true);
  });

  it('does not advertise a next offset above the CLI ceiling', () => {
    expect(formatListPageSummary(1_051, 50, 1_000, 50)).toBe(
      '(showing 50 of 1051 after filters; page 21 of 21; 1 remaining; offset 1000; limit 50; last page-aligned offset 1000 (max offset 1000); previous offset 950)',
    );
  });

  it('keeps stale-page recovery hints within the CLI offset ceiling', () => {
    expect(formatListPageSummary(2_001, 0, 2_001, 50)).toContain(
      'try --page 21 --limit 50 or --offset 1000 to open the nearest available page',
    );
    expect(formatListEmptyState(2_001, 2_001, 50)).toContain(
      'Try --page 21 --limit 50 or --offset 1000 to open the nearest available page.',
    );
  });

  it('keeps stale-page recovery hints aligned to the page size', () => {
    expect(formatListPageSummary(2_001, 0, 2_001, 128)).toContain(
      'try --page 8 --limit 128 or --offset 896 to open the nearest available page',
    );
    expect(formatListEmptyState(2_001, 2_001, 128)).toContain(
      'Try --page 8 --limit 128 or --offset 896 to open the nearest available page.',
    );
  });

  it('suggests the nearest page when an offset skips past all matches', () => {
    expect(formatListEmptyState(12, 12, 5)).toBe(
      'No snapshots shown: offset 12 skips past 12 matching snapshots. Try --page 3 --limit 5 or --offset 10 to open the nearest available page.',
    );
    expect(formatListEmptyState(1, 50, 50)).toContain('1 matching snapshot.');
  });

  it('uses snapshot ids to break ties for identical timestamps', () => {
    const timestamp = '2026-10-08T12:00:00.000Z';
    expect(sortListEntries([
      { id: 'zeta', timestamp },
      { id: 'alpha', timestamp },
    ] as SnapshotIndexEntry[]).map((entry) => entry.id)).toEqual(['alpha', 'zeta']);
  });

  it('can sort snapshots oldest first', () => {
    expect(sortListEntries([
      { id: 'newer', timestamp: '2026-01-02T00:00:00.000Z' },
      { id: 'older', timestamp: '2026-01-01T00:00:00.000Z' },
    ] as SnapshotIndexEntry[], true).map((entry) => entry.id)).toEqual(['older', 'newer']);
  });

  it('keeps same-timestamp ties deterministic when sorting oldest first', () => {
    const timestamp = '2026-10-08T12:00:00.000Z';
    expect(sortListEntries([
      { id: 'zeta', timestamp },
      { id: 'alpha', timestamp },
    ] as SnapshotIndexEntry[], true).map((entry) => entry.id)).toEqual(['alpha', 'zeta']);
  });

  it('keeps invalid-timestamp ties deterministic', () => {
    const entries = [
      { id: 'zeta', timestamp: 'not-a-date' },
      { id: 'alpha', timestamp: 'also-not-a-date' },
    ] as SnapshotIndexEntry[];

    expect(sortListEntries(entries).map((entry) => entry.id)).toEqual(['alpha', 'zeta']);
    expect(sortListEntries(entries, true).map((entry) => entry.id)).toEqual(['alpha', 'zeta']);
  });

  it('rejects an inverted date range before filtering', () => {
    expect(() => validateListDateRange('2026-10-10', '2026-10-09')).toThrow(
      'Invalid list date range: --since (2026-10-10) must be on or before --until (2026-10-09).',
    );
    expect(() => validateListDateRange('2026-10-09', '2026-10-10')).not.toThrow();
  });

  it('keeps human-readable dates distinct across years', () => {
    expect(formatListDate('2025-01-25T09:30:00.000Z')).toContain('2025');
    expect(formatListDate('2026-01-25T09:30:00.000Z')).toContain('2026');
  });

  it('normalizes legacy adapter values for exclusions', () => {
    const snapshots = [
      { id: 'legacy', adapter: ' ChatGPT ', platform: 'openai', timestamp: '2026-10-10T00:00:00.000Z' },
      { id: 'current', adapter: 'claude-web', platform: 'anthropic', timestamp: '2026-10-09T00:00:00.000Z' },
    ] as SnapshotIndexEntry[];

    expect(applyListFilters(snapshots, { exclude: 'chatgpt' }).map((entry) => entry.id)).toEqual(['current']);
  });

  it('treats a date-only --until value as the end of that UTC day', () => {
    const snapshots = [
      {
        id: 'on-day', adapter: 'chatgpt', platform: 'openai', timestamp: '2026-10-10T23:59:59.999Z',
        filename: 'on-day.saf.enc', size: 1,
      },
      {
        id: 'next-day', adapter: 'chatgpt', platform: 'openai', timestamp: '2026-10-11T00:00:00.000Z',
        filename: 'next-day.saf.enc', size: 1,
      },
    ] satisfies SnapshotIndexEntry[];

    expect(applyListFilters(snapshots, { until: '2026-10-10' }).map((s) => s.id)).toEqual([
      'on-day',
    ]);
  });

  it('rejects impossible date-only --until values', () => {
    expect(() => parseListUntil('2026-02-30')).toThrow(
      'Invalid --until value "2026-02-30". Expected an ISO 8601 date.',
    );
  });
});
