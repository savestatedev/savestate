import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeProject } from '../../config.js';
import { TraceStore } from '../../trace/index.js';
import { formatTraceListSummaryJson, formatTracePaginationHint, formatTraceShowSummaryJson, traceCommand, traceExportCommand, traceListCommand, traceShowCommand, validateTraceOutputFlags } from '../trace.js';

describe.sequential('trace commands', () => {
  let cwd: string;
  let originalCwd: string;

  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), 'savestate-trace-command-'));
    originalCwd = process.cwd();
    await initializeProject(cwd);
    process.chdir(cwd);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await rm(cwd, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('rejects conflicting JSON output flags before doing trace work', async () => {
    expect(() => validateTraceOutputFlags(true, true)).toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
    await expect(traceCommand('list', [], { json: true, jsonSummary: true })).rejects.toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
    await expect(traceCommand('show', ['run-1'], { json: true, jsonSummary: true })).rejects.toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
    await expect(traceCommand('export', [], { json: true, jsonSummary: true })).rejects.toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
  });

  it('keeps page navigation in human pagination hints', () => {
    expect(formatTracePaginationHint('trace runs', 1, 3, 0, 1, 'page'))
      .toContain('next page 2 (use --page 2 --page-size 1)');
    expect(formatTracePaginationHint('trace runs', 1, 3, 1, 1, 'page'))
      .toContain('previous page 1 (use --page 1 --page-size 1)');
  });

  it('trace list --json returns indexed runs', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    await store.appendEvent('run-1', {
      timestamp: '2026-02-21T10:00:00.000Z',
      run_id: 'run-1',
      adapter: 'clawdbot',
      event_type: 'message',
      payload: { text: 'first' },
    });
    await store.appendEvent('run-2', {
      timestamp: '2026-02-21T10:01:00.000Z',
      run_id: 'run-2',
      adapter: 'clawdbot',
      event_type: 'message',
      payload: { text: 'second' },
    });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceListCommand({ json: true });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('['));
    const runs = JSON.parse(raw as string) as Array<{ runId: string }>;

    expect(runs.map((run) => run.runId)).toEqual(['run-2', 'run-1']);
  });

  it('trace list --json is backward compatible when trace is absent', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceListCommand({ json: true });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('['));
    const runs = JSON.parse(raw as string) as unknown[];

    expect(runs).toEqual([]);
  });

  it('trace list --json-summary exposes page navigation', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    for (const [runId, minute] of [['run-1', '00'], ['run-2', '01'], ['run-3', '02']] as const) {
      await store.appendEvent(runId, {
        timestamp: `2026-02-21T10:${minute}:00.000Z`,
        run_id: runId,
        adapter: 'clawdbot',
        event_type: 'message',
        payload: {},
      });
    }

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceListCommand({ jsonSummary: true, offset: '1', pageSize: '1' });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('{'));
    const parsed = JSON.parse(raw as string) as {
      runs: Array<{ runId: string }>;
      pagination: { total: number; shown: number; hasMore: boolean; nextOffset: number | null; previousOffset: number | null };
    };

    expect(parsed.runs.map((run) => run.runId)).toEqual(['run-2']);
    expect(parsed.pagination).toMatchObject({
      total: 3,
      shown: 1,
      pageSize: 1,
      page: 2,
      totalPages: 3,
      nextPage: 3,
      previousPage: 1,
      hasMore: true,
      nextOffset: 2,
      previousOffset: 0,
    });
  });

  it('trace show --json returns events for a run', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    await store.appendEvent('run-show', {
      timestamp: '2026-02-21T10:00:00.000Z',
      run_id: 'run-show',
      adapter: 'clawdbot',
      event_type: 'tool_call',
      payload: { name: 'search' },
    });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceShowCommand('run-show', { json: true });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('['));
    const events = JSON.parse(raw as string) as Array<{ runId: string; eventType: string }>;

    expect(events).toHaveLength(1);
    expect(events[0].runId).toBe('run-show');
    expect(events[0].eventType).toBe('tool_call');
  });

  it('trace show applies event offset before limit', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    for (const [eventType, minute] of [['message', '00'], ['tool_call', '01'], ['result', '02']] as const) {
      await store.appendEvent('run-page', {
        timestamp: `2026-02-21T10:${minute}:00.000Z`,
        run_id: 'run-page',
        adapter: 'clawdbot',
        event_type: eventType,
        payload: {},
      });
    }

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceShowCommand('run-page', { json: true, offset: '1', limit: '1' });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('['));
    const events = JSON.parse(raw as string) as Array<{ eventType: string }>;

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('tool_call');
  });

  it('trace show --json-summary suggests a valid offset for an empty page', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    for (const [eventType, minute] of [['message', '00'], ['tool_call', '01'], ['result', '02']] as const) {
      await store.appendEvent('run-summary', {
        timestamp: `2026-02-21T10:${minute}:00.000Z`,
        run_id: 'run-summary',
        adapter: 'clawdbot',
        event_type: eventType,
        payload: {},
      });
    }

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceShowCommand('run-summary', { jsonSummary: true, offset: '10', limit: '2' });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('{'));
    const parsed = JSON.parse(raw as string) as {
      events: unknown[];
      pagination: { emptyReason: string; suggestedOffset: number | null };
    };

    expect(parsed.events).toEqual([]);
    expect(parsed.pagination).toMatchObject({ emptyReason: 'page', suggestedOffset: 2 });
  });

  it('trace summaries guide JSON consumers back from offset-only pages', () => {
    const emptyPage = JSON.parse(formatTraceShowSummaryJson({
      runId: 'run-offset-only',
      events: [],
      offset: 4,
      total: 3,
    })) as { pagination: { guidance: { action: string; offset: number } } };
    expect(emptyPage.pagination.guidance).toEqual({ action: 'retry', offset: 0 });

    const populatedPage = JSON.parse(formatTraceListSummaryJson({
      runs: Array.from({ length: 2 }, () => ({
        run_id: 'run-offset-only',
        adapter: 'clawdbot',
        event_count: 1,
        started_at: '2026-02-21T10:00:00.000Z',
        updated_at: '2026-02-21T10:00:00.000Z',
        file: 'run-offset-only.jsonl',
      })),
      offset: 1,
      total: 3,
    })) as { pagination: { guidance: { action: string; offset: number } } };
    expect(populatedPage.pagination.guidance).toEqual({ action: 'previous', offset: 0 });
  });

  it('caps reported pages at the supported trace offset ceiling', () => {
    const summary = JSON.parse(formatTraceListSummaryJson({
      runs: [{
        run_id: 'run-page-cap',
        adapter: 'clawdbot',
        event_count: 1,
        started_at: '2026-02-21T10:00:00.000Z',
        updated_at: '2026-02-21T10:00:00.000Z',
        file: 'run-page-cap.jsonl',
      }],
      offset: 1000,
      limit: 1,
      total: 2000,
    })) as { pagination: { page: number; totalPages: number; hasMore: boolean; nextPage: number | null } };

    expect(summary.pagination).toMatchObject({
      page: 1001,
      totalPages: 1001,
      hasMore: false,
      nextPage: null,
    });
  });

  it('trace show explains an empty interactive page and suggests recovery', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    await store.appendEvent('run-empty-page', {
      timestamp: '2026-02-21T10:00:00.000Z',
      run_id: 'run-empty-page',
      adapter: 'clawdbot',
      event_type: 'message',
      payload: {},
    });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceShowCommand('run-empty-page', { offset: '2', limit: '1' });

    const output = logSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(output).toContain('No trace events found at this page.');
    expect(output).toContain('try offset 0');
  });

  it('trace show exits when the run is missing', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    await expect(traceShowCommand('does-not-exist', {})).rejects.toThrow('process.exit:1');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('trace export writes jsonl for all runs and a specific run', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    await store.appendEvent('run-1', {
      timestamp: '2026-02-21T10:00:00.000Z',
      run_id: 'run-1',
      adapter: 'clawdbot',
      event_type: 'message',
      payload: { text: 'first' },
    });
    await store.appendEvent('run-2', {
      timestamp: '2026-02-21T10:01:00.000Z',
      run_id: 'run-2',
      adapter: 'clawdbot',
      event_type: 'checkpoint',
      payload: { ok: true },
    });

    const writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation((() => true) as never);

    await traceExportCommand({ format: 'jsonl' });
    const allOutput = writeSpy.mock.calls
      .map((call) => String(call[0]))
      .join('');
    const allLines = allOutput.trim().split('\n');
    expect(allLines).toHaveLength(2);

    writeSpy.mockClear();
    await traceExportCommand({ format: 'jsonl', run: 'run-2' });
    const runOutput = writeSpy.mock.calls
      .map((call) => String(call[0]))
      .join('');
    const runLines = runOutput.trim().split('\n');
    expect(runLines).toHaveLength(1);
    expect(JSON.parse(runLines[0]) as { run_id: string }).toMatchObject({ run_id: 'run-2' });
  });

  it('trace export reports the run pagination conflict before page-size validation', async () => {
    await expect(traceExportCommand({ run: 'run-1', page: '2' })).rejects.toThrow(
      'Cannot use --page with --run. Pagination applies to the full trace run list.',
    );
  });

  it('trace export exits when an explicitly requested run is missing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    await expect(traceExportCommand({ format: 'jsonl', run: 'does-not-exist' }))
      .rejects.toThrow('process.exit:1');
    expect(errorSpy).toHaveBeenCalledWith('✗ Trace run not found: does-not-exist');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('trace export keeps pagination hints off stdout', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    for (const [runId, minute] of [['run-1', '00'], ['run-2', '01']] as const) {
      await store.appendEvent(runId, {
        timestamp: `2026-02-21T10:${minute}:00.000Z`,
        run_id: runId,
        adapter: 'clawdbot',
        event_type: 'message',
        payload: {},
      });
    }

    const writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation((() => true) as never);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await traceExportCommand({ format: 'jsonl', limit: '1' });

    expect(writeSpy.mock.calls.map((call) => String(call[0])).join('')).toMatch(/run-2/);
    expect(errorSpy.mock.calls.map((call) => String(call[0])).join('')).toContain(
      'next offset 1',
    );
  });

  it('trace export --json reports pagination recovery metadata', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    for (const [runId, minute] of [['run-1', '00'], ['run-2', '01'], ['run-3', '02']] as const) {
      await store.appendEvent(runId, {
        timestamp: `2026-02-21T10:${minute}:00.000Z`,
        run_id: runId,
        adapter: 'clawdbot',
        event_type: 'message',
        payload: {},
      });
    }

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceExportCommand({ json: true, offset: '1', limit: '1' });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('{'));
    const parsed = JSON.parse(raw as string) as {
      pagination: {
        offset: number;
        limit: number | null;
        total: number;
        shown: number;
        hasMore: boolean;
        nextOffset: number | null;
        hasPrevious: boolean;
        previousOffset: number | null;
      };
      runs: Array<{ runId: string }>;
    };

    expect(parsed.runs.map((run) => run.runId)).toEqual(['run-2']);
    expect(parsed.pagination).toMatchObject({
      offset: 1,
      limit: 1,
      total: 3,
      shown: 1,
      hasMore: true,
      nextOffset: 2,
      hasPrevious: true,
      previousOffset: 0,
    });
  });

  it('trace export --json reports pagination metadata for a missing run', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await traceExportCommand({
      json: true,
      run: 'run-missing',
    });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('{'));
    const parsed = JSON.parse(raw as string) as {
      found: boolean;
      pagination: {
        offset: number;
        limit: number | null;
        total: number;
        emptyReason: string | null;
        hasPrevious: boolean;
        previousOffset: number | null;
      };
    };

    expect(parsed.found).toBe(false);
    expect(parsed.pagination).toEqual({
      maxOffset: 1000,
      offset: 0,
      limit: null,
      pageSize: null,
      page: null,
      totalPages: 0,
      nextPage: null,
      previousPage: null,
      total: 0,
      shown: 0,
      emptyReason: 'collection',
      guidance: { action: 'none', offset: 0 },
      hasMore: false,
      nextOffset: null,
      hasPrevious: false,
      previousOffset: null,
      suggestedOffset: null,
    });
  });

  it('trace export --json-summary aliases the export JSON summary', async () => {
    const store = new TraceStore({ cwd, redactSecrets: false });
    await store.appendEvent('run-summary-alias', {
      timestamp: '2026-02-21T10:00:00.000Z',
      run_id: 'run-summary-alias',
      adapter: 'clawdbot',
      event_type: 'message',
      payload: {},
    });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await traceExportCommand({ jsonSummary: true });

    const raw = logSpy.mock.calls
      .map((call) => call[0])
      .find((entry) => typeof entry === 'string' && entry.trim().startsWith('{'));
    const parsed = JSON.parse(raw as string) as {
      found: boolean;
      run: string;
      runCount: number;
    };

    expect(parsed).toMatchObject({ found: true, run: 'all', runCount: 1 });
  });

  it('trace export validates --limit before checking initialization', async () => {
    const uninitializedCwd = await mkdtemp(join(tmpdir(), 'savestate-trace-uninitialized-'));
    const previousCwd = process.cwd();
    try {
      process.chdir(uninitializedCwd);
      await expect(traceExportCommand({ limit: 'not-a-number' })).rejects.toThrow(
        'Invalid --limit value "not-a-number"',
      );
    } finally {
      process.chdir(previousCwd);
      await rm(uninitializedCwd, { recursive: true, force: true });
    }
  });
});
