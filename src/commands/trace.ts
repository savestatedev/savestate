/**
 * savestate trace — Askable Echoes trace ledger commands
 */

import type { Command } from 'commander';
import chalk from 'chalk';
import { isInitialized } from '../config.js';
import {
  TraceStore,
  type TraceEvent,
  type TraceExportFormat,
  type TraceRunIndexEntry,
} from '../trace/index.js';

interface TraceListOptions {
  json?: boolean;
  jsonSummary?: boolean;
  adapter?: string;
  tag?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

interface TraceShowOptions {
  json?: boolean;
  jsonSummary?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

interface TraceExportOptions {
  format?: string;
  run?: string;
  adapter?: string;
  tag?: string;
  json?: boolean;
  jsonSummary?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

/** Reject ambiguous trace output flags instead of silently preferring the summary envelope. */
export function validateTraceOutputFlags(
  json: boolean | undefined,
  jsonSummary: boolean | undefined,
): void {
  if (json === true && jsonSummary === true) {
    throw new Error('Cannot combine --json with --json-summary; choose one output mode.');
  }
}

const TRACE_EXPORT_FORMATS: readonly TraceExportFormat[] = ['jsonl'];
const TRACE_EXPORT_FORMAT_LIST = TRACE_EXPORT_FORMATS.join(', ');

/** Parse trace export --format without exiting the CLI process on bad input. */
export function parseTraceExportFormat(value: string | undefined): TraceExportFormat {
  if (value === undefined) return 'jsonl';

  const normalized = value.trim().toLowerCase();
  if ((TRACE_EXPORT_FORMATS as readonly string[]).includes(normalized)) {
    return normalized as TraceExportFormat;
  }

  throw new Error(
    `Invalid --format value "${value}". Expected one of: ${TRACE_EXPORT_FORMAT_LIST}.`,
  );
}

/** Parse trace export --run without treating blank or comma-separated ids as a run. */
export function parseTraceRun(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const run = value.trim();
  if (run.length === 0 || run.includes(',') || /\s/.test(run)) {
    throw new Error(
      `Invalid --run value "${value}". Expected a single non-empty run id.`,
    );
  }

  return run;
}

/** Parse trace show run_id without looking up blank or comma-separated ids. */
export function parseTraceShowRunId(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid run id. Expected a single non-empty run id.',
    );
  }

  const runId = value.trim();
  if (runId.length === 0 || runId.includes(',') || /\s/.test(runId)) {
    throw new Error(
      `Invalid run id "${value}". Expected a single non-empty run id.`,
    );
  }

  return runId;
}

/** Parse trace list --adapter without silently accepting an empty filter. */
export function parseTraceAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if (adapter.length === 0 || /\s/.test(adapter)) {
    throw new Error(
      `Invalid --adapter value "${value}". Expected a single non-empty adapter id.`,
    );
  }

  return adapter;
}

/** Parse trace list/export --tag without silently accepting an empty filter. */
export function parseTraceTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim().toLowerCase();
  if (tag.length === 0 || /\s/.test(tag)) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty trace tag.`,
    );
  }

  return tag;
}

const MAX_TRACE_LIST_LIMIT = 1000;
const MAX_TRACE_OFFSET = 1000;
const MAX_TRACE_LIST_OFFSET = MAX_TRACE_OFFSET;

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveTracePageSize(
  limit: string | undefined,
  pageSize: string | undefined,
  parseLimit: (value: string | undefined) => number | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Parse trace list --limit without turning user input errors into an empty run list. */
export function parseTraceListLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_LIST_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TRACE_LIST_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_LIST_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N trace runs when --limit is set. */
export function selectTraceRuns<T>(runs: T[], limit?: number): T[] {
  if (limit === undefined) return runs;
  return runs.slice(0, limit);
}

/** Parse trace list --offset without turning user input errors into an empty run list. */
export function parseTraceListOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_LIST_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TRACE_LIST_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_LIST_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse a one-based trace page number before converting it to an offset. */
export function parseTracePage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  const page = Number(normalized);
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  return page;
}

/** Resolve page-oriented trace input while keeping offset validation in one place. */
export function resolveTraceOffset(
  pageValue: string | undefined,
  offsetValue: string | undefined,
  limit: number | undefined,
  pageSizeFlag: '--limit' | '--page-size' = '--limit',
): number | undefined {
  const page = parseTracePage(pageValue);
  if (page === undefined) return parseTraceListOffset(offsetValue);
  if (offsetValue !== undefined) {
    throw new Error('Cannot combine --page with --offset.');
  }
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset) || offset > MAX_TRACE_OFFSET) {
    throw new Error(`Invalid --page value "${pageValue}". Page ${page} exceeds the supported offset ceiling of ${MAX_TRACE_OFFSET} for ${pageSizeFlag} ${limit}.`);
  }
  return offset;
}

/** Skip the first N trace runs when --offset is set. */
export function selectTraceRunOffset<T>(runs: T[], offset?: number): T[] {
  if (offset === undefined) return runs;
  return runs.slice(offset);
}

/** Apply trace list --offset then --limit. */
export function applyTraceListFilters<T>(
  runs: T[],
  options: { offset?: string; limit?: string },
): T[] {
  return selectTraceRuns(
    selectTraceRunOffset(runs, parseTraceListOffset(options.offset)),
    parseTraceListLimit(options.limit),
  );
}

/** Keep only trace runs produced by the requested adapter before pagination. */
export function filterTraceRunsByAdapter<T extends { adapter: string }>(
  runs: T[],
  adapter?: string,
): T[] {
  if (adapter === undefined) return runs;
  return runs.filter((run) => run.adapter.trim().toLowerCase() === adapter);
}

/** Keep only trace runs carrying the requested tag before pagination. */
export function filterTraceRunsByTag<T extends { tags?: string[] }>(
  runs: T[],
  tag?: string,
): T[] {
  if (tag === undefined) return runs;
  return runs.filter((run) => (run.tags ?? []).some((entry) => entry.trim().toLowerCase() === tag));
}

/** Describe a trace page so interactive users can continue or recover pagination. */
export function formatTracePaginationHint(
  noun: string,
  shown: number,
  total: number,
  offset = 0,
  limit?: number,
  navigation: 'offset' | 'page' = 'offset',
): string {
  if (offset === 0 && limit === undefined && shown === total) return '';

  const pageNumber = limit === undefined ? undefined : Math.floor(offset / limit) + 1;
  const page = limit === undefined
    ? `offset ${offset}`
    : navigation === 'page'
      ? `page ${pageNumber}, page-size ${limit}`
      : `offset ${offset}, limit ${limit}`;
  const hints = [`Showing ${shown} of ${total} ${noun} (${page})`];

  const pageHint = (pageOffset: number, label: string, markMaximum = false): string => {
    const nextPage = Math.floor(pageOffset / (limit as number)) + 1;
    return navigation === 'page'
      ? `${label} ${nextPage} (use --page ${nextPage} --page-size ${limit})${markMaximum && pageOffset === MAX_TRACE_OFFSET ? ' (maximum)' : ''}`
      : `${label} ${pageOffset}${markMaximum && pageOffset === MAX_TRACE_OFFSET ? ' (maximum)' : ''}`;
  };

  if (limit !== undefined && shown > 0 && offset + shown < total) {
    const nextOffset = Math.min(offset + shown, MAX_TRACE_OFFSET);
    hints.push(pageHint(nextOffset, navigation === 'page' ? 'next page' : 'next offset', true));
  }
  if (limit !== undefined && offset > 0) {
    const previousOffset = Math.max(0, offset - limit);
    hints.push(pageHint(previousOffset, navigation === 'page' ? 'previous page' : 'previous offset'));
  }
  if (limit !== undefined && shown === 0 && total > 0) {
    const suggestedOffset = Math.min(Math.floor((total - 1) / limit) * limit, MAX_TRACE_OFFSET);
    hints.push(pageHint(suggestedOffset, navigation === 'page' ? 'try page' : 'try offset'));
  }
  if (limit === undefined && offset > 0) {
    hints.push(shown === 0 && total > 0 ? 'try offset 0' : 'previous offset 0');
  }

  return `${hints.join('; ')}.`;
}

const MAX_TRACE_SHOW_LIMIT = 1000;

/** Parse trace show --limit without turning user input errors into an empty event list. */
export function parseTraceShowLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_SHOW_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TRACE_SHOW_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_SHOW_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N trace events when --limit is set. */
export function selectTraceShowEvents<T>(events: T[], limit?: number): T[] {
  if (limit === undefined) return events;
  return events.slice(0, limit);
}

/** Parse trace show --offset without turning user input errors into an empty event list. */
export function parseTraceShowOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_LIST_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TRACE_LIST_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_LIST_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N trace events when --offset is set. */
export function selectTraceShowOffset<T>(events: T[], offset?: number): T[] {
  if (offset === undefined) return events;
  return events.slice(offset);
}

const MAX_TRACE_EXPORT_LIMIT = 1000;
const MAX_TRACE_EXPORT_OFFSET = 1000;

/** Parse trace export --limit without turning user input errors into an empty export. */
export function parseTraceExportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_EXPORT_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TRACE_EXPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_TRACE_EXPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N trace runs when --limit is set on export. */
export function selectTraceExportRuns<T>(runs: T[], limit?: number): T[] {
  if (limit === undefined) return runs;
  return runs.slice(0, limit);
}

/** Parse trace export --offset without turning user input errors into an unbounded skip. */
export function parseTraceExportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_EXPORT_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TRACE_EXPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TRACE_EXPORT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N trace runs when --offset is set on export. */
export function selectTraceExportOffsetRuns<T>(runs: T[], offset?: number): T[] {
  if (offset === undefined) return runs;
  return runs.slice(offset);
}

/** Apply trace export --offset then --limit. */
export function applyTraceExportFilters<T>(
  runs: T[],
  options: { offset?: string; limit?: string },
): T[] {
  return selectTraceExportRuns(
    selectTraceExportOffsetRuns(runs, parseTraceExportOffset(options.offset)),
    parseTraceExportLimit(options.limit),
  );
}

/** Reject export filters whose meaning would be ambiguous for one selected run. */
export function validateTraceExportOptions(
  run: string | undefined,
  offset: string | undefined,
  page?: string,
): void {
  if (run !== undefined && offset !== undefined) {
    throw new Error('Cannot use --offset with --run. Offset paginates the full trace run list.');
  }
  if (run !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --run. Pagination applies to the full trace run list.');
  }
}

const TRACE_SUBCOMMANDS = ['list', 'show', 'export'] as const;
export type TraceSubcommand = (typeof TRACE_SUBCOMMANDS)[number];
const TRACE_SUBCOMMAND_LIST = TRACE_SUBCOMMANDS.join(', ');

/** Parse trace subcommand without treating blank or comma-separated values as an action. */
export function parseTraceSubcommand(value: string | undefined): TraceSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty trace subcommand (${TRACE_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty trace subcommand (${TRACE_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((TRACE_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as TraceSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty trace subcommand (${TRACE_SUBCOMMAND_LIST}).`,
  );
}

/** Reject positional arguments that the selected trace action cannot consume. */
export function validateTraceCommandArgs(
  subcommand: TraceSubcommand,
  args: string[],
): void {
  const expected = subcommand === 'show' ? 'a single run id' : 'no positional arguments';
  const valid = subcommand === 'show' ? args.length === 1 : args.length === 0;
  if (!valid) {
    throw new Error(
      `Invalid arguments for trace ${subcommand}. Expected ${expected}.`,
    );
  }
}

/** Reject options that Commander accepts globally but the selected action ignores. */
export function validateTraceCommandOptions(
  subcommand: TraceSubcommand,
  options: Pick<TraceCommandOptions, 'adapter' | 'tag' | 'format' | 'run'>,
): void {
  if (subcommand === 'show' && options.adapter !== undefined) {
    throw new Error(`Invalid option --adapter for trace ${subcommand}. Use --adapter with trace list or trace export.`);
  }
  if (subcommand === 'show' && options.tag !== undefined) {
    throw new Error(`Invalid option --tag for trace ${subcommand}. Use --tag with trace list or trace export.`);
  }
  if (subcommand !== 'export' && options.format !== undefined) {
    throw new Error(`Invalid option --format for trace ${subcommand}. Use --format with trace export.`);
  }
  if (subcommand !== 'export' && options.run !== undefined) {
    throw new Error(`Invalid option --run for trace ${subcommand}. Use --run with trace export.`);
  }
}

export interface TraceRunJson {
  runId: string;
  adapter: string;
  eventCount: number;
  startedAt: string;
  updatedAt: string;
  tags: string[];
}

export interface TraceEventJson {
  timestamp: string;
  runId: string;
  adapter: string;
  eventType: string;
  tags: string[];
}

export interface TracePaginationJson {
  maxOffset: number;
  offset: number;
  limit: number | null;
  pageSize: number | null;
  page: number | null;
  totalPages: number;
  nextPage: number | null;
  previousPage: number | null;
  total: number;
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  hasMore: boolean;
  nextOffset: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  suggestedOffset: number | null;
  guidance: TracePaginationGuidanceJson;
}

export interface TracePaginationGuidanceJson {
  action: 'next' | 'previous' | 'retry' | 'none';
  offset: number;
}

function getTracePagination(
  total: number,
  shown: number,
  offset: number,
  limit: number | undefined,
): TracePaginationJson {
  const pageLimit = limit ?? null;
  const page = pageLimit === null ? null : Math.floor(offset / pageLimit) + 1;
  // Keep reported pages reachable through the bounded offset accepted by the CLI.
  // Without this cap, consumers can follow totalPages into pages the command rejects.
  const totalPages = pageLimit === null
    ? (total > 0 ? 1 : 0)
    : Math.min(
      Math.ceil(total / pageLimit),
      Math.floor(MAX_TRACE_OFFSET / pageLimit) + 1,
    );
  // Never advertise a follow-up page beyond the bounded offset accepted by the CLI.
  const hasMore = pageLimit !== null
    && shown > 0
    && offset < MAX_TRACE_OFFSET
    && offset + shown < total;
  const previousOffset = pageLimit !== null && offset > 0
    ? Math.max(0, offset - pageLimit)
    : null;
  const suggestedOffset = pageLimit !== null && shown === 0 && total > 0
    ? Math.min(Math.floor((total - 1) / pageLimit) * pageLimit, MAX_TRACE_OFFSET)
    : null;
  const offsetOnlyRecovery = pageLimit === null && offset > 0
    ? { action: shown === 0 && total > 0 ? 'retry' as const : 'previous' as const, offset: 0 }
    : null;
  const guidance: TracePaginationGuidanceJson = suggestedOffset !== null
    ? { action: 'retry', offset: suggestedOffset }
    : offsetOnlyRecovery !== null
      ? offsetOnlyRecovery
    : hasMore && pageLimit !== null
      ? { action: 'next', offset: Math.min(offset + shown, MAX_TRACE_OFFSET) }
      : previousOffset !== null
        ? { action: 'previous', offset: previousOffset }
        : { action: 'none', offset };
  return {
    maxOffset: MAX_TRACE_OFFSET,
    offset,
    limit: pageLimit,
    pageSize: pageLimit,
    page,
    totalPages,
    nextPage: hasMore && page !== null ? page + 1 : null,
    previousPage: previousOffset !== null && page !== null && page > 1 ? page - 1 : null,
    total,
    shown,
    emptyReason: shown > 0 ? null : total === 0 ? 'collection' : 'page',
    hasMore,
    nextOffset: hasMore ? Math.min(offset + shown, MAX_TRACE_OFFSET) : null,
    hasPrevious: previousOffset !== null,
    previousOffset,
    suggestedOffset,
    guidance,
  };
}

function toRunJson(run: TraceRunIndexEntry): TraceRunJson {
  return {
    runId: run.run_id,
    adapter: run.adapter,
    eventCount: run.event_count,
    startedAt: run.started_at,
    updatedAt: run.updated_at,
    tags: run.tags ?? [],
  };
}

function toEventJson(event: TraceEvent): TraceEventJson {
  return {
    timestamp: event.timestamp,
    runId: event.run_id,
    adapter: event.adapter,
    eventType: event.event_type,
    tags: event.tags ?? [],
  };
}

export function formatTraceRunsJson(runs: TraceRunIndexEntry[]): string {
  return JSON.stringify(runs.map(toRunJson), null, 2);
}

export interface TraceListMissingJson {
  found: false;
  total: 0;
  shown: 0;
}

export function formatTraceListMissingJson(
  summary = false,
  offset = 0,
  limit?: number,
): string {
  if (summary) {
    return JSON.stringify(
      {
        found: false,
        runs: [],
        pagination: getTracePagination(0, 0, offset, limit),
      },
      null,
      2,
    );
  }

  return JSON.stringify(
    {
      found: false,
      total: 0,
      shown: 0,
    },
    null,
    2,
  );
}

export function formatTraceEventsJson(events: TraceEvent[]): string {
  return JSON.stringify(events.map(toEventJson), null, 2);
}

export function formatTraceListSummaryJson(input: {
  runs: TraceRunIndexEntry[];
  offset?: number;
  limit?: number;
  total?: number;
}): string {
  const runs = input.runs.map(toRunJson);
  return JSON.stringify({
    found: true,
    runs,
    pagination: getTracePagination(
      input.total ?? runs.length,
      runs.length,
      input.offset ?? 0,
      input.limit,
    ),
  }, null, 2);
}

export function formatTraceShowSummaryJson(input: {
  runId: string;
  events: TraceEvent[];
  offset?: number;
  limit?: number;
  total?: number;
}): string {
  const events = input.events.map(toEventJson);
  return JSON.stringify({
    found: true,
    runId: input.runId,
    events,
    pagination: getTracePagination(
      input.total ?? events.length,
      events.length,
      input.offset ?? 0,
      input.limit,
    ),
  }, null, 2);
}

export interface TraceShowMissingJson {
  found: false;
  runId: string;
  adapter: null;
  eventCount: 0;
}

export function formatTraceShowMissingJson(
  runId: string,
  summary = false,
  offset = 0,
  limit?: number,
): string {
  if (summary) {
    return JSON.stringify(
      {
        found: false,
        runId,
        events: [],
        pagination: getTracePagination(0, 0, offset, limit),
      },
      null,
      2,
    );
  }

  return JSON.stringify(
    {
      found: false,
      runId,
      adapter: null,
      eventCount: 0,
    },
    null,
    2,
  );
}

export interface TraceExportJson {
  found: true;
  format: string;
  run: string;
  runCount: number;
  eventCount: number;
  pagination: TraceExportPaginationJson;
  runs: TraceRunJson[];
}

export interface TraceExportPaginationJson {
  maxOffset: number;
  offset: number;
  limit: number | null;
  pageSize: number | null;
  page: number | null;
  totalPages: number;
  nextPage: number | null;
  previousPage: number | null;
  total: number;
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  hasMore: boolean;
  nextOffset: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  suggestedOffset: number | null;
  guidance: TracePaginationGuidanceJson;
}

export interface TraceExportMissingJson {
  found: false;
  format: string;
  run: string;
  runCount: 0;
  eventCount: 0;
  pagination: TraceExportPaginationJson;
}

export function formatTraceExportMissingJson(
  run: string,
  format?: string,
  offset = 0,
  limit?: number,
): string {
  return JSON.stringify(
    {
      found: false,
      format: format ?? 'jsonl',
      run,
      runCount: 0,
      eventCount: 0,
      pagination: getTracePagination(0, 0, offset, limit),
    },
    null,
    2,
  );
}

export function formatTraceExportJson(input: {
  format?: string;
  run?: string;
  runs?: TraceRunIndexEntry[];
  offset?: number;
  limit?: number;
  total?: number;
}): string {
  const runs = (input.runs ?? []).map((run) => {
    const json = toRunJson(run);
    return {
      runId: json.runId,
      adapter: json.adapter,
      eventCount: json.eventCount,
      startedAt: json.startedAt,
      updatedAt: json.updatedAt,
      tags: json.tags,
    };
  });
  const offset = input.offset ?? 0;
  const total = input.total ?? runs.length;
  const pagination = getTracePagination(total, runs.length, offset, input.limit);
  return JSON.stringify(
    {
      found: true,
      format: input.format ?? 'jsonl',
      run: input.run ?? 'all',
      runCount: runs.length,
      eventCount: runs.reduce((sum, run) => sum + run.eventCount, 0),
      pagination,
      runs,
    },
    null,
    2,
  );
}

interface TraceCommandOptions {
  json?: boolean;
  jsonSummary?: boolean;
  adapter?: string;
  tag?: string;
  format?: string;
  run?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

export async function traceCommand(
  rawSubcommand: string,
  args: string[],
  options: TraceCommandOptions,
): Promise<void> {
  const subcommand = parseTraceSubcommand(rawSubcommand);
  validateTraceCommandArgs(subcommand, args);
  validateTraceCommandOptions(subcommand, options);
  switch (subcommand) {
    case 'list':
      return traceListCommand(options);
    case 'show':
      return traceShowCommand(args[0], options);
    case 'export':
      return traceExportCommand(options);
  }
}

export function registerTraceCommands(program: Command): void {
  program
    .command('trace <subcommand> [args...]')
    .description('Inspect Askable Echoes trace runs (list, show, export; single non-empty subcommand: list, show, or export; show requires a single non-empty run id)')
    .option('--json', 'Output as JSON')
    .option('--json-summary, --summary', 'Output paginated JSON summaries for list, show, or export (implies --json)')
    .option('--adapter <id>', 'Show or export only trace runs from this adapter (list or export)')
    .option('--tag <tag>', 'Show or export only trace runs with this tag (list or export)')
    // Keep the default in parseTraceExportFormat so validation can distinguish
    // an omitted export-only option from one used on list or show.
    .option('--format <format>', 'Export format')
    .option('--run <id>', 'Export only a specific run ID (single non-empty id)')
    .option('--limit <n>', 'Maximum number of trace runs (list) or events (show) to show, or runs to export')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip the first N trace runs (list or export) or events (show) (non-negative integer up to 1000; export cannot combine with --run)')
    .action(traceCommand);
}

export async function traceListCommand(options: TraceListOptions): Promise<void> {
  validateTraceOutputFlags(options.json, options.jsonSummary);
  const adapter = parseTraceAdapter(options.adapter);
  const tag = parseTraceTag(options.tag);
  const limit = resolveTracePageSize(options.limit, options.pageSize, parseTraceListLimit);
  const offset = resolveTraceOffset(
    options.page,
    options.offset,
    limit,
    options.pageSize === undefined ? '--limit' : '--page-size',
  );
  // Use the resolved offset so one-based --page navigation affects the data,
  // not only the pagination hint emitted alongside it.
  const filterOptions = {
    ...options,
    offset: offset === undefined ? undefined : String(offset),
    limit: limit === undefined ? undefined : String(limit),
  };
  if (!options.json && !options.jsonSummary) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json || options.jsonSummary) {
      console.log(options.jsonSummary
        ? formatTraceListMissingJson(true, offset ?? 0, limit)
        : formatTraceListMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const store = new TraceStore();
  const allRuns = await store.listRuns();
  const matchingRuns = filterTraceRunsByTag(filterTraceRunsByAdapter(allRuns, adapter), tag);
  const runs = applyTraceListFilters(matchingRuns, filterOptions);

  if (options.jsonSummary) {
    console.log(formatTraceListSummaryJson({
      runs,
      offset,
      limit,
      total: matchingRuns.length,
    }));
    return;
  }

  if (options.json) {
    console.log(formatTraceRunsJson(runs));
    return;
  }

  console.log(chalk.bold('🧾 Trace Runs'));
  console.log();

  if (runs.length === 0) {
    console.log(chalk.dim(
      matchingRuns.length === 0
        ? '  No trace runs found in .savestate/traces.'
        : '  No trace runs found at this page.',
    ));
    const hint = formatTracePaginationHint('trace runs', runs.length, matchingRuns.length, offset, limit, options.page === undefined ? 'offset' : 'page');
    if (hint) console.log(chalk.dim(`  ${hint}`));
    console.log();
    return;
  }

  const runWidth = Math.max(6, ...runs.map((run) => run.run_id.length));
  const adapterWidth = Math.max(7, ...runs.map((run) => run.adapter.length));
  const eventsWidth = Math.max(6, ...runs.map((run) => String(run.event_count).length));

  const header = [
    'Run ID'.padEnd(runWidth),
    'Adapter'.padEnd(adapterWidth),
    'Events'.padStart(eventsWidth),
    'Updated',
  ].join('  ');

  console.log(chalk.dim(`  ${header}`));
  console.log(chalk.dim(`  ${'─'.repeat(header.length)}`));

  for (const run of runs) {
    const updated = formatDate(run.updated_at);
    const row = [
      chalk.cyan(run.run_id.padEnd(runWidth)),
      run.adapter.padEnd(adapterWidth),
      String(run.event_count).padStart(eventsWidth),
      updated,
    ].join('  ');
    console.log(`  ${row}`);
  }

  const hint = formatTracePaginationHint('trace runs', runs.length, matchingRuns.length, offset, limit, options.page === undefined ? 'offset' : 'page');
  if (hint) console.log(chalk.dim(`  ${hint}`));

  console.log();
}

export async function traceShowCommand(runId: string, options: TraceShowOptions): Promise<void> {
  validateTraceOutputFlags(options.json, options.jsonSummary);
  runId = parseTraceShowRunId(runId);
  const limit = resolveTracePageSize(options.limit, options.pageSize, parseTraceShowLimit);
  const offset = resolveTraceOffset(
    options.page,
    options.offset,
    limit,
    options.pageSize === undefined ? '--limit' : '--page-size',
  );

  if (!options.json && !options.jsonSummary) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json || options.jsonSummary) {
      console.log(options.jsonSummary
        ? formatTraceShowMissingJson(runId, true, offset, limit)
        : formatTraceShowMissingJson(runId));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const store = new TraceStore();
  const events = await store.getRun(runId);

  if (events.length === 0) {
    if (options.json || options.jsonSummary) {
      console.log(options.jsonSummary
        ? formatTraceShowMissingJson(runId, true, offset, limit)
        : formatTraceShowMissingJson(runId));
      return;
    }
    console.log(chalk.red(`✗ Trace run not found: ${runId}`));
    console.log();
    process.exit(1);
  }

  const shown = selectTraceShowEvents(selectTraceShowOffset(events, offset), limit);

  if (options.jsonSummary) {
    console.log(formatTraceShowSummaryJson({
      runId,
      events: shown,
      offset,
      limit,
      total: events.length,
    }));
    return;
  }

  if (options.json) {
    console.log(formatTraceEventsJson(shown));
    return;
  }

  console.log(chalk.bold(`🧾 Trace Run: ${chalk.cyan(runId)}`));
  console.log(chalk.dim(`   ${shown.length} event${shown.length === 1 ? '' : 's'}`));
  console.log();

  if (shown.length === 0) {
    console.log(chalk.dim('  No trace events found at this page.'));
  }

  for (const event of shown) {
    const tags = event.tags?.length ? chalk.dim(` [${event.tags.join(', ')}]`) : '';
    console.log(
      `  ${chalk.cyan(event.timestamp)}  ${chalk.yellow(event.event_type)}  ${chalk.dim(event.adapter)}${tags}`,
    );

    const payload = JSON.stringify(event.payload, null, 2);
    if (payload && payload !== '{}') {
      for (const line of payload.split('\n')) {
        console.log(`    ${chalk.dim(line)}`);
      }
    }
  }

  const hint = formatTracePaginationHint(
    'trace events',
    shown.length,
    events.length,
    offset ?? 0,
    limit,
    options.page === undefined ? 'offset' : 'page',
  );
  if (hint) console.log(chalk.dim(`  ${hint}`));

  console.log();
}

export async function traceExportCommand(options: TraceExportOptions): Promise<void> {
  validateTraceOutputFlags(options.json, options.jsonSummary);
  const format = parseTraceExportFormat(options.format);
  const run = parseTraceRun(options.run) ?? 'all';
  const adapter = parseTraceAdapter(options.adapter);
  const tag = parseTraceTag(options.tag);
  const limit = resolveTracePageSize(options.limit, options.pageSize, parseTraceExportLimit);
  validateTraceExportOptions(options.run, options.offset, options.page);
  const offset = resolveTraceOffset(
    options.page,
    options.offset,
    limit,
    options.pageSize === undefined ? '--limit' : '--page-size',
  );

  const wantsJsonSummary = options.json === true || options.jsonSummary === true;

  if (!isInitialized()) {
    if (wantsJsonSummary) {
      console.log(formatTraceExportMissingJson(
        run,
        format,
        offset ?? 0,
        limit,
      ));
      return;
    }
    console.error(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const store = new TraceStore();

  const failForMissingRun = (): void => {
    console.error(chalk.red(`✗ Trace run not found: ${run}`));
    process.exit(1);
  };

  if (wantsJsonSummary) {
    const allRuns = await store.listRuns();
    const matchingRuns = filterTraceRunsByTag(filterTraceRunsByAdapter(allRuns, adapter), tag);
    const candidateRuns = run === 'all' ? matchingRuns : matchingRuns.filter((entry) => entry.run_id === run);
    const runs = applyTraceExportFilters(
      candidateRuns,
      {
        offset: offset === undefined ? undefined : String(offset),
        limit: limit === undefined ? undefined : String(limit),
      },
    );
    if (run !== 'all' && runs.length === 0) {
      console.log(formatTraceExportMissingJson(
        run,
        format,
        offset ?? 0,
        limit,
      ));
      return;
    }
    console.log(formatTraceExportJson({
      format,
      run,
      runs,
      offset,
      limit,
      total: candidateRuns.length,
    }));
    return;
  }

  if (offset === undefined && limit === undefined && adapter === undefined && tag === undefined) {
    if (run !== 'all') {
      const matchingRuns = await store.listRuns();
      if (!matchingRuns.some((entry) => entry.run_id === run)) {
        failForMissingRun();
      }
    }
    const output = await store.export(run, format);
    process.stdout.write(output);
    return;
  }

  const allRuns = await store.listRuns();
  const matchingRuns = filterTraceRunsByTag(filterTraceRunsByAdapter(allRuns, adapter), tag);
  const candidateRuns = run === 'all' ? matchingRuns : matchingRuns.filter((entry) => entry.run_id === run);
  if (run !== 'all' && candidateRuns.length === 0) {
    failForMissingRun();
  }
  const runs = applyTraceExportFilters(candidateRuns, {
    offset: offset === undefined ? undefined : String(offset),
    limit: limit === undefined ? undefined : String(limit),
  });
  const chunks: string[] = [];
  for (const entry of runs) {
    chunks.push(await store.export(entry.run_id, format));
  }
  process.stdout.write(chunks.join(''));

  const hint = formatTracePaginationHint(
    'trace runs',
    runs.length,
    candidateRuns.length,
    offset ?? 0,
    limit,
    options.page === undefined ? 'offset' : 'page',
  );
  if (hint) console.error(chalk.dim(`  ${hint}`));
}

function formatDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
