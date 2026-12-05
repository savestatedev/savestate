import { describe, expect, it } from 'vitest';
import {
  formatContextValidatePaginationMessages,
  parseContextValidateLimit,
  parseContextValidatePage,
  parseContextValidateOffset,
  resolveContextValidateOffset,
  selectContextValidateIssues,
} from '../context.js';

describe('savestate context validate --limit', () => {
  it('defaults to undefined', () => {
    expect(parseContextValidateLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseContextValidateLimit('12')).toBe(12);
  });

  it('accepts surrounding whitespace', () => {
    expect(parseContextValidateLimit(' 12 ')).toBe(12);
  });

  it.each(['0', '-1', '1.5', '1e2', '+2', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseContextValidateLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseContextValidateLimit('1000')).toBe(1000);
    expect(() => parseContextValidateLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N validation issues', () => {
    expect(
      selectContextValidateIssues(
        [{ id: 'missing-run-id' }, { id: 'budget-exceeded' }, { id: 'no-facts' }],
        2,
      ).map((issue) => issue.id),
    ).toEqual(['missing-run-id', 'budget-exceeded']);
  });

  it('returns all issues when --limit is omitted', () => {
    const issues = [{ id: 'missing-run-id' }, { id: 'budget-exceeded' }];
    expect(selectContextValidateIssues(issues, undefined)).toEqual(issues);
  });

  it('pages issues with --offset before applying --limit', () => {
    const issues = [{ id: 'first' }, { id: 'second' }, { id: 'third' }];
    expect(selectContextValidateIssues(issues, 1, 1).map((issue) => issue.id)).toEqual(['second']);
  });

  it('parses and bounds --offset', () => {
    expect(parseContextValidateOffset(undefined)).toBeUndefined();
    expect(parseContextValidateOffset(' 2 ')).toBe(2);
    expect(() => parseContextValidateOffset('-1')).toThrow(
      'Invalid --offset value "-1". Expected a non-negative integer up to 1000.',
    );
    expect(() => parseContextValidateOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('resolves a one-based page using the selected page size', () => {
    expect(resolveContextValidateOffset(undefined, '3', 5)).toBe(10);
    expect(resolveContextValidateOffset('10', undefined, 5)).toBe(10);
  });

  it('rejects ambiguous or unbounded page navigation', () => {
    expect(parseContextValidatePage(undefined)).toBeUndefined();
    expect(() => parseContextValidatePage('0')).toThrow(
      'Invalid --page value "0". Expected a positive integer page number.',
    );
    expect(() => resolveContextValidateOffset('1', '2', 5)).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
    expect(() => resolveContextValidateOffset(undefined, '2', undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
    expect(() => resolveContextValidateOffset(undefined, '1002', 1)).toThrow(
      'The requested page exceeds the maximum supported offset of 1000.',
    );
  });

  it('formats available next and previous pages for human output', () => {
    expect(
      formatContextValidatePaginationMessages({
        offset: 5,
        limit: 5,
        totalErrors: 12,
        totalWarnings: 0,
        hasMore: true,
        nextOffset: 10,
        previousOffset: 0,
        suggestedOffset: null,
      }),
    ).toEqual([
      'More validation issues available; rerun with --page 3 --page-size 5.',
      'Earlier validation issues available; rerun with --page 1 --page-size 5.',
    ]);
  });

  it('formats a recovery hint for an exhausted offset', () => {
    expect(
      formatContextValidatePaginationMessages({
        offset: 8,
        limit: 2,
        totalErrors: 5,
        totalWarnings: 0,
        hasMore: false,
        nextOffset: null,
        previousOffset: 6,
        suggestedOffset: 4,
      }),
    ).toContain('No validation issues found at this offset; rerun with --page 3 --page-size 2.');
  });

  it('keeps offset hints when validation is not page-sized', () => {
    expect(
      formatContextValidatePaginationMessages({
        offset: 2,
        limit: null,
        totalErrors: 5,
        totalWarnings: 0,
        hasMore: false,
        nextOffset: null,
        previousOffset: null,
        suggestedOffset: 0,
      }),
    ).toEqual(['No validation issues found at this offset; rerun with --offset 0.']);
  });
});
