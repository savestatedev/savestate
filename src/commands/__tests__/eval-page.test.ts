import { describe, expect, it } from 'vitest';
import {
  applyEvalQualityFilters,
  applyEvalReportFilters,
  createEvalPagination,
  formatEvalQualityPageSummary,
  formatEvalReportPageSummary,
  parseEvalPage,
} from '../eval.js';

describe('savestate eval --page', () => {
  it('parses a bounded one-based page number', () => {
    expect(parseEvalPage(' 2 ')).toBe(2);
    expect(parseEvalPage(undefined)).toBeUndefined();
  });

  it.each(['0', '-1', '1.5', '1e2', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseEvalPage(value)).toThrow(
      `Invalid --page value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('maps page two to the second page for quality and report', () => {
    const suites = ['one', 'two', 'three'];
    expect(applyEvalQualityFilters(suites, { page: '2', pageSize: '1' })).toEqual(['two']);
    expect(applyEvalReportFilters(suites, { page: '2', limit: '1' })).toEqual(['two']);
  });

  it('keeps every suite when no page size is requested', () => {
    const suites = ['one', 'two', 'three'];
    expect(applyEvalQualityFilters(suites, {})).toEqual(suites);
    expect(applyEvalReportFilters(suites, {})).toEqual(suites);
  });

  it('requires a page size and rejects offset combinations', () => {
    expect(() => applyEvalReportFilters(['one'], { page: '2' })).toThrow(
      'Cannot use --page without --limit or --page-size.',
    );
    expect(() => applyEvalQualityFilters(['one'], { page: '2', pageSize: '1', offset: '1' })).toThrow(
      'Cannot use --page and --offset together; choose one navigation option.',
    );
  });

  it('reports the resolved offset in pagination metadata', () => {
    expect(createEvalPagination(3, 1, { page: '2', pageSize: '1' }).offset).toBe(1);
  });

  it('keeps human-readable navigation in page coordinates', () => {
    const report = createEvalPagination(3, 1, { page: '2', pageSize: '1' });
    expect(formatEvalReportPageSummary(report, '--page-size', true)).toBe(
      'Showing 1 of 3 evaluation suites (page 2, limit 1); next: --page 3 --page-size 1; previous: --page 1 --page-size 1.',
    );

    const quality = createEvalPagination(3, 0, { page: '4', pageSize: '1' });
    expect(formatEvalQualityPageSummary(quality, '--page-size', true)).toBe(
      'No benchmark suites found at page 4; rerun with --page 3 --page-size 1.',
    );
  });
});
