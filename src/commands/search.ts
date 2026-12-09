/**
 * savestate search <query> — Search across snapshots
 */

import chalk from 'chalk';
import ora from 'ora';
import { isInitialized, loadConfig } from '../config.js';
import { findEntry, loadIndex } from '../index-file.js';
import { searchSnapshotsPage } from '../search.js';
import { getPassphrase } from '../passphrase.js';
import { listAdapters } from '../adapters/registry.js';
import type { SearchResult } from '../types.js';

interface SearchOptions {
  format?: string;
  type?: string;
  exclude?: string;
  since?: string;
  until?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  snapshot?: string;
  adapter?: string;
  tag?: string;
  label?: string;
  json?: boolean;
  jsonSummary?: boolean;
}

const SEARCH_TYPES = ['memory', 'conversation', 'identity', 'knowledge'] as const;
type SearchType = (typeof SEARCH_TYPES)[number];
const VALID_TYPES = new Set<string>(SEARCH_TYPES);
const MAX_SEARCH_LIMIT = 1000;
const MAX_SEARCH_OFFSET = 1000;
const SEARCH_TYPE_LIST = SEARCH_TYPES.join(', ');
// Date parsing is intentionally stricter than `new Date`, which accepts
// implementation-dependent locale strings despite the CLI contract promising
// ISO 8601 input.
const ISO_SEARCH_DATE_PREFIX = /^\d{4}-\d{2}-\d{2}(?:$|T)/;
// Keep search validation aligned with the adapters that can actually create
// snapshots. Resolve this at validation time so runtime registrations are not
// hidden by a list captured during module initialization.
function getSearchAdapters(): string[] {
  return listAdapters();
}

export function formatSearchResultsJson(results: SearchResult[]): string {
  return JSON.stringify(results, null, 2);
}

export interface SearchSummaryPagination {
  total: number | null;
  remaining: number | null;
  offset: number;
  limit: number;
  maxOffset: number;
  pageSize: number;
  page: number;
  totalPages: number | null;
  /** Last page number that can be opened within the supported offset ceiling. */
  lastPage: number | null;
  /** Offset for the last reachable page, or null when no total is known/available. */
  lastPageOffset: number | null;
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  hasMore: boolean;
  /** True when the current page has no supported continuation. */
  isLastPage: boolean;
  nextOffset: number | null;
  /** One-based page number for the next reachable page, when available. */
  nextPage: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  /** One-based page number for the previous reachable page, when available. */
  previousPage: number | null;
  guidance: {
    action: 'none' | 'next' | 'previous' | 'retry';
    offset: number | null;
    /** One-based page equivalent when the recommended offset is page-addressable. */
    page: number | null;
  };
}

export interface SearchSummaryFilters {
  type: SearchType[] | null;
  exclude: SearchType[] | null;
  since: string | null;
  until: string | null;
  snapshot: string | null;
  adapter: string | null;
  tag: string | null;
  label: string | null;
}

export interface SearchSummaryJson {
  found: boolean;
  query: string;
  filters: SearchSummaryFilters;
  results: SearchResult[];
  pagination: SearchSummaryPagination;
}

function suggestedSearchOffset(offset: number, limit: number, total: number | null): number | null {
  if (offset <= 0) return null;
  const previousOffset = Math.max(0, offset - limit);
  // An empty known collection has no useful intermediate page. Send callers
  // straight to the first page instead of making them walk back pointlessly.
  if (total === 0) return 0;
  if (total === null || total < 0) return previousOffset;

  // When the total is known, skip directly to the last reachable page rather
  // than making callers walk back through several empty pages.
  const lastPageOffset = Math.floor((total - 1) / limit) * limit;
  return Math.min(previousOffset, lastPageOffset);
}

/** Return a page number only when `--page` can address the exact offset. */
function pageNumberForOffset(offset: number, limit: number): number | null {
  return offset % limit === 0 ? Math.floor(offset / limit) + 1 : null;
}

/** Keep human hints offset-compatible while exposing page navigation when exact. */
function formatSearchContinuation(offset: number, limit: number): string {
  const page = pageNumberForOffset(offset, limit);
  return page === null
    ? `--offset ${offset} --limit ${limit}`
    : `--offset ${offset} --limit ${limit} (or --page ${page} --page-size ${limit})`;
}

/** Keep both JSON modes free of interactive banners and progress output. */
export function isSearchJsonOutput(
  options: Pick<SearchOptions, 'format' | 'json' | 'jsonSummary'>,
): boolean {
  return options.format === 'json' || options.format === 'json-summary'
    || options.json === true || options.jsonSummary === true;
}

/** Keep query metadata stable across every JSON response envelope. */
function normalizeSearchQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ');
}

const SEARCH_FORMATS = ['table', 'json', 'json-summary'] as const;
type SearchFormat = (typeof SEARCH_FORMATS)[number];

export function parseSearchFormat(value: string | undefined): SearchFormat | undefined {
  if (value === undefined) return undefined;
  const format = value.trim().toLowerCase();
  if (format === 'pretty' || format === 'text' || format === 'human') return 'table';
  if (format === 'summary') return 'json-summary';
  if ((SEARCH_FORMATS as readonly string[]).includes(format)) return format as SearchFormat;
  throw new Error(
    `Invalid --format value "${value}". Expected one of table, pretty, text, human, json, json-summary, or summary.`,
  );
}

export function resolveSearchFormat(
  formatValue: string | undefined,
  json = false,
  jsonSummary = false,
): SearchFormat {
  const format = parseSearchFormat(formatValue);
  if (json && jsonSummary) {
    throw new Error('Cannot combine --json with --json-summary; choose one output mode.');
  }
  const legacyFormat = jsonSummary ? 'json-summary' : json ? 'json' : undefined;
  if (format !== undefined && legacyFormat !== undefined && format !== legacyFormat) {
    throw new Error(`Cannot combine --format ${format} with legacy JSON output flags.`);
  }
  return format ?? legacyFormat ?? 'table';
}

/** Keep interactive search output explicit about both inclusion and exclusion filters. */
export function formatSearchFilterHints(
  types: SearchType[] | undefined,
  excludedTypes: SearchType[] | undefined,
): string[] {
  const hints: string[] = [];
  const filter = formatSearchTypeFilter(types);
  if (filter) hints.push(`Filter: ${filter}`);
  if (excludedTypes?.length) hints.push(`Exclude: ${excludedTypes.join(', ')}`);
  return hints;
}

/** Make an empty effective type filter actionable in interactive output. */
export function formatSearchExcludedHint(): string {
  return 'No matches found: all search types are excluded. Remove --exclude filters or choose a non-excluded type with --type.';
}

function normalizeSearchSummaryFilters(
  filters?: Partial<SearchSummaryFilters>,
): SearchSummaryFilters {
  const normalizeTypes = (values: SearchType[] | null | undefined): SearchType[] | null => {
    if (values == null) return null;
    const normalized = [...new Set(values.map((value) => value.trim().toLowerCase() as SearchType))];
    // Keep equivalent summaries stable when callers provide filters in a different order.
    return normalized.sort((left, right) => SEARCH_TYPES.indexOf(left) - SEARCH_TYPES.indexOf(right));
  };
  const normalizeText = (value: string | null | undefined): string | null => {
    const normalized = value?.trim();
    return normalized ? normalized : null;
  };
  const normalizeDate = (
    value: string | null | undefined,
    parse: (value: string) => number | undefined,
  ): string | null => {
    const normalized = normalizeText(value);
    if (!normalized) return null;

    // Summary metadata should be stable across equivalent CLI spellings. Keep
    // invalid direct formatter inputs readable; the command validates them
    // before a summary is emitted.
    try {
      const timestamp = parse(normalized);
      return timestamp === undefined ? normalized : new Date(timestamp).toISOString();
    } catch {
      return normalized;
    }
  };

  return {
    type: normalizeTypes(filters?.type),
    exclude: normalizeTypes(filters?.exclude),
    since: normalizeDate(filters?.since, parseSearchSince),
    until: normalizeDate(filters?.until, parseSearchUntil),
    snapshot: normalizeText(filters?.snapshot),
    adapter: normalizeText(filters?.adapter)?.toLowerCase() ?? null,
    // Snapshot tag and label matching is case-insensitive, so summaries should
    // expose the canonical form used by scripts rather than raw CLI casing.
    tag: normalizeText(filters?.tag)?.toLowerCase() ?? null,
    label: normalizeText(filters?.label)?.toLowerCase() ?? null,
  };
}

/** Keep paginated search navigation machine-readable without changing --json arrays. */
export function formatSearchResultsSummaryJson(input: {
  query: string;
  results: SearchResult[];
  offset?: number;
  limit?: number;
  total?: number;
  hasMore?: boolean;
  filters?: Partial<SearchSummaryFilters>;
}): string {
  const offset = input.offset ?? 0;
  const limit = input.limit ?? 20;
  const shown = input.results.length;
  const total = input.total ?? null;
  const remaining = total === null ? null : Math.max(0, total - offset - shown);
  const pageSize = limit;
  const page = Math.floor(offset / limit) + 1;
  // Search offsets are intentionally bounded, so do not advertise pages that
  // callers cannot reach through the CLI or search API.
  const lastReachablePage = Math.floor(MAX_SEARCH_OFFSET / limit) + 1;
  const totalPages = total === null
    ? null
    : total === 0
      ? 0
      : Math.min(Math.ceil(total / limit), lastReachablePage);
  const lastPage = totalPages;
  const lastPageOffset = lastPage === null || lastPage === 0
    ? null
    : (lastPage - 1) * limit;
  const hasMore = (input.hasMore ?? (
    total !== null
      ? offset < MAX_SEARCH_OFFSET && offset + shown < total
      : shown === limit && offset < MAX_SEARCH_OFFSET
  )) && shown > 0 && offset < MAX_SEARCH_OFFSET && offset + shown <= MAX_SEARCH_OFFSET
    && (total === null || offset + shown < total);
  const suggestedOffset = shown === 0
    ? suggestedSearchOffset(offset, limit, total)
    : null;
  const nextOffset = hasMore ? Math.min(MAX_SEARCH_OFFSET, offset + shown) : null;
  const previousOffset = offset > 0 ? Math.max(0, offset - limit) : null;
  const nextPage = nextOffset === null ? null : pageNumberForOffset(nextOffset, limit);
  const previousPage = previousOffset === null ? null : pageNumberForOffset(previousOffset, limit);
  const guidance = shown === 0 && suggestedOffset !== null
    ? {
      action: 'retry' as const,
      offset: suggestedOffset,
      page: pageNumberForOffset(suggestedOffset, limit),
    }
    : hasMore && nextOffset !== null
      ? {
        action: 'next' as const,
        offset: nextOffset,
        page: pageNumberForOffset(nextOffset, limit),
      }
      : previousOffset !== null
        ? {
          action: 'previous' as const,
          offset: previousOffset,
          page: pageNumberForOffset(previousOffset, limit),
        }
        : { action: 'none' as const, offset: null, page: null };
  return JSON.stringify(
    {
      found: shown > 0,
      // Match the CLI parser so direct formatter callers get the same stable
      // query metadata as `savestate search`.
      query: normalizeSearchQuery(input.query),
      filters: normalizeSearchSummaryFilters(input.filters),
      results: input.results,
      pagination: {
        total,
        remaining,
        offset,
        limit,
        maxOffset: MAX_SEARCH_OFFSET,
        pageSize,
        page,
        totalPages,
        lastPage,
        lastPageOffset,
        shown,
        emptyReason: shown === 0 ? (offset > 0 ? 'page' : 'collection') : null,
        suggestedOffset,
        hasMore,
        isLastPage: !hasMore,
        nextOffset,
        nextPage,
        hasPrevious: offset > 0,
        previousOffset,
        previousPage,
        guidance,
      },
    } satisfies SearchSummaryJson,
    null,
    2,
  );
}

/** Explain how to continue or recover from a paginated interactive search. */
export function formatSearchPageHint(
  shown: number,
  offset = 0,
  limit = 20,
  hasMore?: boolean,
  total?: number,
): string | undefined {
  if (shown === 0 && offset > 0) {
    const suggestedOffset = suggestedSearchOffset(offset, limit, total ?? null);
    const continuation = formatSearchContinuation(suggestedOffset ?? Math.max(0, offset - limit), limit);
    return `No matches found at offset ${offset}. Try ${continuation}.`;
  }
  if (shown === 0) {
    return 'No matches found. Try a broader query, widen the date range, or remove filters.';
  }
  const more = hasMore ?? shown === limit;
  if (shown > 0 && more) {
    if (offset >= MAX_SEARCH_OFFSET) {
      return `Reached maximum searchable offset ${MAX_SEARCH_OFFSET}; no later page is available. Try ${formatSearchContinuation(Math.max(0, offset - limit), limit)} for the previous page.`;
    }

    const nextOffset = offset + shown;
    if (nextOffset >= MAX_SEARCH_OFFSET) {
      return `More matches may be available; try ${formatSearchContinuation(MAX_SEARCH_OFFSET, limit)} (maximum).`;
    }

    return `More matches may be available; try ${formatSearchContinuation(nextOffset, limit)}.`;
  }
  if (shown > 0 && offset >= MAX_SEARCH_OFFSET) {
    return `Reached maximum searchable offset ${MAX_SEARCH_OFFSET}; no later page is available. Try ${formatSearchContinuation(Math.max(0, offset - limit), limit)} for the previous page.`;
  }
  if (offset > 0 && shown > 0) {
    return `Showing ${shown} matches at offset ${offset}; no later page is available. Try ${formatSearchContinuation(Math.max(0, offset - limit), limit)} for the previous page.`;
  }
  return undefined;
}

/** Keep interactive pagination readable without changing the JSON contract. */
export function formatSearchPageLabel(offset: number, limit: number): string {
  return `Page ${Math.floor(offset / limit) + 1} (page size ${limit})`;
}

export interface SearchMissingJson {
  found: false;
  query: string;
  snapshot: string;
  count: 0;
}

export interface SearchMissingSummaryJson {
  found: false;
  query: string;
  snapshot: string | null;
  filters: SearchSummaryFilters;
  results: SearchResult[];
  pagination: SearchSummaryPagination;
}

export function formatSearchMissingJson(query: string, snapshot: string): string {
  return JSON.stringify(
    {
      found: false,
      query: normalizeSearchQuery(query),
      snapshot: snapshot.trim(),
      count: 0,
    },
    null,
    2,
  );
}

export function formatSearchMissingSummaryJson(
  query: string,
  snapshot: string,
  offset = 0,
  limit = 20,
  filters?: Partial<SearchSummaryFilters>,
): string {
  const normalizedSnapshot = snapshot.trim();
  const suggestedOffset = suggestedSearchOffset(offset, limit, 0);
  return JSON.stringify(
    {
      found: false,
      // Keep missing summaries aligned with result summaries for direct
      // formatter callers, not only with the already-trimmed CLI query.
      query: normalizeSearchQuery(query),
      // Match the normalized filter shape when no snapshot was requested.
      snapshot: normalizedSnapshot || null,
      filters: normalizeSearchSummaryFilters({
        ...filters,
        // The missing snapshot argument is the source of truth for both
        // summary fields, even when direct callers pass stale filter data.
        snapshot: normalizedSnapshot,
      }),
      results: [],
      pagination: {
        total: 0,
        remaining: 0,
        offset,
        limit,
        maxOffset: MAX_SEARCH_OFFSET,
        pageSize: limit,
        page: Math.floor(offset / limit) + 1,
        totalPages: 0,
        lastPage: 0,
        lastPageOffset: null,
        shown: 0,
        emptyReason: offset > 0 ? 'page' : 'collection',
        suggestedOffset,
        hasMore: false,
        isLastPage: true,
        nextOffset: null,
        nextPage: null,
        hasPrevious: offset > 0,
        previousOffset: offset > 0 ? Math.max(0, offset - limit) : null,
        previousPage: offset > 0 ? Math.floor(Math.max(0, offset - limit) / limit) + 1 : null,
        guidance: suggestedOffset !== null
          ? {
            action: 'retry',
            offset: suggestedOffset,
            page: pageNumberForOffset(suggestedOffset, limit),
          }
          : { action: 'none', offset: null, page: null },
      },
    } satisfies SearchMissingSummaryJson,
    null,
    2,
  );
}

/** Parse a search result limit without turning user input errors into empty output. */
export function parseSearchLimit(value: string | undefined, optionName = '--limit'): number {
  if (value === undefined) return 20;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${optionName} value "${value}". Expected a positive integer up to ${MAX_SEARCH_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
    throw new Error(
      `Invalid ${optionName} value "${value}". Expected a positive integer up to ${MAX_SEARCH_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias while rejecting ambiguous limits. */
export function resolveSearchLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue !== undefined
    ? parseSearchLimit(pageSizeValue, '--page-size')
    : parseSearchLimit(limitValue);
}

/** Parse search --offset without turning user input errors into an unbounded skip. */
export function parseSearchOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SEARCH_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_SEARCH_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SEARCH_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse search --page as a 1-based page number. */
export function parseSearchPage(value: string | undefined): number | undefined {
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

/** Resolve a 1-based page into the bounded offset contract. */
export function resolveSearchOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number,
): number | undefined {
  const offset = parseSearchOffset(offsetValue);
  const page = parseSearchPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_SEARCH_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_SEARCH_OFFSET}.`,
    );
  }
  return resolved;
}

/** Parse search --type without silently dropping unknown filters or exiting the process. */
export function parseSearchType(
  value: string | undefined,
): SearchType[] | undefined {
  if (value === undefined) return undefined;

  const types = value
    .split(',')
    .map((token) => token.trim().toLowerCase());

  const uniqueTypes = [...new Set(types)];

  if (
    uniqueTypes.length === 0 ||
    uniqueTypes.some((token) => token.length === 0 || !VALID_TYPES.has(token))
  ) {
    throw new Error(
      `Invalid --type value "${value}". Expected one or more of: ${SEARCH_TYPE_LIST}.`,
    );
  }

  return uniqueTypes as SearchType[];
}

/** Parse search --exclude without silently skipping unknown types. */
export function parseSearchExclude(
  value: string | undefined,
): SearchType[] | undefined {
  if (value === undefined) return undefined;

  const types = value
    .split(',')
    .map((token) => token.trim().toLowerCase());

  const uniqueTypes = [...new Set(types)];

  if (
    uniqueTypes.length === 0 ||
    uniqueTypes.some((token) => token.length === 0 || !VALID_TYPES.has(token))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${SEARCH_TYPE_LIST}.`,
    );
  }

  return uniqueTypes as SearchType[];
}

/** Resolve search --type/--exclude into the types that will be queried. */
export function resolveSearchType(
  options: Pick<SearchOptions, 'type' | 'exclude'>,
): SearchType[] | undefined {
  const include = parseSearchType(options.type);
  const exclude = parseSearchExclude(options.exclude);
  return exclude
    ? (include ?? [...SEARCH_TYPES]).filter((type) => !exclude.includes(type))
    : include;
}

/** Keep interactive filter output explicit when exclusions remove every type. */
export function formatSearchTypeFilter(types: SearchType[] | undefined): string | undefined {
  if (types === undefined) return undefined;
  return types.length > 0 ? types.join(', ') : 'none';
}

/** Parse search --snapshot without treating blank ids as a missing snapshot. */
export function parseSearchSnapshot(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const snapshot = value.trim();
  if (snapshot.length === 0 || snapshot.includes(',') || /\s/.test(snapshot)) {
    throw new Error(
      `Invalid --snapshot value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return snapshot;
}

/** Parse search --adapter without treating unknown ids as an empty result set. */
export function parseSearchAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  const searchAdapters = getSearchAdapters();
  if (searchAdapters.includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${searchAdapters.join(', ')}.`,
  );
}

/** Match adapter metadata consistently for both catalog and explicit snapshot searches. */
export function matchesSearchAdapter(
  entryAdapter: string | undefined,
  adapter: string,
): boolean {
  return entryAdapter?.trim().toLowerCase() === adapter.trim().toLowerCase();
}

/** Parse search --since without treating invalid dates as an empty result set. */
export function parseSearchSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  // Date parsing normalizes impossible calendar dates (for example,
  // 2026-02-30) instead of rejecting them. Validate date-only input before
  // converting it so --since agrees with --until.
  const normalized = value.trim();
  if (!ISO_SEARCH_DATE_PREFIX.test(normalized)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  let ms: number;
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    const startOfDay = new Date(`${normalized}T00:00:00.000Z`);
    const isValidCalendarDate =
      startOfDay.getUTCFullYear() === Number(year) &&
      startOfDay.getUTCMonth() + 1 === Number(month) &&
      startOfDay.getUTCDate() === Number(day);
    ms = isValidCalendarDate ? startOfDay.getTime() : Number.NaN;
  } else {
    ms = new Date(value).getTime();
  }
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse search --until without treating invalid dates as an empty result set. */
export function parseSearchUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  // Date-only input is a human-facing calendar boundary. Include the full
  // UTC day, matching snapshot list filtering and avoiding a surprising
  // midnight cutoff for `search --until 2026-10-12`.
  const normalized = value.trim();
  if (!ISO_SEARCH_DATE_PREFIX.test(normalized)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  let ms: number;
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    const endOfDay = new Date(`${normalized}T23:59:59.999Z`);
    // Date parsing normalizes impossible dates (e.g. 2026-02-30) instead of
    // rejecting them, so round-trip the calendar components before accepting.
    const isValidCalendarDate =
      endOfDay.getUTCFullYear() === Number(year) &&
      endOfDay.getUTCMonth() + 1 === Number(month) &&
      endOfDay.getUTCDate() === Number(day);
    ms = isValidCalendarDate ? endOfDay.getTime() : Number.NaN;
  } else {
    ms = new Date(value).getTime();
  }
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Reject an inverted search date range before it can look like an empty result. */
export function validateSearchDateRange(
  since: number | undefined,
  until: number | undefined,
  rawSince?: string,
  rawUntil?: string,
): void {
  if (since !== undefined && until !== undefined && since > until) {
    throw new Error(
      `Invalid search date range: --since (${rawSince ?? new Date(since).toISOString()}) must be on or before --until (${rawUntil ?? new Date(until).toISOString()}).`,
    );
  }
}

/** Parse search --tag without treating blank or comma-separated values as an empty result set. */
export function parseSearchTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  // Tags are matched case-insensitively; keep the parsed value canonical so
  // interactive output and JSON summaries expose the same filter value.
  return tag.toLowerCase();
}

/** Parse search --label without treating blank or comma-separated values as an empty result set. */
export function parseSearchLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  // Labels are matched case-insensitively; keep the parsed value canonical so
  // interactive output and JSON summaries expose the same filter value.
  return label.toLowerCase();
}

/** Resolve snapshot filters into ids before decrypting archives. */
export function resolveSearchSnapshots(
  snapshots: Array<{ id: string; timestamp: string; adapter?: string; tags?: string[]; label?: string }>,
  options: Pick<SearchOptions, 'snapshot' | 'since' | 'until' | 'adapter' | 'tag' | 'label'>,
): string[] | undefined {
  const snapshotId = parseSearchSnapshot(options.snapshot);
  const since = parseSearchSince(options.since);
  const until = parseSearchUntil(options.until);
  validateSearchDateRange(since, until, options.since, options.until);
  const adapter = parseSearchAdapter(options.adapter);
  const tag = parseSearchTag(options.tag);
  const label = parseSearchLabel(options.label);
  if (
    snapshotId === undefined &&
    since === undefined &&
    until === undefined &&
    adapter === undefined &&
    tag === undefined &&
    label === undefined
  ) {
    return undefined;
  }

  return snapshots
    .filter((entry) => {
      if (snapshotId !== undefined && entry.id !== snapshotId) return false;
      const timestamp = new Date(entry.timestamp).getTime();
      // Indexes can contain legacy or manually edited timestamps. An invalid
      // timestamp must not bypass date filters because NaN compares false.
      if (
        (since !== undefined || until !== undefined) &&
        !Number.isFinite(timestamp)
      ) {
        return false;
      }
      if (since !== undefined && timestamp < since) {
        return false;
      }
      if (until !== undefined && timestamp > until) {
        return false;
      }
      if (
        adapter !== undefined &&
        !matchesSearchAdapter(entry.adapter, adapter)
      ) {
        return false;
      }
      if (
        tag !== undefined &&
        !(entry.tags ?? []).some(
          (entryTag) => entryTag.trim().toLowerCase() === tag.toLowerCase(),
        )
      ) {
        return false;
      }
      // Snapshot labels may come from older indexes with surrounding padding.
      // Normalize both sides so search agrees with the other label filters.
      if (
        label !== undefined &&
        entry.label?.trim().toLowerCase() !== label.trim().toLowerCase()
      ) return false;
      return true;
    })
    .map((entry) => entry.id);
}

/** Parse search query without decrypting archives for blank input. */
export function parseSearchQuery(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid search query. Expected a non-empty query.',
    );
  }

  const query = normalizeSearchQuery(value);
  if (query.length === 0) {
    throw new Error(
      `Invalid search query "${value}". Expected a non-empty query.`,
    );
  }

  return query;
}

function printInteractiveSearchHeader(
  query: string,
  types: SearchType[] | undefined,
  excludedTypes: SearchType[] | undefined,
  options: Pick<SearchOptions, 'since' | 'until' | 'snapshot' | 'adapter' | 'tag' | 'label'>,
  offset: number | undefined,
  limit: number,
): void {
  console.log(chalk.bold(`🔍 Searching: "${chalk.cyan(query)}"`));
  for (const hint of formatSearchFilterHints(types, excludedTypes)) {
    console.log(chalk.dim(`   ${hint}`));
  }
  if (options.since !== undefined) console.log(chalk.dim(`   Since: ${options.since}`));
  if (options.until !== undefined) console.log(chalk.dim(`   Until: ${options.until}`));
  if (options.snapshot) console.log(chalk.dim(`   Snapshot: ${options.snapshot}`));
  if (options.adapter) console.log(chalk.dim(`   Adapter: ${options.adapter}`));
  if (options.tag) console.log(chalk.dim(`   Tag: ${options.tag}`));
  if (options.label) console.log(chalk.dim(`   Label: ${options.label}`));
  console.log(chalk.dim(`   ${formatSearchPageLabel(offset ?? 0, limit)}`));
  if (offset !== undefined) console.log(chalk.dim(`   Offset: ${offset}`));
  console.log();
}

export async function searchCommand(rawQuery: string, options: SearchOptions): Promise<void> {
  const query = parseSearchQuery(rawQuery);
  const outputFormat = resolveSearchFormat(options.format, options.json, options.jsonSummary);
  const snapshotId = parseSearchSnapshot(options.snapshot);
  const adapter = parseSearchAdapter(options.adapter);
  const since = parseSearchSince(options.since);
  const until = parseSearchUntil(options.until);
  // Validate the range before early JSON responses so an uninitialized or
  // missing-snapshot search cannot turn invalid input into an empty result.
  validateSearchDateRange(since, until, options.since, options.until);
  const tag = parseSearchTag(options.tag);
  const label = parseSearchLabel(options.label);
  // Validate type filters before the uninitialized JSON response so typos do
  // not get reported as a valid empty search.
  const requestedTypes = parseSearchType(options.type);
  const excludedTypes = parseSearchExclude(options.exclude);
  const types = excludedTypes
    ? (requestedTypes ?? [...SEARCH_TYPES]).filter((type) => !excludedTypes.includes(type))
    : requestedTypes;

  const jsonOutput = outputFormat !== 'table';
  const jsonSummary = outputFormat === 'json-summary';

  if (!jsonOutput) {
    console.log();
  }

  if (!isInitialized()) {
    if (jsonOutput) {
      const limit = resolveSearchLimit(options.limit, options.pageSize);
      const offset = resolveSearchOffset(options.offset, options.page, limit) ?? 0;
      const filters = jsonSummary
        ? {
          // Keep uninitialized summaries aligned with initialized searches:
          // report the effective type set after exclusions are applied.
          type: types,
          exclude: excludedTypes,
          since: options.since,
          until: options.until,
          snapshot: snapshotId,
          adapter: options.adapter,
          tag: options.tag,
          label: options.label,
        }
        : undefined;
      console.log(jsonSummary
        ? formatSearchMissingSummaryJson(query, snapshotId ?? '', offset, limit, filters)
        : formatSearchMissingJson(query, snapshotId ?? ''));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const limit = resolveSearchLimit(options.limit, options.pageSize);
  const offset = resolveSearchOffset(options.offset, options.page, limit);

  if (types?.length === 0) {
    if (jsonOutput) {
      console.log(jsonSummary
        ? formatSearchResultsSummaryJson({
          query,
          results: [],
          offset: offset ?? 0,
          limit,
          // Excluding every searchable type is an exact empty result set;
          // do not make callers treat its total as unknown.
          total: 0,
          hasMore: false,
          filters: {
            type: types,
            exclude: excludedTypes ?? null,
            since: options.since,
            until: options.until,
            snapshot: snapshotId,
            adapter,
            tag,
            label,
          },
        })
        : formatSearchResultsJson([]));
      return;
    }

    console.log(chalk.bold(`🔍 Searching: "${chalk.cyan(query)}"`));
    for (const hint of formatSearchFilterHints(types, excludedTypes)) {
      console.log(chalk.dim(`   ${hint}`));
    }
    // Keep the empty filtered state consistent with regular searches so a
    // page-size choice remains visible even when no search work is needed.
    console.log(chalk.dim(`   ${formatSearchPageLabel(offset ?? 0, limit)}`));
    console.log();
    console.log(chalk.dim(`  ${formatSearchExcludedHint()}`));
    console.log();
    return;
  }

  const config = await loadConfig();

  let catalog: Array<{ id: string; timestamp: string }> | undefined;
  if (snapshotId) {
    const entry = await findEntry(snapshotId);
    if (!entry || (adapter && !matchesSearchAdapter(entry.adapter, adapter))) {
      if (jsonOutput) {
        const limit = resolveSearchLimit(options.limit, options.pageSize);
        const offset = resolveSearchOffset(options.offset, options.page, limit) ?? 0;
        console.log(jsonSummary
          ? formatSearchMissingSummaryJson(query, snapshotId, offset, limit, {
            type: types,
            exclude: excludedTypes,
            since: options.since,
            until: options.until,
            snapshot: snapshotId,
            adapter,
            tag,
            label,
          })
          : formatSearchMissingJson(query, snapshotId));
        return;
      }
      console.log(chalk.red(`✗ Snapshot not found: ${snapshotId}`));
      process.exit(1);
    }
    catalog = [entry];
  } else if (since !== undefined || until !== undefined || adapter || tag || label) {
    catalog = (await loadIndex()).snapshots;
  }

  const snapshots = catalog
    ? resolveSearchSnapshots(catalog, options)
    : undefined;

  if (!jsonOutput) {
    printInteractiveSearchHeader(query, types, excludedTypes, {
      since: options.since,
      until: options.until,
      snapshot: snapshotId,
      adapter,
      tag,
      label,
    }, offset, limit);
  }

  // A catalog filter can resolve to no snapshots before any archive work is
  // needed. Return the same empty contract without prompting for a passphrase.
  if (snapshots?.length === 0) {
    if (jsonOutput) {
      console.log(jsonSummary
        ? formatSearchResultsSummaryJson({
          query,
          results: [],
          offset: offset ?? 0,
          limit,
          total: 0,
          hasMore: false,
          filters: {
            type: types ?? null,
            exclude: excludedTypes ?? null,
            since: options.since,
            until: options.until,
            snapshot: snapshotId,
            adapter,
            tag,
            label,
          },
        })
        : formatSearchResultsJson([]));
      return;
    }
    // Keep filtered catalog misses as actionable as archive-search misses:
    // callers on an exhausted page should get the same recovery offset.
    const hint = formatSearchPageHint(0, offset, limit, false, 0);
    console.log(chalk.dim(`  ${hint ?? 'No matches found.'}`));
    console.log();
    return;
  }

  const passphrase = await getPassphrase();

  const spinner = jsonOutput ? null : ora('Searching across snapshots...').start();

  try {
    const page = await searchSnapshotsPage(query, config, {
      types,
      limit,
      offset,
      snapshots,
      passphrase,
    });
    const results = page.results;

    spinner?.stop();

    if (jsonOutput) {
      console.log(jsonSummary
        ? formatSearchResultsSummaryJson({
          query,
          results,
          offset,
          limit,
          total: page.total,
          hasMore: page.hasMore,
          filters: {
            type: types ?? null,
            exclude: excludedTypes ?? null,
            since: options.since,
            until: options.until,
            snapshot: snapshotId,
            adapter,
            tag,
            label,
          },
        })
        : formatSearchResultsJson(results));
      return;
    }

    if (results.length === 0) {
      const hint = formatSearchPageHint(results.length, offset, limit, page.hasMore, page.total);
      console.log(chalk.dim(`  ${hint ?? 'No matches found.'}`));
      console.log();
      return;
    }

    console.log(chalk.bold(`  ${results.length} result${results.length === 1 ? '' : 's'}:`));
    console.log();

    for (const r of results) {
      printResult(r);
    }

    const hint = formatSearchPageHint(results.length, offset, limit, page.hasMore, page.total);
    if (hint) {
      console.log(chalk.dim(`  ${hint}`));
    }
  } catch (err) {
    if (spinner) {
      spinner.fail('Search failed');
    }
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

function printResult(r: SearchResult): void {
  const ts = new Date(r.snapshotTimestamp).toISOString().slice(0, 10);
  const score = (r.score * 100).toFixed(0);
  console.log(
    `  ${chalk.cyan(r.snapshotId.slice(0, 14))} ${chalk.dim(ts)} ${chalk.yellow(r.type.padEnd(12))} ${chalk.dim(`(${score}%)`)}`,
  );
  if (r.context) console.log(`    ${chalk.dim(r.context)}`);
  console.log(`    ${chalk.dim(r.path)}`);
  console.log();
}
