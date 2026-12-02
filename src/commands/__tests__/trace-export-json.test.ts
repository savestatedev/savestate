import { describe, expect, it } from 'vitest';
import type { TraceRunIndexEntry } from '../../trace/index.js';
import { formatTraceExportJson, type TraceExportJson } from '../trace.js';

const run: TraceRunIndexEntry & { secret?: string; payload?: unknown } = {
  run_id: 'run-123',
  adapter: 'claude-code',
  file: '/Users/me/.savestate/traces/runs/run-123.jsonl',
  event_count: 2,
  started_at: '2026-09-04T12:00:00.000Z',
  updated_at: '2026-09-04T12:01:00.000Z',
  tags: ['mcp'],
  secret: 'ss_live_SECRET',
  payload: { token: 'ss_live_SECRET' },
};

describe('savestate trace export --json', () => {
  it('bounds the suggested recovery offset to the CLI maximum', () => {
    const parsed = JSON.parse(formatTraceExportJson({
      runs: [],
      offset: 1000,
      limit: 1,
      total: 2001,
    })) as TraceExportJson;

    expect(parsed.pagination).toMatchObject({
      maxOffset: 1000,
      offset: 1000,
      limit: 1,
      total: 2001,
      shown: 0,
      emptyReason: 'page',
      suggestedOffset: 1000,
    });
  });

  it('does not advertise another page when the current page is empty', () => {
    const parsed = JSON.parse(formatTraceExportJson({
      runs: [],
      offset: 9,
      limit: 3,
      total: 8,
    })) as TraceExportJson;

    expect(parsed.pagination).toMatchObject({
      emptyReason: 'page',
      hasMore: false,
      nextOffset: null,
      suggestedOffset: 6,
    });
  });

  it('prints an export summary as JSON without extra fields', () => {
    const input = {
      format: 'jsonl',
      run: 'all',
      runs: [run],
      file: '/Users/me/.savestate/traces/index.json',
      payload: { token: 'ss_live_SECRET' },
    };
    const parsed = JSON.parse(formatTraceExportJson(input)) as TraceExportJson & {
      secret?: unknown;
      apiKey?: string;
      file?: unknown;
      payload?: unknown;
    };
    expect(parsed).toEqual({
      found: true,
      format: 'jsonl',
      run: 'all',
      runCount: 1,
      eventCount: 2,
      pagination: {
        maxOffset: 1000,
        offset: 0,
        limit: null,
        page: null,
        totalPages: 1,
        nextPage: null,
        previousPage: null,
        total: 1,
        shown: 1,
        emptyReason: null,
        hasMore: false,
        nextOffset: null,
        hasPrevious: false,
        previousOffset: null,
        suggestedOffset: null,
        guidance: { action: 'none', offset: 0 },
      },
      runs: [
        {
          runId: 'run-123',
          adapter: 'claude-code',
          eventCount: 2,
          startedAt: '2026-09-04T12:00:00.000Z',
          updatedAt: '2026-09-04T12:01:00.000Z',
          tags: ['mcp'],
        },
      ],
    });
    expect(parsed.secret).toBeUndefined();
    expect(parsed.apiKey).toBeUndefined();
    expect(parsed.file).toBeUndefined();
    expect(parsed.payload).toBeUndefined();
    expect(parsed.runs[0]).not.toHaveProperty('file');
    expect(parsed.runs[0]).not.toHaveProperty('payload');
    expect(JSON.stringify(parsed)).not.toContain('ss_live_SECRET');
  });

  it('records empty export defaults without extra fields', () => {
    const parsed = JSON.parse(formatTraceExportJson({})) as TraceExportJson;
    expect(parsed.format).toBe('jsonl');
    expect(parsed.found).toBe(true);
    expect(parsed.run).toBe('all');
    expect(parsed.runCount).toBe(0);
    expect(parsed.eventCount).toBe(0);
    expect(parsed.pagination).toEqual({
      maxOffset: 1000,
      offset: 0,
      limit: null,
      page: null,
      totalPages: 0,
      nextPage: null,
      previousPage: null,
      total: 0,
      shown: 0,
      emptyReason: 'collection',
      hasMore: false,
      nextOffset: null,
      hasPrevious: false,
      previousOffset: null,
      suggestedOffset: null,
      guidance: { action: 'none', offset: 0 },
    });
    expect(parsed.runs).toEqual([]);
    expect(Object.keys(parsed).sort()).toEqual([
      'eventCount',
      'format',
      'found',
      'pagination',
      'run',
      'runCount',
      'runs',
    ]);
  });

  it('reports recovery offsets for a bounded export page', () => {
    const parsed = JSON.parse(formatTraceExportJson({
      format: 'jsonl',
      run: 'all',
      runs: [run],
      offset: 2,
      limit: 1,
      total: 4,
    })) as TraceExportJson;

    expect(parsed.pagination).toEqual({
      maxOffset: 1000,
      offset: 2,
      limit: 1,
      page: 3,
      totalPages: 4,
      nextPage: 4,
      previousPage: 2,
      total: 4,
      shown: 1,
      emptyReason: null,
      hasMore: true,
      nextOffset: 3,
      hasPrevious: true,
      previousOffset: 1,
      suggestedOffset: null,
      guidance: { action: 'next', offset: 3 },
    });
  });

  it('suggests the last valid page when a bounded export is empty', () => {
    const parsed = JSON.parse(formatTraceExportJson({
      runs: [],
      offset: 9,
      limit: 3,
      total: 8,
    })) as TraceExportJson;

    expect(parsed.pagination).toMatchObject({
      offset: 9,
      limit: 3,
      total: 8,
      shown: 0,
      emptyReason: 'page',
      hasMore: false,
      nextOffset: null,
      hasPrevious: true,
      previousOffset: 6,
      suggestedOffset: 6,
    });
  });
});
