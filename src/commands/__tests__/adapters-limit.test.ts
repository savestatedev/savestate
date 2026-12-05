import { describe, expect, it } from 'vitest';
import {
  formatAdaptersPageSummary,
  parseAdaptersLimit,
  selectAdapters,
  shouldShowAdaptersPageSummary,
} from '../adapters.js';

describe('savestate adapters --limit', () => {
  it('defaults to undefined', () => {
    expect(parseAdaptersLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseAdaptersLimit('12')).toBe(12);
  });

  it.each(['0', '-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseAdaptersLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseAdaptersLimit('1000')).toBe(1000);
    expect(() => parseAdaptersLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N adapters', () => {
    expect(
      selectAdapters(
        [
          { id: 'clawdbot', name: 'Clawdbot', platform: 'clawdbot', version: '1', detected: true },
          { id: 'chatgpt', name: 'ChatGPT', platform: 'chatgpt', version: '1', detected: false },
          { id: 'gemini', name: 'Gemini', platform: 'gemini', version: '1', detected: false },
        ],
        2,
      ).map((adapter) => adapter.id),
    ).toEqual(['clawdbot', 'chatgpt']);
  });

  it('returns all adapters when --limit is omitted', () => {
    const adapters = [
      { id: 'clawdbot', name: 'Clawdbot', platform: 'clawdbot', version: '1', detected: true },
      { id: 'chatgpt', name: 'ChatGPT', platform: 'chatgpt', version: '1', detected: false },
    ];
    expect(selectAdapters(adapters, undefined)).toEqual(adapters);
  });

  it('summarizes a bounded page for interactive users', () => {
    expect(formatAdaptersPageSummary(6, 2, 2, 2)).toBe(
      '(showing 2 of 6 after filters; offset 2, limit 2; previous offset 0, next offset 4)',
    );
  });

  it('summarizes an offset-only page without inventing a limit', () => {
    expect(formatAdaptersPageSummary(6, 4, 2)).toBe(
      '(showing 4 of 6 after filters; offset 2; previous offset 0)',
    );
  });

  it('points to the next page when the current page starts at zero', () => {
    expect(formatAdaptersPageSummary(6, 2, 0, 2)).toBe(
      '(showing 2 of 6 after filters; offset 0, limit 2; next offset 2)',
    );
  });

  it('includes the requested page number in the interactive summary', () => {
    expect(formatAdaptersPageSummary(6, 2, 2, 2, 2)).toBe(
      '(showing 2 of 6 after filters; page 2, offset 2, limit 2; previous offset 0, next offset 4)',
    );
  });

  it('recommends the nearest populated page after a stale offset', () => {
    expect(formatAdaptersPageSummary(5, 0, 1000, 2)).toBe(
      '(showing 0 of 5 after filters; offset 1000, limit 2; retry offset 4)',
    );
  });

  it('does not invent pagination recovery for an empty collection', () => {
    expect(formatAdaptersPageSummary(0, 0, 1000, 2)).toBe(
      '(showing 0 of 0 after filters)',
    );
  });

  it('shows result context for a platform-only filter', () => {
    expect(shouldShowAdaptersPageSummary({ platform: 'claude-code' })).toBe(true);
    expect(shouldShowAdaptersPageSummary({ page: '2' })).toBe(true);
    expect(shouldShowAdaptersPageSummary({})).toBe(false);
  });
});
