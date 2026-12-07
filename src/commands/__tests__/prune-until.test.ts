import { describe, expect, it } from 'vitest';
import type { SnapshotIndexEntry } from '../../index-file.js';
import { parsePruneUntil, planPrune } from '../prune.js';

function entry(
  partial: Pick<SnapshotIndexEntry, 'id' | 'adapter'> & Partial<SnapshotIndexEntry>,
): SnapshotIndexEntry {
  return {
    timestamp: '2026-01-01T00:00:00Z',
    platform: partial.adapter,
    filename: `${partial.id}.saf.enc`,
    size: 1,
    ...partial,
  };
}

describe('savestate prune --until', () => {
  it('leaves the cutoff unset when omitted', () => {
    expect(parsePruneUntil(undefined)).toBeUndefined();
  });

  it('accepts ISO 8601 dates', () => {
    expect(parsePruneUntil('2026-06-01')).toBe(
      new Date('2026-06-01T23:59:59.999Z').getTime(),
    );
    expect(parsePruneUntil('2026-06-01T00:00:00Z')).toBe(
      new Date('2026-06-01T00:00:00Z').getTime(),
    );
  });

  it.each(['', ' ', 'nope', '2026-13-01', 'not-a-date'])(
    'rejects invalid value %s',
    (value) => {
      expect(() => parsePruneUntil(value)).toThrow(
        `Invalid --until value "${value}". Expected an ISO 8601 date.`,
      );
    },
  );

  it('only drops snapshots taken before the cutoff', () => {
    const plan = planPrune(
      [
        entry({ id: 'old', adapter: 'chatgpt', timestamp: '2026-01-01T00:00:00Z' }),
        entry({ id: 'mid', adapter: 'chatgpt', timestamp: '2026-05-01T00:00:00Z' }),
        entry({ id: 'new', adapter: 'chatgpt', timestamp: '2026-08-01T00:00:00Z' }),
      ],
      { keepLast: 1, untilMs: Date.parse('2026-06-01') },
    );
    expect(plan.drop.map((snapshot) => snapshot.id)).toEqual(['old']);
    expect(plan.keep.map((snapshot) => snapshot.id)).toEqual(['mid', 'new']);
  });

  it('includes the full UTC day for a date-only cutoff', () => {
    const plan = planPrune(
      [
        entry({ id: 'old', adapter: 'chatgpt', timestamp: '2026-01-01T00:00:00Z' }),
        entry({ id: 'on-day', adapter: 'chatgpt', timestamp: '2026-06-01T23:00:00Z' }),
        entry({ id: 'next-day', adapter: 'chatgpt', timestamp: '2026-06-02T00:00:00Z' }),
      ],
      { keepLast: 1, untilMs: parsePruneUntil('2026-06-01') },
    );
    expect(plan.drop.map((snapshot) => snapshot.id)).toEqual(['old']);
    expect(plan.keep.map((snapshot) => snapshot.id)).toEqual(['on-day', 'next-day']);
  });

  it('ANDs --adapter with --until', () => {
    const plan = planPrune(
      [
        entry({ id: 'old-gpt', adapter: 'chatgpt', timestamp: '2026-01-01T00:00:00Z' }),
        entry({ id: 'mid-gpt', adapter: 'chatgpt', timestamp: '2026-05-01T00:00:00Z' }),
        entry({ id: 'new-gpt', adapter: 'chatgpt', timestamp: '2026-08-01T00:00:00Z' }),
        entry({ id: 'mid-claude', adapter: 'claude-code', timestamp: '2026-05-01T00:00:00Z' }),
      ],
      { keepLast: 1, adapter: 'chatgpt', untilMs: Date.parse('2026-06-01') },
    );
    expect(plan.drop.map((snapshot) => snapshot.id)).toEqual(['old-gpt']);
    expect(plan.keep.map((snapshot) => snapshot.id)).toEqual(['mid-gpt', 'new-gpt', 'mid-claude']);
  });

  it('ANDs --until with --older-than', () => {
    const plan = planPrune(
      [
        entry({ id: 'old', adapter: 'chatgpt', timestamp: '2026-01-01T00:00:00Z' }),
        entry({ id: 'mid', adapter: 'chatgpt', timestamp: '2026-05-01T00:00:00Z' }),
        entry({ id: 'new', adapter: 'chatgpt', timestamp: '2026-08-01T00:00:00Z' }),
      ],
      { olderThanMs: Date.parse('2026-04-01'), untilMs: Date.parse('2026-06-01') },
    );
    expect(plan.drop.map((snapshot) => snapshot.id)).toEqual(['old']);
    expect(plan.keep.map((snapshot) => snapshot.id)).toEqual(['mid', 'new']);
  });
});
