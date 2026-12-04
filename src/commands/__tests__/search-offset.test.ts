import { describe, expect, it } from 'vitest';
import {
  formatSearchPageHint,
  formatSearchPageLabel,
  parseSearchOffset,
  parseSearchPage,
  resolveSearchOffset,
} from '../search.js';

describe('savestate search --offset', () => {
  it('defaults to undefined', () => {
    expect(parseSearchOffset(undefined)).toBeUndefined();
  });

  it('accepts zero and positive integers', () => {
    expect(parseSearchOffset('0')).toBe(0);
    expect(parseSearchOffset('12')).toBe(12);
  });

  it('labels the 1-based page and selected page size', () => {
    expect(formatSearchPageLabel(10, 5)).toBe('Page 3 (page size 5)');
    expect(formatSearchPageLabel(0, 20)).toBe('Page 1 (page size 20)');
  });

  it('keeps the page label stable for an empty filtered state', () => {
    expect(formatSearchPageLabel(20, 10)).toBe('Page 3 (page size 10)');
  });

  it('accepts surrounding whitespace', () => {
    expect(parseSearchOffset(' 12 ')).toBe(12);
    expect(parseSearchOffset(' 1')).toBe(1);
  });

  it.each(['-1', '1.5', 'nope', ''])('rejects invalid value %s', (value) => {
    expect(() => parseSearchOffset(value)).toThrow(
      `Invalid --offset value "${value}". Expected a non-negative integer up to 1000.`,
    );
  });

  it('rejects values above the bounded skip count', () => {
    expect(parseSearchOffset('1000')).toBe(1000);
    expect(() => parseSearchOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('resolves a 1-based page using the selected page size', () => {
    expect(parseSearchPage('3')).toBe(3);
    expect(resolveSearchOffset(undefined, '3', 5)).toBe(10);
  });

  it('rejects page zero and ambiguous pagination', () => {
    expect(() => parseSearchPage('0')).toThrow(
      'Invalid --page value "0". Expected a positive integer page number.',
    );
    expect(() => resolveSearchOffset('5', '2', 5)).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
  });

  it('suggests the next page when the result page is full', () => {
    expect(formatSearchPageHint(5, 10, 5)).toBe(
      'More matches may be available; try --offset 15 --limit 5 (or --page 4 --page-size 5).',
    );
  });

  it('does not suggest a next page when a full page is terminal', () => {
    expect(formatSearchPageHint(5, 10, 5, false)).toBe(
      'Showing 5 matches at offset 10; no later page is available. Try --offset 5 --limit 5 (or --page 2 --page-size 5) for the previous page.',
    );
    expect(formatSearchPageHint(5, 0, 5, false)).toBeUndefined();
  });

  it('suggests broadening a search with no first-page matches', () => {
    expect(formatSearchPageHint(0, 0, 20, false, 0)).toBe(
      'No matches found. Try a broader query, widen the date range, or remove filters.',
    );
  });

  it('follows an explicit hasMore flag for a partial page', () => {
    expect(formatSearchPageHint(3, 10, 5, true)).toBe(
      'More matches may be available; try --offset 13 --limit 5.',
    );
  });

  it('suggests the previous page when an offset has no results', () => {
    expect(formatSearchPageHint(0, 10, 5)).toBe(
      'No matches found at offset 10. Try --offset 5 --limit 5 (or --page 2 --page-size 5).',
    );
  });

  it('jumps to the last reachable page when the total is known', () => {
    expect(formatSearchPageHint(0, 100, 5, false, 6)).toBe(
      'No matches found at offset 100. Try --offset 5 --limit 5 (or --page 2 --page-size 5).',
    );
  });

  it('returns directly to the first page when the known collection is empty', () => {
    expect(formatSearchPageHint(0, 100, 20, false, 0)).toBe(
      'No matches found at offset 100. Try --offset 0 --limit 20 (or --page 1 --page-size 20).',
    );
  });

  it('caps the next-page hint at the maximum offset', () => {
    expect(formatSearchPageHint(20, 995, 20)).toBe(
      'More matches may be available; try --offset 1000 --limit 20 (or --page 51 --page-size 20) (maximum).',
    );
  });

  it('marks an exact maximum next page as capped', () => {
    expect(formatSearchPageHint(20, 980, 20)).toBe(
      'More matches may be available; try --offset 1000 --limit 20 (or --page 51 --page-size 20) (maximum).',
    );
  });

  it('does not suggest an invalid page past the maximum offset', () => {
    expect(formatSearchPageHint(20, 1000, 20)).toBe(
      'Reached maximum searchable offset 1000; no later page is available. Try --offset 980 --limit 20 (or --page 50 --page-size 20) for the previous page.',
    );
  });

  it('does not add a hint for a partial first page', () => {
    expect(formatSearchPageHint(3, 0, 5)).toBeUndefined();
  });

  it('offers a previous page for a partial later page', () => {
    expect(formatSearchPageHint(3, 10, 5)).toBe(
      'Showing 3 matches at offset 10; no later page is available. Try --offset 5 --limit 5 (or --page 2 --page-size 5) for the previous page.',
    );
  });

});
