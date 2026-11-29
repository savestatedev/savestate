import { describe, expect, it } from 'vitest';
import {
  formatStatsMissingJson,
  type StatsMissingJson,
} from '../stats.js';

describe('savestate stats --json when missing', () => {
  it('keeps the missing-state response compatible with initialized stats JSON', () => {
    const parsed = JSON.parse(formatStatsMissingJson()) as StatsMissingJson;
    expect(parsed).toMatchObject({
      found: false,
      total: 0,
      totalBytes: 0,
      avgBytes: 0,
      maxBytes: 0,
      first: null,
      latest: null,
      spanDays: null,
      cadenceHours: null,
      byAdapter: {},
      byPlatform: {},
      tagCount: 0,
      topTags: [],
      storage: null,
      pagination: {
        total: 0,
        shown: 0,
        remaining: 0,
        offset: 0,
        limit: null,
        page: 0,
        pageSize: null,
        totalPages: 0,
        emptyReason: 'collection',
        suggestedOffset: null,
        hasPrevious: false,
        previousOffset: null,
        hasMore: false,
        nextOffset: null,
      },
    });
    expect(JSON.stringify(parsed)).not.toContain('ss_live_SECRET');
  });
});
