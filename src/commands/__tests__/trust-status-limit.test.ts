import { describe, expect, it } from 'vitest';
import { parseTrustStatusLimit, resolveTrustStatusLimit, selectTrustStatusEntries } from '../trust.js';

describe('savestate trust status --limit', () => {
  it('defaults to undefined', () => {
    expect(parseTrustStatusLimit(undefined)).toBeUndefined();
  });

  it('accepts positive decimal integers with surrounding whitespace', () => {
    expect(parseTrustStatusLimit('12')).toBe(12);
    expect(parseTrustStatusLimit(' 12 ')).toBe(12);
  });

  it.each(['0', '-1', '1.5', '1e2', '0x10', ' ', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseTrustStatusLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseTrustStatusLimit('1000')).toBe(1000);
    expect(() => parseTrustStatusLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N state or scope metric rows', () => {
    expect(
      selectTrustStatusEntries(
        [{ id: 'candidate' }, { id: 'stable' }, { id: 'rejected' }],
        2,
      ).map((entry) => entry.id),
    ).toEqual(['candidate', 'stable']);
  });

  it('returns all rows when --limit is omitted', () => {
    const entries = [{ id: 'candidate' }, { id: 'stable' }];
    expect(selectTrustStatusEntries(entries, undefined)).toEqual(entries);
  });

  it('accepts the readable page-size alias', () => {
    expect(resolveTrustStatusLimit(undefined, '12')).toBe(12);
  });

  it('rejects combining page-size aliases', () => {
    expect(() => resolveTrustStatusLimit('12', '12')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
  });

  it('uses page-size in validation errors', () => {
    expect(() => resolveTrustStatusLimit(undefined, '0')).toThrow(
      'Invalid --page-size value "0". Expected a positive integer up to 1000.',
    );
  });
});
