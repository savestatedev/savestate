import { describe, expect, it } from 'vitest';
import {
  parseTraceListLimit,
  parseTracePage,
  resolveTraceOffset,
  resolveTracePageSize,
  selectTraceRuns,
  traceCommand,
} from '../trace.js';

describe('savestate trace list --limit', () => {
  it('defaults to undefined', () => {
    expect(parseTraceListLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseTraceListLimit('12')).toBe(12);
  });

  it('accepts surrounding whitespace', () => {
    expect(parseTraceListLimit(' 12 ')).toBe(12);
  });

  it.each(['0', '-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseTraceListLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseTraceListLimit('1000')).toBe(1000);
    expect(() => parseTraceListLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N trace runs', () => {
    expect(
      selectTraceRuns(
        [{ runId: 'run-a' }, { runId: 'run-b' }, { runId: 'run-c' }],
        2,
      ).map((run) => run.runId),
    ).toEqual(['run-a', 'run-b']);
  });

  it('returns all runs when --limit is omitted', () => {
    const runs = [{ runId: 'run-a' }, { runId: 'run-b' }];
    expect(selectTraceRuns(runs, undefined)).toEqual(runs);
  });

  it('accepts the readable page-size alias', () => {
    expect(resolveTracePageSize(undefined, '12', parseTraceListLimit)).toBe(12);
  });

  it('names the alias when its value is invalid', () => {
    expect(() => resolveTracePageSize(undefined, 'many', parseTraceListLimit)).toThrow(
      'Invalid --page-size value "many". Expected a positive integer up to 1000.',
    );
  });

  it('rejects ambiguous limit options', () => {
    expect(() => resolveTracePageSize('10', '12', parseTraceListLimit)).toThrow(
      'Cannot use --limit and --page-size together; choose one page-size option.',
    );
  });

  it('accepts page-size through the trace command options contract', async () => {
    await expect(
      traceCommand('list', [], { pageSize: '12', jsonSummary: true }),
    ).resolves.toBeUndefined();
  });

  it('converts a one-based page to an offset', () => {
    expect(parseTracePage('2')).toBe(2);
    expect(resolveTraceOffset('2', undefined, 12)).toBe(12);
  });

  it('rejects page without a page size or with an explicit offset', () => {
    expect(() => resolveTraceOffset('2', undefined, undefined)).toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
    expect(() => resolveTraceOffset('2', '12', 10)).toThrow(
      'Cannot combine --page with --offset.',
    );
  });

  it('keeps page offsets within the supported ceiling', () => {
    expect(() => resolveTraceOffset('102', undefined, 10)).toThrow(
      'Page 102 exceeds the supported offset ceiling of 1000 for --limit 10.',
    );
  });

  it('keeps the page-size alias in page overflow errors', () => {
    expect(() => resolveTraceOffset('102', undefined, 10, '--page-size')).toThrow(
      'Page 102 exceeds the supported offset ceiling of 1000 for --page-size 10.',
    );
  });
});
