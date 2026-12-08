import { describe, expect, it } from 'vitest';
import { parseCloudLimit, resolveCloudLimit } from '../cloud.js';

describe('resolveCloudLimit', () => {
  it('uses --page-size as the cloud limit alias', () => {
    expect(resolveCloudLimit({ pageSize: '25' })).toBe('25');
  });

  it('rejects ambiguous --limit and --page-size input', () => {
    expect(() => resolveCloudLimit({ limit: '10', pageSize: '25' })).toThrow(
      'Cannot use --limit with --page-size; choose one limit option.',
    );
  });

  it('names --page-size when its value is invalid', () => {
    expect(() => parseCloudLimit('0', '--page-size')).toThrow(
      'Invalid --page-size value "0". Expected a positive integer up to 1000.',
    );
  });

  it('accepts surrounding whitespace like the subcommand parsers', () => {
    expect(parseCloudLimit(' 25 ', '--page-size')).toBe(25);
  });
});
