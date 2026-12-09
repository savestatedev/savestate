import { describe, expect, it } from 'vitest';
import {
  parseLoginLimit,
  parseLoginPage,
  parseLoginOffset,
  parseLogoutOffset,
  resolveLoginLimit,
  resolveLoginOffset,
  resolveLogoutLimit,
  selectLoginEntries,
  selectLogoutEntries,
} from '../login.js';

describe('savestate login --limit', () => {
  it('defaults to undefined', () => {
    expect(parseLoginLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseLoginLimit('12')).toBe(12);
  });

  it('resolves the page-size alias and rejects ambiguous limits', () => {
    expect(resolveLoginLimit(undefined, '12')).toBe(12);
    expect(() => resolveLoginLimit('10', '12')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
    expect(() => parseLoginLimit('0', '--page-size')).toThrow(
      'Invalid --page-size value "0". Expected a positive integer up to 1000.',
    );
  });

  it.each(['0', '-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseLoginLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseLoginLimit('1000')).toBe(1000);
    expect(() => parseLoginLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N status field rows', () => {
    expect(
      selectLoginEntries(
        [{ id: 'account' }, { id: 'tier' }, { id: 'features' }],
        2,
      ).map((entry) => entry.id),
    ).toEqual(['account', 'tier']);
  });

  it('returns all rows when --limit is omitted', () => {
    const entries = [{ id: 'account' }, { id: 'tier' }];
    expect(selectLoginEntries(entries, undefined)).toEqual(entries);
  });

  it('parses bounded offsets', () => {
    expect(parseLoginOffset(undefined)).toBeUndefined();
    expect(parseLoginOffset('0')).toBe(0);
    expect(parseLoginOffset('1000')).toBe(1000);
    expect(() => parseLoginOffset('-1')).toThrow(
      'Invalid --offset value "-1". Expected a non-negative integer up to 1000.',
    );
    expect(() => parseLoginOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('resolves one-based pages and rejects ambiguous navigation', () => {
    expect(parseLoginPage('1')).toBe(1);
    expect(resolveLoginOffset('2', undefined, 2)).toBe(2);
    expect(() => resolveLoginOffset('2', undefined, undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
    expect(() => resolveLoginOffset('2', '1', 2)).toThrow('Cannot combine --page with --offset.');
    expect(() => resolveLoginOffset('502', undefined, 2)).toThrow(
      'The resulting offset must be at most 1000',
    );
  });

  it('applies offset before limit', () => {
    const entries = [{ id: 'account' }, { id: 'tier' }, { id: 'features' }];
    expect(selectLoginEntries(entries, 1, 1).map((entry) => entry.id)).toEqual(['tier']);
  });

  it('paginates logout status rows with the same bounded offset contract', () => {
    const entries = [{ id: 'status' }, { id: 'api-key' }, { id: 'account' }];
    expect(parseLogoutOffset('1')).toBe(1);
    expect(selectLogoutEntries(entries, 2, 1).map((entry) => entry.id)).toEqual([
      'api-key',
      'account',
    ]);
  });
});
