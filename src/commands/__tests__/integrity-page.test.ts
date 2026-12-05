import { describe, expect, it } from 'vitest';
import {
  parseIntegrityPage,
  resolveIntegrityIncidentOffset,
} from '../integrity.js';

describe('savestate integrity incidents --page', () => {
  it('converts a one-based page into an incident offset', () => {
    expect(resolveIntegrityIncidentOffset(undefined, '3', 5)).toBe(10);
  });

  it('rejects page and offset together', () => {
    expect(() => resolveIntegrityIncidentOffset('5', '2', 5)).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
  });

  it('requires an explicit page size', () => {
    expect(() => resolveIntegrityIncidentOffset(undefined, '2', undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
  });

  it('validates positive page numbers', () => {
    expect(parseIntegrityPage(' 2 ')).toBe(2);
    expect(() => parseIntegrityPage('0')).toThrow(
      'Expected a positive integer page number.',
    );
  });
});
