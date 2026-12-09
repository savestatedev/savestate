import { describe, expect, it } from 'vitest';
import {
  applySnapshotFilters,
  parseSnapshotLimit,
  resolveSnapshotLimit,
  selectSnapshotEntries,
  validateSnapshotOutputOptions,
} from '../snapshot.js';

describe('savestate snapshot --limit', () => {
  it('defaults to undefined', () => {
    expect(parseSnapshotLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseSnapshotLimit('12')).toBe(12);
  });

  it.each(['0', '-1', '1.5', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseSnapshotLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseSnapshotLimit('1000')).toBe(1000);
    expect(() => parseSnapshotLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N status field rows', () => {
    expect(
      selectSnapshotEntries(
        [{ id: 'id' }, { id: 'adapter' }, { id: 'type' }],
        2,
      ).map((entry) => entry.id),
    ).toEqual(['id', 'adapter']);
  });

  it('returns all rows when --limit is omitted', () => {
    const entries = [{ id: 'id' }, { id: 'adapter' }];
    expect(selectSnapshotEntries(entries, undefined)).toEqual(entries);
  });

  it('accepts --page-size as a readable alias', () => {
    expect(resolveSnapshotLimit(undefined, '2')).toBe(2);
  });

  it('applies the page-size alias after the offset', () => {
    expect(applySnapshotFilters(['id', 'adapter', 'type'], { offset: '1', pageSize: '1' })).toEqual([
      'adapter',
    ]);
  });

  it('rejects ambiguous page-size options', () => {
    expect(() => resolveSnapshotLimit('2', '2')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
  });

  it('rejects pagination flags for the single-object JSON summary', () => {
    const message = 'The --limit, --page-size, and --offset options cannot be used with --json.';
    expect(() => validateSnapshotOutputOptions(true, 1)).toThrow(message);
    expect(() => validateSnapshotOutputOptions(true, undefined, 1)).toThrow(message);
    expect(() => validateSnapshotOutputOptions(true, undefined, undefined, '2')).toThrow(message);
    expect(() => validateSnapshotOutputOptions(true)).not.toThrow();
    expect(() => validateSnapshotOutputOptions(false, 1, 1, '2')).not.toThrow();
  });
});
