import { describe, expect, it } from 'vitest';
import {
  parseSloConfigLimit,
  parseSloReportLimit,
  parseSloStatusLimit,
  resolveSloLimit,
} from '../slo.js';

describe('savestate slo --page-size', () => {
  it.each([
    [parseSloStatusLimit, 'status'],
    [parseSloReportLimit, 'report'],
    [parseSloConfigLimit, 'config'],
  ])('resolves the readable alias for %s', (parse) => {
    expect(resolveSloLimit(undefined, '12', parse)).toBe(12);
  });

  it('rejects ambiguous limit options', () => {
    expect(() => resolveSloLimit('10', '12', parseSloReportLimit)).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('names the alias in validation errors', () => {
    expect(() => resolveSloLimit(undefined, 'many', parseSloStatusLimit)).toThrow(
      'Invalid --page-size value "many". Expected a positive integer up to 1000.',
    );
  });
});
