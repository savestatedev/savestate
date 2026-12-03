import { describe, expect, it } from 'vitest';
import { parseInspectLimit, resolveInspectLimit, resolveInspectSnapshot } from '../inspect.js';

describe('savestate inspect --limit', () => {
  it('defaults to undefined', () => {
    expect(parseInspectLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseInspectLimit('12')).toBe(12);
  });

  it('resolves the page-size alias and rejects ambiguous limits', () => {
    expect(resolveInspectLimit(undefined, '12')).toBe(12);
    expect(() => resolveInspectLimit('10', '12')).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it.each(['0', '-1', '1.5', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseInspectLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseInspectLimit('1000')).toBe(1000);
    expect(() => parseInspectLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('picks the newest of the N most recent snapshots', () => {
    expect(
      resolveInspectSnapshot(
        [
          { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
          { id: 'mid', timestamp: '2026-05-01T00:00:00Z' },
          { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
        ],
        { snapshot: 'latest', limit: '2' },
      ),
    ).toEqual('new');
  });

  it('applies the page-size alias when selecting a snapshot', () => {
    expect(
      resolveInspectSnapshot(
        [
          { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
          { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
        ],
        { snapshot: 'latest', pageSize: '1' },
      ),
    ).toBe('new');
  });

  it('ANDs --adapter with --limit', () => {
    expect(
      resolveInspectSnapshot(
        [
          { id: 'old-gpt', timestamp: '2026-01-01T00:00:00Z', adapter: 'chatgpt' },
          { id: 'mid-claude', timestamp: '2026-05-01T00:00:00Z', adapter: 'claude-code' },
          { id: 'new-gpt', timestamp: '2026-08-01T00:00:00Z', adapter: 'chatgpt' },
        ],
        { snapshot: 'latest', adapter: 'chatgpt', limit: '2' },
      ),
    ).toEqual('new-gpt');
  });

  it('ANDs --since and --until with --limit', () => {
    expect(
      resolveInspectSnapshot(
        [
          { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
          { id: 'mid', timestamp: '2026-05-01T00:00:00Z' },
          { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
        ],
        { snapshot: 'latest', since: '2026-04-01', until: '2026-06-01', limit: '1' },
      ),
    ).toEqual('mid');
  });

  it('returns undefined when snapshot-id is outside the N most recent matches', () => {
    expect(
      resolveInspectSnapshot(
        [
          { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
          { id: 'mid', timestamp: '2026-05-01T00:00:00Z' },
          { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
        ],
        { snapshot: 'old', limit: '2' },
      ),
    ).toBeUndefined();
  });
});
