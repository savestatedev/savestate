import { describe, expect, it } from 'vitest';
import {
  parseLogoutLimit,
  parseLogoutPage,
  resolveLogoutLimit,
  resolveLogoutOffset,
  selectLogoutEntries,
} from '../login.js';

describe('savestate logout --limit', () => {
  it('defaults to undefined', () => {
    expect(parseLogoutLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseLogoutLimit('12')).toBe(12);
  });

  it('resolves the page-size alias and rejects ambiguous limits', () => {
    expect(resolveLogoutLimit(undefined, '12')).toBe(12);
    expect(() => resolveLogoutLimit('10', '12')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
    expect(() => parseLogoutLimit('0', '--page-size')).toThrow(
      'Invalid --page-size value "0". Expected a positive integer up to 1000.',
    );
  });

  it.each(['0', '-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseLogoutLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseLogoutLimit('1000')).toBe(1000);
    expect(() => parseLogoutLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N status field rows', () => {
    expect(
      selectLogoutEntries(
        [{ id: 'status' }, { id: 'apiKey' }, { id: 'account' }],
        2,
      ).map((entry) => entry.id),
    ).toEqual(['status', 'apiKey']);
  });

  it('returns all rows when --limit is omitted', () => {
    const entries = [{ id: 'status' }, { id: 'apiKey' }];
    expect(selectLogoutEntries(entries, undefined)).toEqual(entries);
  });

  it('resolves one-based pages and rejects ambiguous navigation', () => {
    expect(parseLogoutPage('1')).toBe(1);
    expect(resolveLogoutOffset('2', undefined, 2)).toBe(2);
    expect(() => resolveLogoutOffset('2', undefined, undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
    expect(() => resolveLogoutOffset('2', '1', 2)).toThrow('Cannot combine --page with --offset.');
    expect(() => resolveLogoutOffset('502', undefined, 2)).toThrow(
      'The resulting offset must be at most 1000',
    );
  });
});
