import { describe, expect, it } from 'vitest';
import { parseSloPage, resolveSloOffset } from '../slo.js';

describe('savestate slo --page', () => {
  it.each(['', '0', '-1', '1.5', '1e2', 'nope'])('rejects invalid page %s', (value) => {
    expect(() => parseSloPage(value)).toThrow(
      'Invalid --page value. Expected a positive 1-based page number.',
    );
  });

  it('resolves a page to a bounded offset', () => {
    expect(resolveSloOffset(undefined, '3', 5)).toBe(10);
  });

  it('requires a page size and rejects ambiguous navigation', () => {
    expect(() => resolveSloOffset(undefined, '2', undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
    expect(() => resolveSloOffset('5', '2', 5)).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
  });

  it('rejects pages beyond the bounded offset ceiling', () => {
    expect(() => resolveSloOffset(undefined, '202', 5)).toThrow(
      'The requested page exceeds the maximum supported offset of 1000.',
    );
  });
});
