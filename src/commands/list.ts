/**
 * savestate list — List all snapshots
 */

import chalk from 'chalk';
import { isInitialized, loadConfig } from '../config.js';
import { loadIndex, type SnapshotIndexEntry } from '../index-file.js';

interface ListOptions {
  format?: string;
  json?: boolean;
  jsonSummary?: boolean;
  oldestFirst?: boolean;
  reverse?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  since?: string;
  until?: string;
  platform?: string;
  adapter?: string;
  exclude?: string;
  snapshot?: string;
  tag?: string;
  label?: string;
}

const LIST_FORMATS = ['table', 'json', 'json-summary'] as const;
type ListFormat = (typeof LIST_FORMATS)[number];

/** Parse explicit list output formats while keeping aliases user-friendly. */
export function parseListFormat(value: string | undefined): ListFormat | undefined {
  if (value === undefined) return undefined;

  const format = value.trim().toLowerCase();
  if (format === 'pretty' || format === 'text' || format === 'human') return 'table';
  if (format === 'summary') return 'json-summary';
  if ((LIST_FORMATS as readonly string[]).includes(format)) return format as ListFormat;

  throw new Error(
    `Invalid --format value "${value}". Expected one of table, pretty, text, human, json, json-summary, or summary.`,
  );
}

/** Resolve explicit format and legacy JSON flags without silently choosing one. */
export function resolveListFormat(
  formatValue: string | undefined,
  json = false,
  jsonSummary = false,
): ListFormat {
  const format = parseListFormat(formatValue);
  const legacyFormat = jsonSummary ? 'json-summary' : json ? 'json' : undefined;
  if (format !== undefined && legacyFormat !== undefined && format !== legacyFormat) {
    throw new Error(`Cannot combine --format ${format} with legacy JSON output flags.`);
  }
  return format ?? legacyFormat ?? 'table';
}

const MAX_LIST_LIMIT = 1000;
const MAX_LIST_OFFSET = 1000;
const LIST_ADAPTERS = [
  'clawdbot',
  'claude-code',
  'claude-web',
  'openai-assistants',
  'chatgpt',
  'gemini',
  'cursor',
  'windsurf',
] as const;
const LIST_ADAPTER_LIST = LIST_ADAPTERS.join(', ');

/** Keep direct formatter callers from producing invalid pagination metadata. */
function normalizeListPageLimit(limit: number): number {
  const normalized = Number.isFinite(limit) ? Math.floor(limit) : 0;
  return normalized > 0 ? normalized : 50;
}

/** Keep direct formatter callers from producing invalid pagination metadata. */
function normalizeListPageOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isFinite(offset)) return 0;
  return Math.max(0, Math.floor(offset));
}

/** Count only pages whose starting offset the CLI can accept. */
function getListTotalPages(total: number, pageLimit: number): number {
  return Math.min(
    Math.ceil(total / pageLimit),
    Math.floor(MAX_LIST_OFFSET / pageLimit) + 1,
  );
}

/** Return the offset for the last page the CLI can actually open. */
function getListLastPageOffset(total: number, pageLimit: number): number | null {
  const totalPages = getListTotalPages(total, pageLimit);
  return totalPages === 0 ? null : (totalPages - 1) * pageLimit;
}

/** Return the last page the CLI can actually open for a collection. */
function getNearestListOffset(total: number, pageLimit: number): number {
  // Keep recovery on a real page boundary when the offset ceiling is not
  // divisible by the requested page size (for example, limit 128).
  return Math.floor(
    Math.min(MAX_LIST_OFFSET, total - 1) / pageLimit,
  ) * pageLimit;
}

export interface ListSnapshotJson {
  id: string;
  timestamp: string;
  platform: string;
  adapter: string;
  label: string | null;
  tags: string[];
  filename: string;
  size: number;
}

export interface ListJsonFilters {
  since: string | null;
  until: string | null;
  platform: string | null;
  adapter: string | null;
  exclude: string[];
  snapshot: string | null;
  tag: string | null;
  label: string | null;
}

export interface ListJsonGuidance {
  action: 'none' | 'next' | 'previous' | 'retry';
  offset: number | null;
  /** One-based page equivalent for callers that use --page. */
  page: number | null;
}

export interface ListJson {
  /** Whether this response includes snapshot records in `entries`. */
  contentIncluded: boolean;
  /** Whether the current page contains at least one matching snapshot. */
  found: boolean;
  total: number;
  shown: number;
  /** Number of matching snapshots after the visible page. */
  remaining: number;
  emptyReason: 'collection' | 'page' | 'snapshot' | null;
  offset: number;
  limit: number;
  pageSize: number;
  page: number;
  totalPages: number;
  /** Last page number that can be opened within the supported offset ceiling. */
  lastPage: number;
  /** Offset for the last page that can be opened within the supported ceiling. */
  lastPageOffset: number | null;
  previousPage: number | null;
  nextPage: number | null;
  /** Maximum supported offset for a list page. */
  maxOffset: number;
  hasPrevious: boolean;
  previousOffset: number | null;
  hasMore: boolean;
  /** Whether the current page is terminal for the supported offset range. */
  isLastPage: boolean;
  nextOffset: number | null;
  suggestedOffset: number | null;
  /** Machine-readable next step for paginated consumers. */
  guidance: ListJsonGuidance;
  oldestFirst: boolean;
  filters: ListJsonFilters;
  entries: ListSnapshotJson[];
}

export type ListJsonSummary = Omit<ListJson, 'entries'>;

function getListEmptyReason(
  shown: number,
  total: number,
  filters: Partial<ListJsonFilters>,
): 'collection' | 'page' | 'snapshot' | null {
  if (shown > 0) return null;
  if (total > 0) return 'page';
  return normalizeOptionalListFilter(filters.snapshot) === null ? 'collection' : 'snapshot';
}

/** Keep legacy snapshot ids stable when older indexes contain whitespace. */
export function normalizeListId(id: string): string {
  return id.trim();
}

/** Keep legacy adapter whitespace out of human and machine-readable output. */
export function normalizeListAdapter(adapter: string): string {
  return adapter.trim();
}

/** Keep legacy platform whitespace out of table and JSON output. */
export function normalizeListPlatform(platform: string): string {
  return platform.trim();
}

/** Keep the JSON formatter's public helper name stable. */
export function normalizeListJsonId(id: string): string {
  return normalizeListId(id);
}

/** Keep JSON tag values stable when older indexes contain whitespace or duplicates. */
export function normalizeListJsonTags(tags?: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of tags ?? []) {
    const trimmed = tag.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      normalized.push(trimmed);
    }
  }
  return normalized;
}

/** Keep JSON labels stable when older indexes contain surrounding whitespace. */
export function normalizeListJsonLabel(label?: string | null): string | null {
  const normalized = label?.trim() ?? '';
  return normalized.length > 0 ? normalized : null;
}

/** Reject passing an ordering flag and its alias together. */
export function validateListOrdering(reverse = false, oldestFirst = false): void {
  if (reverse && oldestFirst) {
    throw new Error('Cannot combine --reverse with --oldest-first; choose one ordering option.');
  }
}

/** Keep JSON filter metadata aligned with the values used by the filter parser. */
export function normalizeListJsonFilters(filters: Partial<ListJsonFilters>): ListJsonFilters {
  return {
    since: normalizeOptionalListFilter(filters.since),
    until: normalizeOptionalListFilter(filters.until),
    platform: normalizeOptionalListFilter(filters.platform)?.toLowerCase() ?? null,
    adapter: normalizeOptionalListFilter(filters.adapter)?.toLowerCase() ?? null,
    // Sort after deduplication so equivalent filter sets serialize identically.
    exclude: [...new Set(
      (filters.exclude ?? [])
        .map((adapter) => adapter.trim().toLowerCase())
        .filter(Boolean),
    )].sort(),
    snapshot: normalizeOptionalListFilter(filters.snapshot),
    // Tag and label matching is case-insensitive, so expose the canonical
    // form that downstream consumers can compare with filtered results.
    tag: normalizeOptionalListFilter(filters.tag)?.toLowerCase() ?? null,
    label: normalizeOptionalListFilter(filters.label)?.toLowerCase() ?? null,
  };
}

function normalizeOptionalListFilter(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? '';
  return normalized.length > 0 ? normalized : null;
}

/** Keep list pagination stable when snapshots share the same timestamp. */
export function sortListEntries(
  snapshots: SnapshotIndexEntry[],
  oldestFirst = false,
): SnapshotIndexEntry[] {
  return [...snapshots].sort((a, b) => {
    const aTime = new Date(a.timestamp).getTime();
    const bTime = new Date(b.timestamp).getTime();
    const aInvalid = Number.isNaN(aTime);
    const bInvalid = Number.isNaN(bTime);
    // Legacy indexes may contain invalid timestamps. Keep those entries after
    // dated snapshots so pagination stays deterministic in either direction.
    if (aInvalid !== bInvalid) return aInvalid ? 1 : -1;
    if (!aInvalid && !bInvalid) {
      const timestampOrder = bTime - aTime;
      if (timestampOrder !== 0) return oldestFirst ? -timestampOrder : timestampOrder;
    }
    // Keep ties deterministic without reversing equal-timestamp records when
    // toggling --oldest-first; only the timestamp direction should change.
    return a.id.localeCompare(b.id);
  });
}

export function formatListJson(
  snapshots: SnapshotIndexEntry[],
  limit = 50,
  offset?: number,
  oldestFirst = false,
  filters: Partial<ListJsonFilters> = {},
): string {
  const pageLimit = normalizeListPageLimit(limit);
  const offsetValue = normalizeListPageOffset(offset);
  const visible = selectListOffsetEntries(
    sortListEntries(snapshots, oldestFirst),
    offsetValue,
  )
    .slice(0, pageLimit);
  const records: ListSnapshotJson[] = visible.map((snapshot) => ({
      id: normalizeListId(snapshot.id),
      timestamp: snapshot.timestamp,
      platform: normalizeListPlatform(snapshot.platform),
      adapter: normalizeListAdapter(snapshot.adapter),
      label: normalizeListJsonLabel(snapshot.label),
      tags: normalizeListJsonTags(snapshot.tags),
      filename: snapshot.filename,
      size: snapshot.size,
    }));
  // An empty collection has no navigable pages, even if a caller supplied a
  // stale offset. Keep the requested offset visible, but do not advertise a
  // previous page that cannot exist.
  const hasPrevious = offsetValue > 0 && snapshots.length > 0;
  const candidateNextOffset = offsetValue + records.length;
  // Keep machine-readable navigation actionable: the CLI rejects offsets
  // above MAX_LIST_OFFSET, so never advertise a next page it cannot open.
  const hasMore = candidateNextOffset < snapshots.length && candidateNextOffset <= MAX_LIST_OFFSET;
  const remaining = Math.max(0, snapshots.length - offsetValue - records.length);
  const emptyReason = getListEmptyReason(records.length, snapshots.length, filters);
  const suggestedOffset = records.length === 0 && snapshots.length > 0
    ? getNearestListOffset(snapshots.length, pageLimit)
    : null;
  const totalPages = Math.ceil(snapshots.length / pageLimit);
  const previousOffset = hasPrevious
    ? records.length === 0 && suggestedOffset !== null
      ? suggestedOffset
      : Math.max(0, offsetValue - pageLimit)
    : null;
  const nextOffset = hasMore ? candidateNextOffset : null;
  const isLastPage = !hasMore;
  const guidance: ListJsonGuidance = records.length === 0 && suggestedOffset !== null
    ? { action: 'retry', offset: suggestedOffset, page: Math.floor(suggestedOffset / pageLimit) + 1 }
    : hasMore && nextOffset !== null
      ? { action: 'next', offset: nextOffset, page: Math.floor(nextOffset / pageLimit) + 1 }
      : hasPrevious && previousOffset !== null
        ? { action: 'previous', offset: previousOffset, page: Math.floor(previousOffset / pageLimit) + 1 }
        : { action: 'none', offset: null, page: null };
  const result: ListJson = {
    contentIncluded: true,
    found: records.length > 0,
    total: snapshots.length,
    shown: records.length,
    remaining,
    emptyReason,
    offset: offsetValue,
    limit: pageLimit,
    pageSize: pageLimit,
    page: Math.floor(offsetValue / pageLimit) + 1,
    totalPages: getListTotalPages(snapshots.length, pageLimit),
    lastPage: getListTotalPages(snapshots.length, pageLimit),
    lastPageOffset: getListLastPageOffset(snapshots.length, pageLimit),
    previousPage: previousOffset === null ? null : Math.floor(previousOffset / pageLimit) + 1,
    nextPage: nextOffset === null ? null : Math.floor(nextOffset / pageLimit) + 1,
    maxOffset: MAX_LIST_OFFSET,
    hasPrevious,
    previousOffset,
    hasMore,
    isLastPage,
    nextOffset,
    suggestedOffset,
    guidance,
    oldestFirst,
    filters: normalizeListJsonFilters(filters),
    entries: records,
  };
  return JSON.stringify(result, null, 2);
}

/** Keep list pagination metadata available without loading snapshot records. */
export function formatListJsonSummary(
  snapshots: SnapshotIndexEntry[],
  limit = 50,
  offset?: number,
  oldestFirst = false,
  filters: Partial<ListJsonFilters> = {},
): string {
  const pageLimit = normalizeListPageLimit(limit);
  const offsetValue = normalizeListPageOffset(offset);
  const visible = selectListOffsetEntries(
    sortListEntries(snapshots, oldestFirst),
    offsetValue,
  ).slice(0, pageLimit);
  const shown = visible.length;
  const suggestedOffset = shown === 0 && snapshots.length > 0
    ? getNearestListOffset(snapshots.length, pageLimit)
    : null;
  // An empty collection has no navigable pages, even if a caller supplied a
  // stale offset. Keep the requested offset visible, but do not advertise a
  // previous page that cannot exist.
  const hasPrevious = offsetValue > 0 && snapshots.length > 0;
  const previousOffset = hasPrevious
    ? shown === 0 && suggestedOffset !== null
      ? suggestedOffset
      : Math.max(0, offsetValue - pageLimit)
    : null;
  const candidateNextOffset = offsetValue + shown;
  // Keep machine-readable navigation actionable: the CLI rejects offsets
  // above MAX_LIST_OFFSET, so never advertise a next page it cannot open.
  const hasMore = candidateNextOffset < snapshots.length && candidateNextOffset <= MAX_LIST_OFFSET;
  const nextOffset = hasMore ? candidateNextOffset : null;
  const isLastPage = !hasMore;
  const guidance: ListJsonGuidance = shown === 0 && suggestedOffset !== null
    ? { action: 'retry', offset: suggestedOffset, page: Math.floor(suggestedOffset / pageLimit) + 1 }
    : hasMore && nextOffset !== null
      ? { action: 'next', offset: nextOffset, page: Math.floor(nextOffset / pageLimit) + 1 }
      : hasPrevious && previousOffset !== null
        ? { action: 'previous', offset: previousOffset, page: Math.floor(previousOffset / pageLimit) + 1 }
        : { action: 'none', offset: null, page: null };
  const summary: ListJsonSummary = {
    contentIncluded: false,
    found: shown > 0,
    total: snapshots.length,
    shown,
    remaining: Math.max(0, snapshots.length - offsetValue - shown),
    emptyReason: getListEmptyReason(shown, snapshots.length, filters),
    offset: offsetValue,
    limit: pageLimit,
    pageSize: pageLimit,
    page: Math.floor(offsetValue / pageLimit) + 1,
    totalPages: getListTotalPages(snapshots.length, pageLimit),
    lastPage: getListTotalPages(snapshots.length, pageLimit),
    lastPageOffset: getListLastPageOffset(snapshots.length, pageLimit),
    previousPage: previousOffset === null ? null : Math.floor(previousOffset / pageLimit) + 1,
    nextPage: nextOffset === null ? null : Math.floor(nextOffset / pageLimit) + 1,
    maxOffset: MAX_LIST_OFFSET,
    hasPrevious,
    previousOffset,
    hasMore,
    isLastPage,
    nextOffset,
    suggestedOffset,
    guidance,
    oldestFirst,
    filters: normalizeListJsonFilters(filters),
  };
  return JSON.stringify(summary, null, 2);
}

export interface ListMissingJson {
  /** Whether this response includes the empty `entries` collection. */
  contentIncluded: true;
  found: false;
  total: 0;
  shown: 0;
  remaining: 0;
  emptyReason: 'collection' | 'snapshot';
  offset: 0;
  limit: 50;
  pageSize: 50;
  page: 1;
  totalPages: 0;
  lastPage: 0;
  lastPageOffset: null;
  previousPage: null;
  nextPage: null;
  maxOffset: 1000;
  hasPrevious: false;
  previousOffset: null;
  hasMore: false;
  isLastPage: true;
  nextOffset: null;
  suggestedOffset: null;
  guidance: ListJsonGuidance;
  oldestFirst: false;
  filters: ListJsonFilters;
  entries: [];
  storage: null;
}

export function formatListMissingJson(
  limit = 50,
  offset = 0,
  oldestFirst = false,
  filters: Partial<ListJsonFilters> = {},
): string {
  const pageLimit = normalizeListPageLimit(limit);
  const pageOffset = normalizeListPageOffset(offset);
  return JSON.stringify(
    {
      found: false,
      contentIncluded: true,
      total: 0,
      shown: 0,
      remaining: 0,
      emptyReason: getListEmptyReason(0, 0, filters),
      offset: pageOffset,
      limit: pageLimit,
      pageSize: pageLimit,
      page: Math.floor(pageOffset / pageLimit) + 1,
      totalPages: 0,
      lastPage: 0,
      lastPageOffset: null,
      previousPage: null,
      nextPage: null,
      maxOffset: MAX_LIST_OFFSET,
      hasPrevious: false,
      previousOffset: null,
      hasMore: false,
      isLastPage: true,
      nextOffset: null,
      suggestedOffset: null,
      guidance: { action: 'none', offset: null, page: null },
      oldestFirst,
      filters: normalizeListJsonFilters(filters),
      entries: [],
      storage: null,
    },
    null,
    2,
  );
}

export function formatListMissingJsonSummary(
  limit = 50,
  offset = 0,
  oldestFirst = false,
  filters: Partial<ListJsonFilters> = {},
): string {
  const pageLimit = normalizeListPageLimit(limit);
  const pageOffset = normalizeListPageOffset(offset);
  return JSON.stringify({
    found: false,
    contentIncluded: false,
    total: 0,
    shown: 0,
    remaining: 0,
    emptyReason: getListEmptyReason(0, 0, filters),
    offset: pageOffset,
    limit: pageLimit,
    pageSize: pageLimit,
    page: Math.floor(pageOffset / pageLimit) + 1,
    totalPages: 0,
    lastPage: 0,
    lastPageOffset: null,
    previousPage: null,
    nextPage: null,
    maxOffset: MAX_LIST_OFFSET,
    hasPrevious: false,
    previousOffset: null,
    hasMore: false,
    isLastPage: true,
    nextOffset: null,
    suggestedOffset: null,
    guidance: { action: 'none', offset: null, page: null },
    oldestFirst,
    filters: normalizeListJsonFilters(filters),
  } satisfies ListJsonSummary, null, 2);
}

/** Parse a snapshot-list limit without turning user input errors into empty output. */
export function parseListLimit(value: string | undefined, optionName = '--limit'): number {
  if (value === undefined) return 50;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${optionName} value "${value}". Expected a positive integer up to ${MAX_LIST_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIST_LIMIT) {
    throw new Error(
      `Invalid ${optionName} value "${value}". Expected a positive integer up to ${MAX_LIST_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveListLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return pageSizeValue !== undefined
    ? parseListLimit(pageSizeValue, '--page-size')
    : parseListLimit(limitValue);
}

/** Parse list --offset without turning user input errors into an unbounded skip. */
export function parseListOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LIST_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_LIST_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LIST_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse list --page as a one-based page number before converting it to an offset. */
export function parseListPage(value: string | undefined): number | undefined {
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

/** Resolve page-oriented input while keeping offset validation in one place. */
export function resolveListOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number,
): number {
  if (offsetValue !== undefined && pageValue !== undefined) {
    throw new Error('Cannot combine --page with --offset.');
  }
  if (pageValue === undefined) return parseListOffset(offsetValue) ?? 0;

  const page = parseListPage(pageValue)!;
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset) || offset > MAX_LIST_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". Page ${page} exceeds the supported offset ceiling of ${MAX_LIST_OFFSET} for --limit ${limit}.`,
    );
  }
  return parseListOffset(String(offset))!;
}

/** Skip the first N snapshots when list --offset is set. */
export function selectListOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Explain how to recover when a stale list offset skips past every match. */
export function formatListEmptyState(
  matchingCount: number,
  offset: number,
  limit = 50,
): string {
  if (matchingCount === 0) {
    return 'No snapshots found matching the criteria. Try adjusting the filters.';
  }

  const pageLimit = normalizeListPageLimit(limit);
  const suggestedOffset = getNearestListOffset(matchingCount, pageLimit);
  const suggestedPage = Math.floor(suggestedOffset / pageLimit) + 1;
  return `No snapshots shown: offset ${offset} skips past ${matchingCount} matching ${
    matchingCount === 1 ? 'snapshot' : 'snapshots'
  }. Try --page ${suggestedPage} --limit ${pageLimit} ` +
    `or --offset ${suggestedOffset} to open the nearest available page.`;
}

/** Describe the visible list page without treating an offset as part of the limit. */
export function formatListPageSummary(total: number, shown: number, offset = 0, limit = 50): string {
  const pageLimit = normalizeListPageLimit(limit);
  if (total === 0) return '(no snapshots found after filters)';

  const pageEnd = Math.min(offset + pageLimit, total);
  if (shown === 0 && total > 0 && offset >= total) {
    const suggestedOffset = getNearestListOffset(total, pageLimit);
    const suggestedPage = Math.floor(suggestedOffset / pageLimit) + 1;
    return `(no snapshots shown: offset ${offset} skips past ${total} after filters; ` +
      `try --page ${suggestedPage} --limit ${pageLimit} or --offset ${suggestedOffset} ` +
      'to open the nearest available page)';
  }
  if (offset === 0 && pageEnd === total) return `(showing ${shown} of ${total} after filters)`;

  const remaining = Math.max(0, total - offset - shown);
  const page = Math.floor(offset / pageLimit) + 1;
  const lastPage = getListTotalPages(total, pageLimit);
  const hints = [
    `page ${page} of ${lastPage}`,
    `${remaining} remaining`,
    `offset ${offset}`,
    `limit ${pageLimit}`,
  ];
  const nextOffset = offset + shown;
  if (pageEnd < total && nextOffset <= MAX_LIST_OFFSET) {
    hints.push(`next offset ${nextOffset}`);
  } else if (pageEnd < total) {
    // Tell users why there is no normal continuation when the CLI's offset
    // ceiling is reached, and point them at the last page they can open.
    hints.push(
      `last page-aligned offset ${getNearestListOffset(total, pageLimit)} (max offset ${MAX_LIST_OFFSET})`,
    );
  }
  if (offset > 0) hints.push(`previous offset ${Math.max(0, offset - pageLimit)}`);
  return `(showing ${shown} of ${total} after filters; ${hints.join('; ')})`;
}

/** Show pagination details only when the caller paged or another page exists. */
export function shouldShowListPageSummary(
  offsetWasProvided: boolean,
  total: number,
  limit: number,
  limitWasProvided = false,
): boolean {
  return offsetWasProvided || limitWasProvided || total > normalizeListPageLimit(limit);
}

/** Pad the visible label text before applying terminal styling to placeholders. */
export function formatListLabelCell(label: string | null, width: number): string {
  if (label !== null) return label.trim().padEnd(width);
  return chalk.dim('—'.padEnd(width));
}

/** Keep legacy label whitespace out of machine-readable list output too. */
export function normalizeListLabel(label: string | null | undefined): string | null {
  if (label === undefined || label === null || label.trim().length === 0) return null;
  return label.trim();
}

/** Render tags compactly in the table while keeping legacy whitespace out. */
export function formatListTags(tags: string[] | undefined): string {
  const normalized = normalizeListJsonTags(tags);
  return normalized.length > 0 ? normalized.join(', ') : '—';
}

/** Size the label column from the text users actually see. */
export function getListLabelWidth(snapshots: SnapshotIndexEntry[]): number {
  return Math.max(5, ...snapshots.map((snapshot) => normalizeListLabel(snapshot.label)?.length ?? 0));
}

/** Parse list --since without treating invalid dates as an empty snapshot list. */
export function parseListSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  // Date-only input is a human-facing calendar boundary. Validate the
  // calendar date before parsing so JavaScript cannot silently normalize an
  // impossible date such as 2026-02-30 into a later day. Apply the same
  // protection to timestamps, whose calendar prefix is normalized too.
  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  let ms: number;
  if (dateOnly) {
    ms = isValidListCalendarDate(normalized)
      ? new Date(`${normalized}T00:00:00.000Z`).getTime()
      : Number.NaN;
  } else {
    ms = hasInvalidListCalendarDate(normalized) ? Number.NaN : new Date(normalized).getTime();
  }
  if (Number.isNaN(ms)) throw new Error(`Invalid --since value "${value}". Expected an ISO 8601 date.`);
  return ms;
}

/** Parse list --until without treating invalid dates as an empty snapshot list. */
export function parseListUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  // Date-only input is a human-facing calendar boundary. Treat it as the
  // end of that UTC day so `--until 2026-10-12` includes that day's snapshots.
  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  let ms: number;
  if (dateOnly) {
    ms = isValidListCalendarDate(normalized)
      ? new Date(`${normalized}T23:59:59.999Z`).getTime()
      : Number.NaN;
  } else {
    ms = hasInvalidListCalendarDate(normalized) ? Number.NaN : new Date(normalized).getTime();
  }
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Reject timestamps whose ISO calendar prefix would otherwise be normalized. */
function hasInvalidListCalendarDate(value: string): boolean {
  const datePrefix = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(value);
  return datePrefix !== null && !isValidListCalendarDate(datePrefix[0].slice(0, 10));
}

function isValidListCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;

  const daysInMonth = [31, isLeapListYear(year) ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

function isLeapListYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Reject an inverted date window before it silently produces an empty result. */
export function validateListDateRange(since?: string, until?: string): void {
  const sinceMs = parseListSince(since);
  const untilMs = parseListUntil(until);

  if (sinceMs !== undefined && untilMs !== undefined && sinceMs > untilMs) {
    throw new Error(
      `Invalid list date range: --since (${since}) must be on or before --until (${until}).`,
    );
  }
}

/** Parse list --adapter without treating unknown ids as an empty snapshot list. */
export function parseListAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((LIST_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${LIST_ADAPTER_LIST}.`,
  );
}

/** Parse list --platform without treating blank or comma-separated values as an empty result. */
export function parseListPlatform(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const platform = value.trim().toLowerCase();
  if (platform.length === 0 || platform.includes(',') || /\s/.test(platform)) {
    throw new Error(
      `Invalid --platform value "${value}". Expected a single non-empty platform id.`,
    );
  }

  return platform;
}

/** Parse list --exclude without treating unknown ids as an empty snapshot list. */
export function parseListExclude(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const adapters = value
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (
    adapters.length === 0 ||
    adapters.some((adapter) => !(LIST_ADAPTERS as readonly string[]).includes(adapter))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${LIST_ADAPTER_LIST}.`,
    );
  }

  return [...new Set(adapters)];
}

/** Parse list --snapshot without treating blank ids as an empty snapshot list. */
export function parseListSnapshot(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const snapshot = value.trim();
  if (snapshot.length === 0 || snapshot.includes(',') || /\s/.test(snapshot)) {
    throw new Error(
      `Invalid --snapshot value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return snapshot;
}

/** Parse list --tag without treating blank or comma-separated values as an empty snapshot list. */
export function parseListTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  return tag;
}

/** Parse list --label without treating blank or comma-separated values as an empty snapshot list. */
export function parseListLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  return label;
}

export async function listCommand(options: ListOptions): Promise<void> {
  validateListOrdering(options.reverse === true, options.oldestFirst === true);
  validateListDateRange(options.since, options.until);
  parseListAdapter(options.adapter);
  parseListPlatform(options.platform);
  parseListExclude(options.exclude);
  parseListSnapshot(options.snapshot);
  parseListTag(options.tag);
  parseListLabel(options.label);
  const limit = resolveListLimit(options.limit, options.pageSize);
  const offset = resolveListOffset(options.offset, options.page, limit);
  const oldestFirst = Boolean(options.oldestFirst || options.reverse);
  const filters = {
    since: options.since,
    until: options.until,
    platform: options.platform,
    adapter: options.adapter,
    exclude: options.exclude ? parseListExclude(options.exclude) : undefined,
    snapshot: options.snapshot,
    tag: options.tag,
    label: options.label,
  };

  const outputFormat = resolveListFormat(options.format, options.json === true, options.jsonSummary === true);
  const jsonOutput = outputFormat !== 'table';
  if (!jsonOutput) {
    console.log();
  }

  if (!isInitialized()) {
    if (jsonOutput) {
      console.log(outputFormat === 'json-summary'
        ? formatListMissingJsonSummary(limit, offset, oldestFirst, filters)
        : formatListMissingJson(limit, offset, oldestFirst, filters));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const config = await loadConfig();
  const index = await loadIndex();

  const filtered = applyListFilters(index.snapshots, options);

  if (jsonOutput) {
    console.log(
      outputFormat === 'json-summary'
        ? formatListJsonSummary(filtered, limit, offset, oldestFirst, {
          ...filters,
        })
        : formatListJson(filtered, limit, offset, oldestFirst, {
        ...filters,
        }),
    );
    return;
  }

  console.log(chalk.bold('📋 Snapshots'));
  console.log(chalk.dim(`   Storage: ${config.storage.type}`));
  console.log();

  if (index.snapshots.length === 0) {
    if (hasListFilters(options)) {
      console.log(chalk.dim('  No snapshots match those filters.'));
      console.log();
      return;
    }
    console.log(chalk.dim('  No snapshots yet. Create one with:'));
    console.log();
    console.log(`    ${chalk.cyan('savestate snapshot')}`);
    console.log();
    return;
  }

  if (filtered.length === 0) {
    console.log(chalk.dim('  No snapshots match those filters.'));
    console.log();
    return;
  }

  if (offset !== undefined && offset >= filtered.length) {
    console.log(chalk.dim(`  ${formatListEmptyState(filtered.length, offset, limit)}`));
    console.log();
    return;
  }

  // Sort by timestamp, then skip/limit.
  const sorted = selectListOffsetEntries(
    sortListEntries(filtered, oldestFirst),
    offset,
  ).slice(0, limit);

  // Calculate column widths
  const idWidth = Math.max(10, ...sorted.map((s) => normalizeListId(s.id).length));
  const dateWidth = 20;
  const platformWidth = Math.max(8, ...sorted.map((s) => normalizeListPlatform(s.platform).length));
  const adapterWidth = Math.max(7, ...sorted.map((s) => normalizeListAdapter(s.adapter).length));
  const labelWidth = getListLabelWidth(sorted);
  const tagsWidth = Math.max(4, ...sorted.map((s) => formatListTags(s.tags).length));
  const sizeWidth = 10;

  // Header
  const header = [
    'ID'.padEnd(idWidth),
    'Date'.padEnd(dateWidth),
    'Platform'.padEnd(platformWidth),
    'Adapter'.padEnd(adapterWidth),
    'Label'.padEnd(labelWidth),
    'Tags'.padEnd(tagsWidth),
    'Size'.padStart(sizeWidth),
  ].join('  ');

  console.log(chalk.dim(`  ${header}`));
  console.log(chalk.dim(`  ${'─'.repeat(header.length)}`));

  // Rows
  for (const s of sorted) {
    const date = formatListDate(s.timestamp);
    const label = formatListLabelCell(normalizeListLabel(s.label), labelWidth);
    const tags = formatListTags(s.tags).padEnd(tagsWidth);
    const size = formatBytes(s.size);

    const row = [
      chalk.cyan(normalizeListId(s.id).padEnd(idWidth)),
      date.padEnd(dateWidth),
      normalizeListPlatform(s.platform).padEnd(platformWidth),
      normalizeListAdapter(s.adapter).padEnd(adapterWidth),
      label,
      tags,
      size.padStart(sizeWidth),
    ].join('  ');

    console.log(`  ${row}`);
  }

  console.log();
  console.log(chalk.dim(`  ${sorted.length} snapshot${sorted.length !== 1 ? 's' : ''}`));
  if (shouldShowListPageSummary(
    options.offset !== undefined,
    filtered.length,
    limit,
    options.limit !== undefined || options.pageSize !== undefined,
  )) {
    console.log(chalk.dim(`  ${formatListPageSummary(filtered.length, sorted.length, offset, limit)}`));
  } else if (filtered.length !== index.snapshots.length) {
    console.log(chalk.dim(`  (filtered from ${index.snapshots.length} total)`));
  }
  console.log();
}

/** Keep an empty initialized store from implying that filters were ignored. */
export function hasListFilters(options: ListOptions): boolean {
  return [
    options.since,
    options.until,
    options.platform,
    options.adapter,
    options.exclude,
    options.snapshot,
    options.tag,
    options.label,
  ].some((value) => value !== undefined);
}

export function applyListFilters(
  snapshots: SnapshotIndexEntry[],
  options: { since?: string; until?: string; platform?: string; adapter?: string; exclude?: string; snapshot?: string; tag?: string; label?: string },
): SnapshotIndexEntry[] {
  validateListDateRange(options.since, options.until);
  const since = parseListSince(options.since);
  const until = parseListUntil(options.until);
  const adapter = parseListAdapter(options.adapter);
  const platform = parseListPlatform(options.platform);
  const exclude = parseListExclude(options.exclude);
  const snapshotId = parseListSnapshot(options.snapshot);
  const tag = parseListTag(options.tag);
  const label = parseListLabel(options.label);

  return snapshots.filter((s) => {
    const ts = new Date(s.timestamp).getTime();
    // An invalid legacy timestamp cannot be placed inside a requested date
    // range. Keep it visible for unfiltered listings, but exclude it when a
    // date boundary is active instead of letting NaN comparisons pass.
    if ((since !== undefined || until !== undefined) && Number.isNaN(ts)) return false;
    if (since !== undefined && ts < since) return false;
    if (until !== undefined && ts > until) return false;
    // Indexes created by older adapters may preserve casing or whitespace.
    // Match adapter filters the same way as platform filters so normalized
    // CLI input remains useful across those legacy entries.
    if (adapter && s.adapter.trim().toLowerCase() !== adapter) return false;
    if (platform && s.platform.trim().toLowerCase() !== platform) return false;
    if (exclude !== undefined && exclude.includes(s.adapter.trim().toLowerCase())) return false;
    // Indexes created by older adapters may preserve surrounding whitespace in
    // IDs. Match the normalized CLI value against the normalized index value.
    if (snapshotId !== undefined && s.id.trim() !== snapshotId) return false;
    if (
      tag &&
      !(s.tags ?? []).some((value) => value.trim().toLowerCase() === tag.toLowerCase())
    ) return false;
    if (label !== undefined && s.label?.trim().toLowerCase() !== label.toLowerCase()) return false;
    return true;
  });
}

function parseDateOrThrow(input: string, flag: string): number {
  const ms = new Date(input).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid date for ${flag}: ${input} (use ISO format like 2026-04-01)`);
  }
  return ms;
}

export function formatListDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
