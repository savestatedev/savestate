import { describe, expect, it } from 'vitest';
import { resolveIntegrityPageSize } from '../integrity.js';

describe('savestate integrity --page-size', () => {
  it('accepts the readable alias', () => {
    expect(resolveIntegrityPageSize(undefined, '5')).toBe(5);
  });

  it('rejects ambiguous page-size flags', () => {
    expect(() => resolveIntegrityPageSize('5', '10')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('preserves alias-specific validation errors', () => {
    expect(() => resolveIntegrityPageSize(undefined, 'many')).toThrow(
      'Invalid --page-size value "many". Expected a positive integer up to 1000.',
    );
  });
});
