import { describe, expect, it } from 'vitest';
import {
  formatContextConfigJson,
  formatContextConfigPaginationMessages,
  resolveContextConfigPageSize,
} from '../context.js';

describe('savestate context config pagination guidance', () => {
  it('points to the next page when a bounded page is partial', () => {
    expect(formatContextConfigPaginationMessages(2, 0)).toEqual([
      'More context config rows available; rerun with --offset 2.',
    ]);
  });

  it('points to the previous page and recovery page', () => {
    expect(formatContextConfigPaginationMessages(2, 100)).toEqual([
      'Earlier context config rows available; rerun with --offset 98.',
      'No context config rows found at this offset; rerun with --offset 6.',
    ]);
  });

  it('stays quiet when the full config fits on one page', () => {
    expect(formatContextConfigPaginationMessages()).toEqual([]);
  });

  it('uses only the selected section when guiding filtered output', () => {
    expect(formatContextConfigPaginationMessages(6, 0, true, false)).toEqual([]);
  });

  it('accepts --page-size as an alias for --limit', () => {
    expect(resolveContextConfigPageSize(undefined, '2')).toBe(2);
    expect(JSON.parse(formatContextConfigJson(2)).pagination.pageSize).toBe(2);
  });

  it('rejects conflicting limit names', () => {
    expect(() => resolveContextConfigPageSize('2', '3')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('names the alias in invalid-value errors', () => {
    expect(() => resolveContextConfigPageSize(undefined, 'zero')).toThrow(
      'Invalid --page-size value "zero".',
    );
  });
});
