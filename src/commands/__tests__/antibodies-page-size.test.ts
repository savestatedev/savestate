import { describe, expect, it } from 'vitest';
import {
  applyAntibodiesFilters,
  applyAntibodiesStatsFilters,
  resolveAntibodiesLimit,
} from '../antibodies.js';

describe('savestate antibodies --page-size', () => {
  it('resolves the alias and rejects ambiguous limits', () => {
    expect(resolveAntibodiesLimit(undefined, '2')).toBe(2);
    expect(() => resolveAntibodiesLimit('2', '3')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('applies the alias after offsets for list and stats', () => {
    const rules = ['one', 'two', 'three'];
    expect(applyAntibodiesFilters(rules, { offset: '1', pageSize: '1' })).toEqual(['two']);
    expect(applyAntibodiesStatsFilters(rules, { offset: '1', pageSize: '1' })).toEqual(['two']);
  });
});
