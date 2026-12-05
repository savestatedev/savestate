import { describe, expect, it } from 'vitest';
import {
  applyEvalQualityFilters,
  createEvalQualityPagination,
  formatEvalJson,
  formatEvalQualityMissingJson,
  formatEvalQualityPageSummary,
  parseEvalQualityOffset,
  selectEvalQualityOffsetEntries,
} from '../eval.js';

describe('savestate eval quality --offset', () => {
  it('defaults to undefined', () => {
    expect(parseEvalQualityOffset(undefined)).toBeUndefined();
  });

  it('accepts zero and positive integers', () => {
    expect(parseEvalQualityOffset('0')).toBe(0);
    expect(parseEvalQualityOffset('12')).toBe(12);
    expect(parseEvalQualityOffset(' 12 ')).toBe(12);
  });

  it.each(['-1', '1.5', '1e2', ' ', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseEvalQualityOffset(value)).toThrow(
      `Invalid --offset value "${value}". Expected a non-negative integer up to 1000.`,
    );
  });

  it('rejects values above the bounded skip count', () => {
    expect(parseEvalQualityOffset('1000')).toBe(1000);
    expect(() => parseEvalQualityOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('skips the first N suites', () => {
    expect(
      selectEvalQualityOffsetEntries(
        [{ name: 'recall' }, { name: 'precision' }, { name: 'stale' }],
        1,
      ).map((suite) => suite.name),
    ).toEqual(['precision', 'stale']);
  });

  it('returns all suites when offset is omitted', () => {
    const suites = [{ name: 'recall' }, { name: 'precision' }];
    expect(selectEvalQualityOffsetEntries(suites, undefined)).toEqual(suites);
  });

  it('skips suites before --limit', () => {
    expect(
      applyEvalQualityFilters(
        [{ name: 'recall' }, { name: 'precision' }, { name: 'stale' }],
        { offset: '1', limit: '1' },
      ).map((suite) => suite.name),
    ).toEqual(['precision']);
  });

  it('preserves pagination metadata in JSON output for quality pages', () => {
    const pagination = {
      offset: 1,
      limit: 1,
      page: 2,
      pageSize: 1,
      totalPages: 3,
      total: 3,
      shown: 1,
      emptyReason: null as const,
      suggestedOffset: null,
      hasMore: true,
      nextOffset: 2,
      nextPage: 3,
      hasPrevious: true,
      previousOffset: 0,
      previousPage: 1,
    };

    expect(JSON.parse(formatEvalJson([], pagination)).pagination).toEqual(pagination);
    expect(JSON.parse(formatEvalQualityMissingJson('recall', pagination)).pagination).toEqual(
      pagination,
    );
  });

  it('reports pagination against the suite-filtered collection', () => {
    expect(createEvalQualityPagination(1, 0, { offset: '1', limit: '1' })).toEqual({
      offset: 1,
      limit: 1,
      page: 2,
      pageSize: 1,
      totalPages: 1,
      total: 1,
      shown: 0,
      emptyReason: 'page',
      suggestedOffset: 0,
      hasMore: false,
      nextOffset: null,
      nextPage: null,
      hasPrevious: true,
      previousOffset: 0,
      previousPage: 1,
    });
  });

  it('keeps requested pagination metadata for empty quality collections', () => {
    const pagination = createEvalQualityPagination(0, 0, { offset: '4', limit: '2' });

    expect(JSON.parse(formatEvalQualityMissingJson('recall', pagination)).pagination).toEqual({
      offset: 4,
      limit: 2,
      page: 3,
      pageSize: 2,
      totalPages: 0,
      total: 0,
      shown: 0,
      emptyReason: 'collection',
      suggestedOffset: null,
      hasMore: false,
      nextOffset: null,
      nextPage: null,
      hasPrevious: true,
      previousOffset: 2,
      previousPage: 2,
    });
  });

  it('makes human page navigation actionable', () => {
    const pagination = createEvalQualityPagination(3, 1, { offset: '1', pageSize: '1' });

    expect(formatEvalQualityPageSummary(pagination, '--page-size')).toBe(
      'Showing 1 of 3 benchmark suites (offset 1, limit 1); next: --offset 2 --page-size 1; previous: --offset 0 --page-size 1.',
    );
  });

  it('explains when a human page is past the available suites', () => {
    const pagination = createEvalQualityPagination(3, 0, { offset: '4', limit: '2' });

    expect(formatEvalQualityPageSummary(pagination)).toBe(
      'No benchmark suites found at offset 4; rerun with --offset 2 --limit 2.',
    );
  });
});
