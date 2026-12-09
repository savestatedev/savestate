import { describe, expect, it } from 'vitest';
import {
  formatRestoreNotFoundSelector,
  parseRestoreLimit,
  resolveRestoreLimit,
  resolveRestoreSnapshot,
} from '../restore.js';

describe('savestate restore --limit', () => {
  it('defaults to undefined', () => {
    expect(parseRestoreLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseRestoreLimit('12')).toBe(12);
  });

  it('accepts the readable page-size alias', () => {
    expect(resolveRestoreLimit(undefined, '12')).toBe(12);
    expect(resolveRestoreSnapshot(
      [
        { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
        { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
      ],
      { snapshot: 'latest', pageSize: '1' },
    )).toBe('new');
  });

  it('rejects combining --limit and --page-size', () => {
    expect(() => resolveRestoreLimit('2', '1')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
  });

  it.each(['0', '-1', '1.5', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseRestoreLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('names the page-size alias when its value is invalid', () => {
    expect(() => resolveRestoreLimit(undefined, 'nope')).toThrow(
      'Invalid --page-size value "nope". Expected a positive integer up to 1000.',
    );
  });

  it('reports a supplied page-size when no snapshot matches', () => {
    expect(formatRestoreNotFoundSelector({ pageSize: '5' })).toBe('5');
  });

  it('rejects values above the bounded result count', () => {
    expect(parseRestoreLimit('1000')).toBe(1000);
    expect(() => parseRestoreLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('picks the newest of the N most recent snapshots', () => {
    expect(
      resolveRestoreSnapshot(
        [
          { id: 'old', timestamp: '2026-01-01T00:00:00Z' },
          { id: 'mid', timestamp: '2026-05-01T00:00:00Z' },
          { id: 'new', timestamp: '2026-08-01T00:00:00Z' },
        ],
        { snapshot: 'latest', limit: '2' },
      ),
    ).toEqual('new');
  });

  it('ANDs --adapter with --limit', () => {
    expect(
      resolveRestoreSnapshot(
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
      resolveRestoreSnapshot(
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
      resolveRestoreSnapshot(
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
