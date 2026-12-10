/**
 * SaveState Memory Lifecycle Commands
 *
 * Issue #110: Memory Lifecycle Controls - mutation, correction, expiry, audit
 *
 * Commands:
 * - edit: Edit memory content/metadata with version tracking
 * - delete: Soft delete with audit trail
 * - rollback: Revert to a previous version
 * - expire: Process TTL-based expiration
 * - log: View audit/provenance history
 */

import type { StorageBackend } from '../types.js';
import { KnowledgeLane } from '../checkpoint/memory.js';
import { InMemoryCheckpointStorage } from '../checkpoint/storage/memory.js';
import type { ProvenanceEntry, Namespace } from '../checkpoint/types.js';

export interface MemoryLogEventJson {
  action: string;
  actorId: string;
  timestamp: string;
  reason: string | null;
  version: number | null;
  checkpointId: string | null;
  mergedFrom: string[];
}

export interface MemoryLogJson {
  found: true;
  memoryId: string;
  events: MemoryLogEventJson[];
  eventsIncluded: boolean;
  actionCounts: Record<string, number>;
  filters: MemoryLogFiltersJson;
  guidance: MemoryLogGuidanceJson;
  pagination: MemoryLogPaginationJson;
}

export interface MemoryLogFiltersJson {
  action: string[];
  actor: string | null;
  since: string | null;
  until: string | null;
}

export interface MemoryLogGuidanceJson {
  action: 'next' | 'previous' | 'retry' | 'none';
  offset: number;
}

export interface MemoryLogPaginationJson {
  offset: number;
  limit: number | null;
  page: number;
  totalPages: number;
  total: number;
  shown: number;
  hasMore: boolean;
  nextOffset: number | null;
  previousOffset: number | null;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
}

/** Turn audit-log pagination state into one actionable instruction for JSON consumers. */
export function getMemoryLogGuidance(
  pagination: Pick<MemoryLogPaginationJson, 'offset' | 'previousOffset' | 'nextOffset' | 'hasMore'>,
  suggestedOffset: number | null,
): MemoryLogGuidanceJson {
  if (suggestedOffset !== null) return { action: 'retry', offset: suggestedOffset };
  if (pagination.hasMore && pagination.nextOffset !== null) return { action: 'next', offset: pagination.nextOffset };
  if (pagination.previousOffset !== null) return { action: 'previous', offset: pagination.previousOffset };
  return { action: 'none', offset: pagination.offset };
}

function toLogEventJson(entry: ProvenanceEntry): MemoryLogEventJson {
  return {
    action: entry.action,
    actorId: entry.actor_id ?? 'unknown',
    timestamp: entry.timestamp,
    reason: entry.reason ?? null,
    version: entry.version ?? null,
    checkpointId: entry.checkpoint_id ?? null,
    mergedFrom: entry.merged_from ?? [],
  };
}

/** Count lifecycle actions across the complete audit log, including hidden pages. */
export function countMemoryLogActions(log: ProvenanceEntry[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of log) {
    const action = entry.action.toLowerCase();
    counts[action] = (counts[action] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)),
  );
}

/** Render a stable, compact action summary for the human-readable audit log. */
export function formatMemoryLogActionSummary(log: ProvenanceEntry[]): string {
  const counts = countMemoryLogActions(log);
  const summary = Object.entries(counts)
    .map(([action, count]) => `${action} ${count}`)
    .join(', ');
  return `Action summary: ${summary || 'none'}`;
}

/** Keep table output's pagination language aligned with the JSON metadata. */
export function formatMemoryLogTablePageSummary(
  shown: number,
  total: number,
  offset: number,
  limit: number | null,
): string {
  if (limit === null) {
    return `Showing ${shown} of ${total} entries (offset ${offset})`;
  }

  const page = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return `Showing ${shown} of ${total} entries (page ${page} of ${totalPages}, offset ${offset}, limit ${limit})`;
}

/** Keep human-readable navigation in the pagination mode the user selected. */
export function formatMemoryLogNavigation(
  direction: 'next' | 'previous',
  offset: number,
  limit: number,
  pageMode: boolean,
): string {
  if (pageMode) {
    const page = Math.floor(offset / limit) + 1;
    return `${direction === 'next' ? 'Next' : 'Previous'} page: use --page ${page}.`;
  }
  return `${direction === 'next' ? 'Next' : 'Previous'} page: use --offset ${offset}.`;
}

/** Advance raw-offset pagination without snapping an existing offset to a page boundary. */
export function resolveMemoryLogNavigationOffset(
  direction: 'next' | 'previous',
  offset: number,
  limit: number,
): number {
  return direction === 'next' ? offset + limit : Math.max(0, offset - limit);
}

/** Keep audit-log action filters stable and explicit for CLI callers. */
export function parseMemoryLogAction(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const action = value.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_-]*$/.test(action)) {
    throw new Error(`Invalid --action value "${value}". Expected a lifecycle action name.`);
  }
  // Keep the user-facing rollback spelling compatible with the stored
  // provenance action, which uses the past-tense `rolled_back` form.
  return action === 'rollback' ? 'rolled_back' : action;
}

/** Parse one or more lifecycle actions while rejecting blank list members. */
export function parseMemoryLogActions(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const actions = value.split(',').map((part) => parseMemoryLogAction(part));
  return [...new Set(actions.filter((action): action is string => action !== undefined))];
}

/** Parse a single audit-log actor filter without accepting an accidental list. */
export function parseMemoryLogActor(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const actor = value.trim();
  if (!actor || actor.includes(',') || /\s/.test(actor)) {
    throw new Error(`Invalid --actor value "${value}". Expected one non-empty actor id.`);
  }
  return actor;
}

/** Filter audit events by the recorded actor before pagination. */
export function filterMemoryLogActor(
  entries: ProvenanceEntry[],
  actor: string | undefined,
): ProvenanceEntry[] {
  if (actor === undefined) return entries;
  return entries.filter((entry) => (entry.actor_id ?? 'unknown') === actor);
}

/** Filter audit events before pagination so totals describe the requested view. */
export function filterMemoryLogAction(
  entries: ProvenanceEntry[],
  action: string | string[] | undefined,
): ProvenanceEntry[] {
  if (action === undefined) return entries;
  const actions = new Set((Array.isArray(action) ? action : [action]).map((value) => value.toLowerCase()));
  return entries.filter((entry) => actions.has(entry.action.toLowerCase()));
}

function parseMemoryLogDate(value: string, flag: '--since' | '--until'): string {
  const normalized = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalized);
  if (dateOnly && !isValidMemoryLogCalendarDate(normalized)) {
    throw new Error(`Invalid ${flag} value "${value}". Expected an ISO-8601 date or timestamp.`);
  }
  const dateValue = dateOnly
    ? `${normalized}T${flag === '--since' ? '00:00:00.000' : '23:59:59.999'}Z`
    : normalized;
  if (!Number.isFinite(Date.parse(dateValue))) {
    throw new Error(`Invalid ${flag} value "${value}". Expected an ISO-8601 date or timestamp.`);
  }
  return dateValue;
}

/** Date.parse normalizes impossible dates such as February 30; reject them first. */
function isValidMemoryLogCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;

  const daysInMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

/** Parse an audit-log time boundary with inclusive date-only semantics. */
export function parseMemoryLogSince(value: string | undefined): string | undefined {
  return value === undefined ? undefined : parseMemoryLogDate(value, '--since');
}

export function parseMemoryLogUntil(value: string | undefined): string | undefined {
  return value === undefined ? undefined : parseMemoryLogDate(value, '--until');
}

/** Filter audit events by their recorded timestamp before pagination. */
export function filterMemoryLogDateRange(
  entries: ProvenanceEntry[],
  since: string | undefined,
  until: string | undefined,
): ProvenanceEntry[] {
  const sinceTime = since === undefined ? undefined : Date.parse(since);
  const untilTime = until === undefined ? undefined : Date.parse(until);
  validateMemoryLogDateRange(since, until, sinceTime, untilTime);
  return entries.filter((entry) => {
    const timestamp = Date.parse(entry.timestamp);
    return (sinceTime === undefined || timestamp >= sinceTime)
      && (untilTime === undefined || timestamp <= untilTime);
  });
}

/** Validate audit-log date filters before loading storage or prompting for a passphrase. */
export function validateMemoryLogDateRange(
  since: string | undefined,
  until: string | undefined,
  sinceTime = since === undefined ? undefined : Date.parse(since),
  untilTime = until === undefined ? undefined : Date.parse(until),
): void {
  if (sinceTime !== undefined && untilTime !== undefined && sinceTime > untilTime) {
    throw new Error(`Invalid memory log date range: --since (${since}) must be on or before --until (${until}).`);
  }
}

export function formatMemoryLogJson(
  memoryId: string,
  log: ProvenanceEntry[],
  pagination: Partial<MemoryLogPaginationJson> & {
    includeEvents?: boolean;
    actionLog?: ProvenanceEntry[];
    filters?: Partial<MemoryLogFiltersJson>;
  } = {},
): string {
  const offset = pagination.offset ?? 0;
  const limit = pagination.limit ?? null;
  const total = pagination.total ?? log.length;
  const shown = pagination.shown ?? log.length;
  const page = limit === null ? 1 : Math.floor(offset / limit) + 1;
  // Keep an empty bounded log navigable, matching the table formatter's page model.
  const totalPages = limit === null ? 1 : Math.max(1, Math.ceil(total / limit));
  // Keep formatter callers aligned with the CLI parser: never advertise a
  // continuation offset that the command will reject.
  const hasMore = (pagination.hasMore ?? false)
    && (limit === null || offset < MAX_MEMORY_LOG_OFFSET);
  const nextOffset = hasMore && limit !== null
    ? Math.min(pagination.nextOffset ?? offset + limit, MAX_MEMORY_LOG_OFFSET)
    : null;
  const previousOffset = pagination.previousOffset ?? (offset > 0 && limit !== null ? Math.max(0, offset - limit) : null);
  const emptyReason = pagination.emptyReason ?? (shown === 0 ? (total === 0 ? 'collection' : 'page') : null);
  const suggestedOffset = pagination.suggestedOffset ?? (
    shown === 0 && total > 0 && limit !== null ? Math.floor((total - 1) / limit) * limit : null
  );
  const responsePagination: MemoryLogPaginationJson = {
    offset,
    limit,
    page,
    totalPages,
    total,
    shown,
    hasMore,
    nextOffset,
    previousOffset,
    emptyReason,
    suggestedOffset,
  };

  return JSON.stringify(
    {
      found: true,
      memoryId,
      events: pagination.includeEvents === false ? [] : log.map(toLogEventJson),
      eventsIncluded: pagination.includeEvents !== false,
      actionCounts: countMemoryLogActions(pagination.actionLog ?? log),
      filters: {
        action: pagination.filters?.action ?? [],
        actor: pagination.filters?.actor ?? null,
        since: pagination.filters?.since ?? null,
        until: pagination.filters?.until ?? null,
      },
      guidance: getMemoryLogGuidance(responsePagination, suggestedOffset),
      pagination: responsePagination,
    },
    null,
    2,
  );
}

export interface MemoryLogMissingJson {
  found: false;
  id: string;
  events: null;
}

export function formatMemoryLogMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      events: null,
    },
    null,
    2,
  );
}

/** Explain an exhausted table page without implying that the memory is missing. */
export function formatMemoryLogEmptyPage(
  memoryId: string,
  offset: number,
  limit: number | null,
  total: number,
  pageMode = false,
  actionFilter: string[] = [],
  filters: { actor?: string; since?: string; until?: string } = {},
): string {
  const page = limit === null ? `offset ${offset}` : `offset ${offset}, limit ${limit}`;
  const suggestedOffset = total > 0
    ? (limit === null ? 0 : Math.floor((total - 1) / limit) * limit)
    : null;
  const suggestedNavigation = suggestedOffset === null || limit === null
    ? null
    : pageMode
      ? `Try --page ${Math.floor(suggestedOffset / limit) + 1} to view an available page.`
      : `Try --offset ${suggestedOffset} to view an available page.`;

  return [
    `\nNo audit log entries found for memory ${memoryId} at ${page}.`,
    ...formatMemoryLogFilterLines(actionFilter, filters),
    `The memory has ${total} recorded entr${total === 1 ? 'y' : 'ies'}.`,
    suggestedNavigation,
  ].filter((line): line is string => line !== null).join('\n');
}

/** Keep active audit filters visible in every human-readable result state. */
export function formatMemoryLogFilterLines(
  actionFilter: string[] = [],
  filters: { actor?: string; since?: string; until?: string } = {},
): string[] {
  return [
    actionFilter.length > 0 ? `Action filter: ${actionFilter.join(', ')}` : null,
    filters.actor !== undefined ? `Actor filter: ${filters.actor}` : null,
    filters.since !== undefined ? `Since filter: ${filters.since}` : null,
    filters.until !== undefined ? `Until filter: ${filters.until}` : null,
  ].filter((line): line is string => line !== null);
}

const MAX_MEMORY_LOG_LIMIT = 1000;
const MAX_MEMORY_LOG_OFFSET = 1000;
const DEFAULT_MEMORY_LOG_PAGE_SIZE = 20;

/** Parse memory log --limit without turning user input errors into an empty audit log. */
export function parseMemoryLogLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_LOG_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_LOG_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_LOG_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the audit-log page-size alias while rejecting ambiguous settings. */
export function resolveMemoryLogLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseMemoryLogLimit(pageSizeValue ?? limitValue);
}

/** Use a bounded default when --page is requested without an explicit page size. */
export function resolveMemoryLogPageLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
  pageValue: string | undefined,
): number | null {
  const limit = resolveMemoryLogLimit(limitValue, pageSizeValue);
  return limit ?? (pageValue === undefined ? null : DEFAULT_MEMORY_LOG_PAGE_SIZE);
}

/** Keep the first N audit events when --limit is set. */
export function selectMemoryLogEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

/** Parse memory log --offset without turning user input errors into an empty audit log. */
export function parseMemoryLogOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_LOG_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MEMORY_LOG_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_LOG_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse memory log --page as a 1-based page number. */
export function parseMemoryLogPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const page = Number(normalized);
  if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(page) || page < 1) {
    throw new Error(
      `Invalid --page value "${value}". Expected a positive integer page number.`,
    );
  }

  return page;
}

/** Resolve memory log pagination while keeping raw offsets backward compatible. */
export function resolveMemoryLogOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number {
  const offset = parseMemoryLogOffset(offsetValue);
  const page = parseMemoryLogPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset ?? 0;
  if (limit === undefined) {
    throw new Error('Cannot use --page without --limit or --page-size.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_MEMORY_LOG_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_MEMORY_LOG_OFFSET}.`,
    );
  }
  return resolved;
}

/** Skip the first N audit events when --offset is set. */
export function selectMemoryLogOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply memory log --offset then --limit. */
export function applyMemoryLogFilters<T>(
  entries: T[],
  options: { offset?: string; limit?: string },
): T[] {
  return selectMemoryLogEntries(
    selectMemoryLogOffsetEntries(entries, parseMemoryLogOffset(options.offset)),
    parseMemoryLogLimit(options.limit),
  );
}

export interface MemoryEditJson {
  id: string;
  version: number;
  content: string;
  tags: string[];
  importance: number;
}

export function formatMemoryEditJson(memory: {
  memory_id: string;
  version: number;
  content: string;
  tags: string[];
  importance: number;
}): string {
  const record: MemoryEditJson = {
    id: memory.memory_id,
    version: memory.version,
    content: memory.content,
    tags: [...memory.tags],
    importance: memory.importance,
  };
  return JSON.stringify(record, null, 2);
}

export interface MemoryEditMissingJson {
  found: false;
  id: string;
  version: null;
}

export function formatMemoryEditMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      version: null,
    },
    null,
    2,
  );
}

export interface MemoryDeleteJson {
  id: string;
  deleted: true;
  reason: string;
  actorId: string;
}

export function formatMemoryDeleteJson(id: string, reason: string, actorId: string): string {
  const record: MemoryDeleteJson = { id, deleted: true, reason, actorId };
  return JSON.stringify(record, null, 2);
}

export interface MemoryDeleteMissingJson {
  found: false;
  id: string;
  deleted: null;
}

export function formatMemoryDeleteMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      deleted: null,
    },
    null,
    2,
  );
}

export interface MemoryRollbackJson {
  id: string;
  rolledBack: true;
  toVersion: number;
  version: number;
  actorId: string;
}

export function formatMemoryRollbackJson(
  id: string,
  toVersion: number,
  version: number,
  actorId: string,
): string {
  const record: MemoryRollbackJson = { id, rolledBack: true, toVersion, version, actorId };
  return JSON.stringify(record, null, 2);
}

export interface MemoryRollbackMissingJson {
  found: false;
  id: string;
  rolledBack: null;
}

export function formatMemoryRollbackMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      rolledBack: null,
    },
    null,
    2,
  );
}

export interface MemoryExpireJson {
  dryRun: boolean;
  applied: boolean;
  namespace: string;
  expiredCount: number;
  expiredIds: string[];
}

export function formatMemoryExpireJson(
  namespace: string,
  expiredIds: string[],
  options?: { dryRun?: boolean },
): string {
  const dryRun = options?.dryRun ?? false;
  const record: MemoryExpireJson = {
    dryRun,
    applied: !dryRun && expiredIds.length > 0,
    namespace,
    expiredCount: expiredIds.length,
    expiredIds: [...expiredIds],
  };
  return JSON.stringify(record, null, 2);
}

export interface MemoryExpireMissingJson {
  found: false;
  namespace: string;
  applied: false;
  expiredCount: 0;
}

export function formatMemoryExpireMissingJson(namespace: string): string {
  return JSON.stringify(
    {
      found: false,
      namespace,
      applied: false,
      expiredCount: 0,
    },
    null,
    2,
  );
}

const MAX_MEMORY_EXPIRE_LIMIT = 1000;
const MAX_MEMORY_EXPIRE_OFFSET = 1000;

/** Parse memory expire --limit without turning user input errors into an empty expire list. */
export function parseMemoryExpireLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_EXPIRE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_EXPIRE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_EXPIRE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveMemoryExpireLimit(
  limit: string | undefined,
  pageSize: string | undefined,
): string | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one limit option.');
  }
  return limit ?? pageSize;
}

/** Keep the first N expirable memories when --limit is set. */
export function selectExpiredMemories<T>(memories: T[], limit?: number): T[] {
  if (limit === undefined) return memories;
  return memories.slice(0, limit);
}

/** Parse memory expire --offset without turning user input errors into an empty expire list. */
export function parseMemoryExpireOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_EXPIRE_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MEMORY_EXPIRE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_EXPIRE_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N expirable memories when --offset is set. */
export function selectMemoryExpireOffsetEntries<T>(memories: T[], offset?: number): T[] {
  if (offset === undefined) return memories;
  return memories.slice(offset);
}

/** Apply memory expire --offset then --limit. */
export function applyMemoryExpireFilters<T>(
  memories: T[],
  options: { offset?: string; limit?: string },
): T[] {
  return selectExpiredMemories(
    selectMemoryExpireOffsetEntries(memories, parseMemoryExpireOffset(options.offset)),
    parseMemoryExpireLimit(options.limit),
  );
}

function isMemoryExpirable(memory: {
  expires_at?: string;
  ttl_seconds?: number | null;
  created_at: string;
}): boolean {
  if (memory.expires_at) return new Date(memory.expires_at).getTime() <= Date.now();
  if (memory.ttl_seconds === undefined || memory.ttl_seconds === null) return false;
  if (memory.ttl_seconds === 0) return true;
  return Date.now() >= new Date(memory.created_at).getTime() + memory.ttl_seconds * 1000;
}

/**
 * Parse a namespace string into a Namespace object.
 * Format: org:app:agent[:user]
 */
function parseNamespace(ns: string): Namespace {
  const parts = ns.split(':');
  if (parts.length < 3) {
    throw new Error(
      `Invalid namespace format: "${ns}". Expected format: org:app:agent[:user]`
    );
  }
  return {
    org_id: parts[0],
    app_id: parts[1],
    agent_id: parts[2],
    user_id: parts[3],
  };
}

/**
 * Format a timestamp for display.
 */
function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString();
}

/**
 * Format an action type for display.
 */
function formatAction(action: ProvenanceEntry['action']): string {
  const icons: Record<string, string> = {
    created: '+',
    accessed: '.',
    modified: '~',
    cited: '@',
    invalidated: '!',
    edited: '~',
    deleted: 'x',
    merged: 'm',
    quarantined: 'q',
    rolled_back: 'r',
    expired: 'e',
  };
  return `[${icons[action] ?? '?'}] ${action}`;
}

// Note: In a real implementation, this would use the actual storage backend
// and checkpoint system. For this implementation, we use a simplified approach
// that works directly with the KnowledgeLane service.

const MAX_MEMORY_EDIT_LIMIT = 1000;
const MAX_MEMORY_EDIT_OFFSET = 1000;

/** Parse memory edit --limit without turning user input errors into an empty edit. */
export function parseMemoryEditLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_EDIT_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_EDIT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_EDIT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the edit page-size alias while rejecting ambiguous settings. */
export function resolveMemoryEditLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue ?? limitValue;
}

/** Keep the first N edit status field rows when --limit is set. */
export function selectMemoryEditEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

/** Parse memory edit --offset without turning user input errors into an empty edit. */
export function parseMemoryEditOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const trimmed = value.trim();
  const offset = Number(trimmed);
  if (
    trimmed.length === 0 ||
    !/^\d+$/.test(trimmed) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > MAX_MEMORY_EDIT_OFFSET
  ) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_EDIT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N edit status field rows when --offset is set. */
export function selectMemoryEditOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply memory edit --offset then --limit. */
export function applyMemoryEditFilters<T>(
  entries: T[],
  options: { offset?: string; limit?: string } = {},
): T[] {
  return selectMemoryEditEntries(
    selectMemoryEditOffsetEntries(entries, parseMemoryEditOffset(options.offset)),
    parseMemoryEditLimit(options.limit),
  );
}

/**
 * Edit a memory's content or metadata.
 */
export async function editMemoryCommand(
  _storage: StorageBackend,
  _passphrase: string,
  memoryId: string,
  options: {
    content?: string;
    tags?: string[];
    importance?: number;
    actorId: string;
    reason?: string;
    format?: 'pretty' | 'json';
    limit?: string;
    pageSize?: string;
    offset?: string;
  }
): Promise<void> {
  const limit = resolveMemoryEditLimit(options.limit, options.pageSize);
  parseMemoryEditLimit(limit);
  parseMemoryEditOffset(options.offset);
  // For this implementation, we'll use a simplified checkpoint storage
  // In production, this would integrate with the full storage backend
  const checkpointStorage = new InMemoryCheckpointStorage();
  const knowledgeLane = new KnowledgeLane(checkpointStorage);

  // Verify at least one update is provided
  if (!options.content && !options.tags && options.importance === undefined) {
    throw new Error('At least one of --content, --tags, or --importance must be provided');
  }

  try {
    const updated = await knowledgeLane.editMemory(
      memoryId,
      {
        content: options.content,
        tags: options.tags,
        importance: options.importance,
      },
      options.actorId,
      options.reason
    );

    if (options.format === 'json') {
      console.log(formatMemoryEditJson(updated));
      return;
    }

    const rows = [
      `\nMemory edited successfully.`,
      `  ID:      ${updated.memory_id}`,
      `  Version: ${updated.version}`,
    ];
    if (options.content) {
      rows.push(`  Content: ${updated.content.slice(0, 50)}...`);
    }
    if (options.tags) {
      rows.push(`  Tags:    ${updated.tags.join(', ')}`);
    }
    if (options.importance !== undefined) {
      rows.push(`  Importance: ${updated.importance}`);
    }
    for (const row of applyMemoryEditFilters(rows, { ...options, limit })) {
      console.log(row);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (options.format === 'json' && message === `Memory ${memoryId} not found`) {
      console.log(formatMemoryEditMissingJson(memoryId));
      return;
    }
    throw new Error(`Failed to edit memory: ${message}`);
  }
}

const MAX_MEMORY_DELETE_LIMIT = 1000;
const MAX_MEMORY_DELETE_OFFSET = 1000;

/** Parse memory delete --limit without turning user input errors into an empty delete. */
export function parseMemoryDeleteLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_DELETE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_DELETE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_DELETE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the delete page-size alias while rejecting ambiguous settings. */
export function resolveMemoryDeleteLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseMemoryDeleteLimit(pageSizeValue ?? limitValue);
}

/** Keep the first N delete status field rows when --limit is set. */
export function selectMemoryDeleteEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

/** Parse memory delete --offset without turning user input errors into an empty delete. */
export function parseMemoryDeleteOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_DELETE_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MEMORY_DELETE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_DELETE_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N delete status field rows when --offset is set. */
export function selectMemoryDeleteOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply memory delete --offset then --limit. */
export function applyMemoryDeleteFilters<T>(
  entries: T[],
  options: { offset?: string; limit?: string; pageSize?: string } = {},
): T[] {
  return selectMemoryDeleteEntries(
    selectMemoryDeleteOffsetEntries(entries, parseMemoryDeleteOffset(options.offset)),
    resolveMemoryDeleteLimit(options.limit, options.pageSize),
  );
}

/**
 * Soft delete a memory with audit trail.
 */
export async function deleteMemoryCommand(
  _storage: StorageBackend,
  _passphrase: string,
  memoryId: string,
  options: {
    actorId: string;
    reason: string;
    format?: 'pretty' | 'json';
    limit?: string;
    pageSize?: string;
    offset?: string;
  }
): Promise<void> {
  resolveMemoryDeleteLimit(options.limit, options.pageSize);
  parseMemoryDeleteOffset(options.offset);
  const checkpointStorage = new InMemoryCheckpointStorage();
  const knowledgeLane = new KnowledgeLane(checkpointStorage);

  try {
    await knowledgeLane.deleteMemory(memoryId, options.actorId, options.reason);

    if (options.format === 'json') {
      console.log(formatMemoryDeleteJson(memoryId, options.reason, options.actorId));
      return;
    }

    const rows = [
      `\nMemory deleted (soft delete).`,
      `  ID:     ${memoryId}`,
      `  Reason: ${options.reason}`,
      `  Actor:  ${options.actorId}`,
      `\nNote: The memory is marked as deleted but retained for audit purposes.`,
    ];
    for (const row of applyMemoryDeleteFilters(rows, options)) {
      console.log(row);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (options.format === 'json' && message === `Memory ${memoryId} not found`) {
      console.log(formatMemoryDeleteMissingJson(memoryId));
      return;
    }
    throw new Error(`Failed to delete memory: ${message}`);
  }
}

const MAX_MEMORY_ROLLBACK_LIMIT = 1000;
const MAX_MEMORY_ROLLBACK_OFFSET = 1000;

/** Parse memory rollback --limit without turning user input errors into an empty rollback. */
export function parseMemoryRollbackLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_ROLLBACK_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_ROLLBACK_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_ROLLBACK_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the rollback page-size alias while rejecting ambiguous settings. */
export function resolveMemoryRollbackLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseMemoryRollbackLimit(pageSizeValue ?? limitValue);
}

/** Keep the first N rollback status field rows when --limit is set. */
export function selectMemoryRollbackEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

/** Parse memory rollback --offset without turning user input errors into an empty rollback. */
export function parseMemoryRollbackOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_ROLLBACK_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MEMORY_ROLLBACK_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MEMORY_ROLLBACK_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N rollback status field rows when --offset is set. */
export function selectMemoryRollbackOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply memory rollback --offset then --limit. */
export function applyMemoryRollbackFilters<T>(
  entries: T[],
  options: { offset?: string; limit?: string; pageSize?: string } = {},
): T[] {
  return selectMemoryRollbackEntries(
    selectMemoryRollbackOffsetEntries(entries, parseMemoryRollbackOffset(options.offset)),
    resolveMemoryRollbackLimit(options.limit, options.pageSize),
  );
}

/**
 * Rollback a memory to a previous version.
 */
export async function rollbackMemoryCommand(
  _storage: StorageBackend,
  _passphrase: string,
  memoryId: string,
  options: {
    version: number;
    actorId: string;
    format?: 'pretty' | 'json';
    limit?: string;
    pageSize?: string;
    offset?: string;
  }
): Promise<void> {
  resolveMemoryRollbackLimit(options.limit, options.pageSize);
  parseMemoryRollbackOffset(options.offset);
  const checkpointStorage = new InMemoryCheckpointStorage();
  const knowledgeLane = new KnowledgeLane(checkpointStorage);

  try {
    const restored = await knowledgeLane.rollbackMemory(
      memoryId,
      options.version,
      options.actorId
    );

    if (options.format === 'json') {
      console.log(formatMemoryRollbackJson(
        restored.memory_id,
        options.version,
        restored.version,
        options.actorId,
      ));
      return;
    }

    const rows = [
      `\nMemory rolled back successfully.`,
      `  ID:              ${restored.memory_id}`,
      `  Rolled back to:  Version ${options.version}`,
      `  New version:     ${restored.version}`,
      `  Content:         ${restored.content.slice(0, 50)}...`,
    ];
    for (const row of applyMemoryRollbackFilters(rows, options)) {
      console.log(row);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (options.format === 'json' && message === `Memory ${memoryId} not found`) {
      console.log(formatMemoryRollbackMissingJson(memoryId));
      return;
    }
    throw new Error(`Failed to rollback memory: ${message}`);
  }
}

/**
 * Expire memories based on TTL policy.
 */
export async function expireMemoriesCommand(
  _storage: StorageBackend,
  _passphrase: string,
  options: {
    namespace: string;
    dryRun?: boolean;
    format?: 'pretty' | 'json';
    limit?: string;
    pageSize?: string;
    offset?: string;
  }
): Promise<void> {
  const checkpointStorage = new InMemoryCheckpointStorage();
  const knowledgeLane = new KnowledgeLane(checkpointStorage);
  parseMemoryExpireOffset(options.offset);
  const limit = resolveMemoryExpireLimit(options.limit, options.pageSize);
  parseMemoryExpireLimit(limit);

  const namespace = parseNamespace(options.namespace);

  if (options.format === 'json') {
    const memories = await knowledgeLane.listMemories(namespace, {
      include_expired: true,
      status: 'active',
    });
    if (memories.length === 0) {
      console.log(formatMemoryExpireMissingJson(options.namespace));
      return;
    }
  }

  if (options.dryRun) {
    // In dry-run mode, just list what would be expired
    const memories = await knowledgeLane.listMemories(namespace, {
      include_expired: true,
      status: 'active',
    });

    const expirableMemories = applyMemoryExpireFilters(
      memories.filter(isMemoryExpirable),
      { ...options, limit },
    );

    if (options.format === 'json') {
      console.log(formatMemoryExpireJson(
        options.namespace,
        expirableMemories.map((mem) => mem.memory_id),
        { dryRun: true },
      ));
      return;
    }

    console.log(`\nDry run: Would expire ${expirableMemories.length} memories:\n`);
    for (const mem of expirableMemories) {
      console.log(`  ${mem.memory_id} - ${mem.content.slice(0, 40)}...`);
    }
    return;
  }

  try {
    const bounded = limit !== undefined || options.offset !== undefined;
    const result = await knowledgeLane.expireMemories(
      namespace,
      bounded
        ? {
            memoryIds: new Set(
              applyMemoryExpireFilters(
                (await knowledgeLane.listMemories(namespace, {
                  include_expired: true,
                  status: 'active',
                })).filter(isMemoryExpirable),
                { ...options, limit },
              ).map((memory) => memory.memory_id),
            ),
          }
        : undefined,
    );
    const expiredIds = result.expired_ids;

    if (options.format === 'json') {
      console.log(formatMemoryExpireJson(options.namespace, expiredIds));
      return;
    }

    console.log(`\nExpiration complete.`);
    console.log(`  Namespace:      ${options.namespace}`);
    console.log(`  Expired count:  ${expiredIds.length}`);

    if (expiredIds.length > 0) {
      console.log(`\nExpired memory IDs:`);
      for (const id of expiredIds) {
        console.log(`  - ${id}`);
      }
    }
  } catch (err) {
    throw new Error(`Failed to expire memories: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }
}

/**
 * Show audit/provenance history for a memory.
 */
export async function memoryLogCommand(
  _storage: StorageBackend,
  _passphrase: string,
  memoryId: string,
  options?: {
    format?: 'table' | 'json';
    includeEvents?: boolean;
    limit?: string;
    pageSize?: string;
    offset?: string;
    page?: string;
    action?: string;
    actor?: string;
    since?: string;
    until?: string;
  }
): Promise<void> {
  const checkpointStorage = new InMemoryCheckpointStorage();
  const knowledgeLane = new KnowledgeLane(checkpointStorage);

  try {
    const actionFilter = parseMemoryLogActions(options?.action);
    const actorFilter = parseMemoryLogActor(options?.actor);
    const allLog = filterMemoryLogDateRange(
      filterMemoryLogActor(
        filterMemoryLogAction(
          await knowledgeLane.memoryAuditLog(memoryId),
          actionFilter,
        ),
        actorFilter,
      ),
      parseMemoryLogSince(options?.since),
      parseMemoryLogUntil(options?.until),
    );
    const limit = resolveMemoryLogPageLimit(options?.limit, options?.pageSize, options?.page);
    const offset = resolveMemoryLogOffset(options?.offset, options?.page, limit ?? undefined);
    const log = limit === null
      ? allLog.slice(offset)
      : allLog.slice(offset, offset + limit);
    const hasMore = offset + log.length < allLog.length;

    if (options?.format === 'json') {
      if (allLog.length === 0) {
        console.log(formatMemoryLogMissingJson(memoryId));
        return;
      }
      console.log(formatMemoryLogJson(memoryId, log, {
        offset,
        limit,
        total: allLog.length,
        shown: log.length,
        hasMore,
        nextOffset: hasMore && limit !== null ? offset + limit : null,
        previousOffset: offset > 0 && limit !== null ? Math.max(0, offset - limit) : null,
        emptyReason: log.length === 0 ? 'page' : null,
        suggestedOffset: log.length === 0 && limit !== null
          ? Math.floor((allLog.length - 1) / limit) * limit
          : null,
        includeEvents: options?.includeEvents,
        actionLog: allLog,
        filters: {
          action: actionFilter,
          actor: actorFilter,
          since: parseMemoryLogSince(options?.since),
          until: parseMemoryLogUntil(options?.until),
        },
      }));
      return;
    }

    if (log.length === 0) {
      if (allLog.length === 0) {
        console.log(`\nNo audit log found for memory ${memoryId}`);
        if (actionFilter.length > 0) console.log(`Action filter: ${actionFilter.join(', ')}`);
        if (actorFilter !== undefined) console.log(`Actor filter: ${actorFilter}`);
        if (options?.since !== undefined) console.log(`Since filter: ${parseMemoryLogSince(options.since)}`);
        if (options?.until !== undefined) console.log(`Until filter: ${parseMemoryLogUntil(options.until)}`);
        console.log(`(Memory may not exist or has no recorded history)`);
      } else {
        console.log(formatMemoryLogEmptyPage(
          memoryId,
          offset,
          limit,
          allLog.length,
          options?.page !== undefined,
          actionFilter,
          {
            actor: actorFilter,
            since: parseMemoryLogSince(options?.since),
            until: parseMemoryLogUntil(options?.until),
          },
        ));
      }
      return;
    }

    // Table format
    console.log(`\nAudit Log for Memory: ${memoryId}\n`);
    const filterLines = formatMemoryLogFilterLines(actionFilter, {
      actor: actorFilter,
      since: parseMemoryLogSince(options?.since),
      until: parseMemoryLogUntil(options?.until),
    });
    if (filterLines.length > 0) {
      console.log(`${filterLines.join('\n')}\n`);
    }
    console.log('Timestamp                  Action           Actor            Reason');
    console.log('-'.repeat(80));

    for (const entry of log) {
      const timestamp = formatTimestamp(entry.timestamp).padEnd(24);
      const action = formatAction(entry.action).padEnd(16);
      const actor = (entry.actor_id ?? 'unknown').slice(0, 16).padEnd(16);
      const reason = entry.reason ?? '-';

      console.log(`${timestamp} ${action} ${actor} ${reason}`);

      // Show version info if present
      if (entry.version !== undefined) {
        console.log(`                          Version: ${entry.version}`);
      }

      // Show merged IDs if present
      if (entry.merged_from && entry.merged_from.length > 0) {
        console.log(`                          Merged from: ${entry.merged_from.join(', ')}`);
      }
    }

    console.log(`\n${formatMemoryLogActionSummary(allLog)}`);
    console.log(`\n${formatMemoryLogTablePageSummary(log.length, allLog.length, offset, limit)}`);
    if (hasMore && limit !== null) {
      console.log(formatMemoryLogNavigation(
        'next',
        resolveMemoryLogNavigationOffset('next', offset, limit),
        limit,
        options?.page !== undefined,
      ));
    }
    if (offset > 0 && limit !== null) {
      console.log(formatMemoryLogNavigation(
        'previous',
        Math.max(0, offset - limit),
        limit,
        options?.page !== undefined,
      ));
    }
  } catch (err) {
    throw new Error(`Failed to get audit log: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }
}
