import { describe, expect, it } from 'vitest';
import {
  applyMcpStatusFilters,
  formatMcpStatusPaginationHints,
  getMcpStatusPage,
  parseMcpExportLimit,
  resolveMcpLimit,
} from '../mcp.js';

describe('savestate mcp --page-size', () => {
  it('resolves the alias through the command limit parser', () => {
    expect(resolveMcpLimit(undefined, '12', parseMcpExportLimit)).toBe(12);
  });

  it('supports the alias in the exported status filter helper', () => {
    expect(
      applyMcpStatusFilters(['first', 'second', 'third'], { pageSize: '2' }),
    ).toEqual(['first', 'second']);
  });

  it('rejects combining --limit and --page-size', () => {
    expect(() => resolveMcpLimit('5', '12', parseMcpExportLimit)).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('reports invalid alias values with the alias name', () => {
    expect(() => resolveMcpLimit(undefined, '0', parseMcpExportLimit)).toThrow(
      'Invalid --page-size value "0". Expected a positive integer up to 1000.',
    );
  });

  it('keeps pagination hints on the alias when it was selected', () => {
    expect(
      formatMcpStatusPaginationHints({
        tools: getMcpStatusPage(4, 2, 0, 2),
        resources: getMcpStatusPage(2, 2, 0, 2),
      }, '--page-size'),
    ).toEqual(['Tools next page: use --offset 2 --page-size 2.']);
  });
});
