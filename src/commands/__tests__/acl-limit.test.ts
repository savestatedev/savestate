import { describe, expect, it } from 'vitest';
import {
  applyAclLimit,
  parseAclLimit,
  parseAclPage,
  resolveAclLimit,
  resolveAclOffset,
} from '../acl.js';

describe('savestate acl --limit', () => {
  it('defaults to undefined', () => {
    expect(parseAclLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseAclLimit('12')).toBe(12);
  });

  it('accepts the readable page-size alias', () => {
    expect(resolveAclLimit(undefined, '12')).toBe(12);
  });

  it('names the alias when its value is invalid', () => {
    expect(() => resolveAclLimit(undefined, 'many')).toThrow(
      'Invalid --page-size value "many". Expected a positive integer up to 1000.',
    );
  });

  it('rejects combining limit and page-size', () => {
    expect(() => resolveAclLimit('5', '10')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it.each(['0', '-1', '1.5', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseAclLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseAclLimit('1000')).toBe(1000);
    expect(() => parseAclLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N commitments', () => {
    expect(
      applyAclLimit(
        [{ id: 'cmt-refund' }, { id: 'cmt-escalate' }, { id: 'cmt-write' }],
        2,
      ).map((commitment) => commitment.id),
    ).toEqual(['cmt-refund', 'cmt-escalate']);
  });

  it('returns all commitments when --limit is omitted', () => {
    const commitments = [{ id: 'cmt-refund' }, { id: 'cmt-escalate' }];
    expect(applyAclLimit(commitments, undefined)).toEqual(commitments);
  });

  it('resolves a 1-based page using the selected page size', () => {
    expect(parseAclPage(' 3 ')).toBe(3);
    expect(resolveAclOffset(undefined, '3', 5)).toBe(10);
  });

  it('rejects ambiguous or unbounded page navigation', () => {
    expect(() => resolveAclOffset('5', '2', 5)).toThrow(
      'Cannot combine --page with --offset; choose one pagination mode.',
    );
    expect(() => resolveAclOffset(undefined, '2', undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
  });

  it('rejects pages whose offset exceeds the ACL ceiling', () => {
    expect(() => resolveAclOffset(undefined, '3', 501)).toThrow(
      'Invalid --page value "3". The resulting offset must be at most 1000.',
    );
  });
});
