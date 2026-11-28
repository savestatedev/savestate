import { describe, expect, it } from 'vitest';
import { applyTraceExportFilters, applyTraceListFilters } from '../trace.js';

describe('trace --page filtering', () => {
  const runs = [
    { runId: 'run-a' },
    { runId: 'run-b' },
    { runId: 'run-c' },
    { runId: 'run-d' },
  ];

  it('applies the resolved page offset to trace list results', () => {
    expect(applyTraceListFilters(runs, { offset: '2', limit: '2' })).toEqual([
      { runId: 'run-c' },
      { runId: 'run-d' },
    ]);
  });

  it('applies the resolved page offset to trace export results', () => {
    expect(applyTraceExportFilters(runs, { offset: '2', limit: '1' })).toEqual([
      { runId: 'run-c' },
    ]);
  });
});
