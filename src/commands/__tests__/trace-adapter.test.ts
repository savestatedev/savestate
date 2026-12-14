import { describe, expect, it } from 'vitest';
import {
  applyTraceExportFilters,
  filterTraceRunsByAdapter,
  parseTraceAdapter,
  validateTraceCommandOptions,
} from '../trace.js';

describe('savestate trace list --adapter', () => {
  const runs = [
    { adapter: 'claude-code', runId: 'run-1' },
    { adapter: 'chatgpt', runId: 'run-2' },
    { adapter: 'Claude-Code', runId: 'run-3' },
  ];

  it('normalizes a single adapter id', () => {
    expect(parseTraceAdapter(' Claude-Code ')).toBe('claude-code');
  });

  it.each(['', '   ', 'claude code'])('rejects invalid adapter values', (value) => {
    expect(() => parseTraceAdapter(value)).toThrow(
      `Invalid --adapter value "${value}". Expected a single non-empty adapter id.`,
    );
  });

  it('filters before pagination can be applied', () => {
    expect(filterTraceRunsByAdapter(runs, 'claude-code').map((run) => run.runId)).toEqual([
      'run-1',
      'run-3',
    ]);
    expect(filterTraceRunsByAdapter(runs).map((run) => run.runId)).toEqual([
      'run-1',
      'run-2',
      'run-3',
    ]);
    expect(
      applyTraceExportFilters(filterTraceRunsByAdapter(runs, 'claude-code'), { limit: '1' })
        .map((run) => run.runId),
    ).toEqual(['run-1']);
  });

  it('rejects the list-only filter on other trace actions', () => {
    expect(() => validateTraceCommandOptions('show', { adapter: 'claude-code' })).toThrow(
      'Invalid option --adapter for trace show. Use --adapter with trace list or trace export.',
    );
  });

  it('allows the adapter filter on trace export', () => {
    expect(() => validateTraceCommandOptions('export', { adapter: 'claude-code' })).not.toThrow();
  });
});
