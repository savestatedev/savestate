/**
 * savestate stats — Show usage statistics about your snapshots.
 *
 * Provides quick insight into how your AI state has evolved over time:
 * total snapshots, storage usage, adapter mix, cadence, and growth.
 */

import chalk from 'chalk';
import { isInitialized, loadConfig } from '../config.js';
import { loadIndex } from '../index-file.js';
import type { SnapshotIndexEntry } from '../index-file.js';

interface StatsOptions {
  json?: boolean;
  jsonSummary?: boolean;
  summary?: boolean;
  platform?: string;
  adapter?: string;
  exclude?: string;
  snapshot?: string;
  since?: string;
  until?: string;
  tag?: string;
  label?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

const STATS_ADAPTERS = [
  'clawdbot',
  'claude-code',
  'claude-web',
  'openai-assistants',
  'chatgpt',
  'gemini',
  'cursor',
  'windsurf',
] as const;
const STATS_ADAPTER_LIST = STATS_ADAPTERS.join(', ');
const MAX_STATS_LIMIT = 1000;
const MAX_STATS_OFFSET = 1000;

/** Parse stats --adapter without treating unknown ids as empty usage stats. */
export function parseStatsAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((STATS_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${STATS_ADAPTER_LIST}.`,
  );
}

/** Parse stats --platform without treating blank or comma-separated values as empty usage stats. */
export function parseStatsPlatform(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const platform = value.trim().toLowerCase();
  if (platform.length === 0 || platform.includes(',') || /\s/.test(platform)) {
    throw new Error(
      `Invalid --platform value "${value}". Expected a single non-empty platform id (no spaces or commas).`,
    );
  }

  return platform;
}

/** Parse stats --since without treating invalid dates as empty usage stats. */
export function parseStatsSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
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

/** Parse stats --until without treating invalid dates as empty usage stats. */
export function parseStatsUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  let ms: number;
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    const endOfDay = new Date(`${normalized}T23:59:59.999Z`);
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

/** Reject an inverted date range before it silently produces empty stats. */
export function validateStatsDateRange(
  since: number | undefined,
  until: number | undefined,
): void {
  if (since !== undefined && until !== undefined && since > until) {
    throw new Error('Invalid stats date range: --since must be on or before --until.');
  }
}

/** Parse stats --tag without treating blank or comma-separated values as empty usage stats. */
export function parseStatsTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  return tag;
}

/** Parse stats --label without treating blank or comma-separated values as empty usage stats. */
export function parseStatsLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  return label;
}

/** Parse stats --snapshot without treating blank ids as empty usage stats. */
export function parseStatsSnapshot(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const snapshot = value.trim();
  if (snapshot.length === 0 || snapshot.includes(',') || /\s/.test(snapshot)) {
    throw new Error(
      `Invalid --snapshot value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return snapshot;
}

/** Parse stats --exclude without treating unknown ids as empty usage stats. */
export function parseStatsExclude(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const tokens = value.split(',');
  const adapters = [
    ...new Set(
      tokens
        .map((token) => token.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  if (
    adapters.length === 0 ||
    tokens.some((token) => token.trim().length === 0) ||
    adapters.some((adapter) => !(STATS_ADAPTERS as readonly string[]).includes(adapter))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${STATS_ADAPTER_LIST}.`,
    );
  }

  return adapters;
}

/** Parse stats --limit without treating invalid counts as empty usage stats. */
export function parseStatsLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_STATS_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (limit < 1 || limit > MAX_STATS_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_STATS_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias while rejecting ambiguous limits. */
export function resolveStatsLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseStatsLimit(pageSizeValue ?? limitValue);
}

/** Parse stats --offset without turning user input errors into an unbounded skip. */
export function parseStatsOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_STATS_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (offset > MAX_STATS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_STATS_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse stats --page as a 1-based page number that requires a page size. */
export function parseStatsPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized) || Number(normalized) < 1) {
    throw new Error('Invalid --page value. Expected a positive 1-based page number.');
  }
  return Number(normalized);
}

/** Resolve page navigation while keeping --offset and --page unambiguous. */
export function resolveStatsOffset(options: Pick<StatsOptions, 'offset' | 'page' | 'limit' | 'pageSize'>): number | undefined {
  const offset = parseStatsOffset(options.offset);
  const page = parseStatsPage(options.page);
  const limit = resolveStatsLimit(options.limit, options.pageSize);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --offset with --page; choose one pagination option.');
  }
  if (page !== undefined && limit === undefined) {
    throw new Error('Cannot use --page without --limit or --page-size.');
  }
  if (page === undefined || limit === undefined) return offset;
  const resolvedOffset = (page - 1) * limit;
  if (resolvedOffset > MAX_STATS_OFFSET) {
    throw new Error(`Invalid --page value "${page}". The resulting offset must be at most ${MAX_STATS_OFFSET}.`);
  }
  return resolvedOffset;
}

/** Skip the first N snapshots when stats --offset is set. */
export function selectStatsOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Suggest the nearest valid page when a bounded stats page is exhausted. */
export function suggestStatsOffset(total: number, shown: number, limit?: number): number | null {
  if (shown > 0 || total === 0 || limit === undefined) return null;
  return Math.min(MAX_STATS_OFFSET, Math.floor((total - 1) / limit) * limit);
}

/** Advance bounded stats pages without advertising an offset the CLI rejects. */
export function getStatsNextOffset(
  offset: number,
  limit: number | null,
  hasMore: boolean,
): number | null {
  if (!hasMore || limit === null) return null;
  const nextOffset = Math.min(MAX_STATS_OFFSET, offset + limit);
  return nextOffset > offset ? nextOffset : null;
}

/** Count only pages whose starting offset the CLI can accept. */
export function getStatsTotalPages(total: number, limit: number): number {
  if (total <= 0) return 0;
  return Math.min(
    Math.ceil(total / limit),
    Math.floor(MAX_STATS_OFFSET / limit) + 1,
  );
}

/** Point back to the nearest available bounded stats page when offset is stale. */
export function getStatsPreviousOffset(
  total: number,
  offset: number,
  limit: number | null,
): number | null {
  if (offset <= 0 || limit === null) return null;
  const previousOffset = Math.max(0, offset - limit);
  if (total === 0) return previousOffset;
  return Math.min(previousOffset, Math.floor((total - 1) / limit) * limit);
}

/** Report whether stats pagination can navigate to a previous bounded page. */
export function hasStatsPreviousPage(offset: number, limit: number | null): boolean {
  return limit !== null && offset > 0;
}

/** Explain how to recover when a stale stats offset skips past every match. */
export function formatStatsEmptyState(
  matchingCount: number,
  offset: number,
  limit?: number,
): string {
  if (matchingCount === 0) return 'No snapshots match those filters.';

  const pageSize = limit ?? matchingCount;
  const suggestedOffset = Math.min(
    MAX_STATS_OFFSET,
    Math.floor((matchingCount - 1) / pageSize) * pageSize,
  );
  return `No snapshots shown: offset ${offset} skips past ${matchingCount} matching ${
    matchingCount === 1 ? 'snapshot' : 'snapshots'
  }. Try --offset ${suggestedOffset} to open the nearest available page.`;
}

/** Describe a bounded stats page so interactive users can continue pagination. */
export function formatStatsPaginationHint(
  matchingCount: number,
  shown: number,
  offset = 0,
  limit?: number,
): string {
  if (offset === 0 && limit === undefined && shown === matchingCount) return '';

  const page = limit === undefined ? `offset ${offset}` : `offset ${offset}, limit ${limit}`;
  const hints = [`Showing ${shown} of ${matchingCount} snapshots (${page})`];

  if (limit !== undefined && offset + shown < matchingCount && offset + shown <= MAX_STATS_OFFSET) {
    hints.push(`next offset ${Math.min(MAX_STATS_OFFSET, offset + shown)}`);
  }
  if (limit !== undefined && offset > 0) {
    hints.push(`previous offset ${getStatsPreviousOffset(matchingCount, offset, limit)}`);
  }
  if (limit !== undefined && shown === 0 && matchingCount > 0) {
    hints.push(`try offset ${Math.min(MAX_STATS_OFFSET, Math.floor((matchingCount - 1) / limit) * limit)}`);
  }

  return `${hints.join('; ')}.`;
}

/** Keep stats pagination stable when snapshots share a timestamp. */
export function sortStatsEntries(snapshots: SnapshotIndexEntry[]): SnapshotIndexEntry[] {
  return [...snapshots].sort((a, b) => {
    const timestampOrder = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    if (timestampOrder !== 0) return timestampOrder;
    return a.id.localeCompare(b.id);
  });
}

/** Resolve stats snapshot filters before aggregating usage. */
export function applyStatsFilters(
  snapshots: SnapshotIndexEntry[],
  options: Pick<StatsOptions, 'platform' | 'adapter' | 'exclude' | 'snapshot' | 'since' | 'until' | 'tag' | 'label' | 'limit' | 'pageSize' | 'page' | 'offset'>,
): SnapshotIndexEntry[] {
  let filtered = filterStatsEntries(snapshots, options);
  const limit = resolveStatsLimit(options.limit, options.pageSize);
  const offset = resolveStatsOffset(options);
  if (limit !== undefined || offset !== undefined) {
    filtered = selectStatsOffsetEntries(
      sortStatsEntries(filtered),
      offset,
    );
    if (limit !== undefined) {
      filtered = filtered.slice(0, limit);
    }
  }
  return filtered;
}

export interface StatsJson {
  /** Whether the filtered snapshot collection contains at least one entry. */
  found: boolean;
  total: number;
  totalBytes: number;
  avgBytes: number;
  maxBytes: number;
  first: string | null;
  latest: string | null;
  spanDays: number | null;
  cadenceHours: number | null;
  byAdapter: Record<string, number>;
  byPlatform: Record<string, number>;
  tagCount: number;
  topTags: Array<{ tag: string; count: number }>;
  storage: { type: string };
  pagination: StatsPagination;
}

export interface StatsPagination {
  total: number;
  shown: number;
  remaining: number;
  offset: number;
  limit: number | null;
  page: number;
  pageSize: number | null;
  totalPages: number;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  hasMore: boolean;
  nextOffset: number | null;
}

export function formatStatsJson(
  snapshots: SnapshotIndexEntry[],
  storageType: string,
  pagination: StatsPagination = {
    total: snapshots.length,
    shown: snapshots.length,
    remaining: 0,
    offset: 0,
    limit: null,
    page: snapshots.length > 0 ? 1 : 0,
    pageSize: null,
    totalPages: snapshots.length > 0 ? 1 : 0,
    emptyReason: snapshots.length === 0 ? 'collection' : null,
    suggestedOffset: null,
    hasPrevious: false,
    previousOffset: null,
    hasMore: false,
    nextOffset: null,
  },
): string {
  const stats = computeStats(snapshots);
  const record: StatsJson = {
    found: snapshots.length > 0,
    total: stats.total,
    totalBytes: stats.totalBytes,
    avgBytes: stats.avgBytes,
    maxBytes: stats.maxBytes,
    first: stats.first,
    latest: stats.latest,
    spanDays: stats.spanDays,
    cadenceHours: stats.cadenceHours,
    byAdapter: stats.byAdapter,
    byPlatform: stats.byPlatform,
    tagCount: stats.tagCount,
    topTags: stats.topTags.map(([tag, count]) => ({ tag, count })),
    storage: { type: storageType },
    pagination,
  };
  return JSON.stringify(record, null, 2);
}

export interface StatsMissingJson {
  found: false;
  total: 0;
  totalBytes: 0;
  avgBytes: 0;
  maxBytes: 0;
  first: null;
  latest: null;
  spanDays: null;
  cadenceHours: null;
  byAdapter: Record<string, never>;
  byPlatform: Record<string, never>;
  tagCount: 0;
  topTags: [];
  storage: null;
  pagination: StatsPagination;
}

export function formatStatsMissingJson(): string {
  return JSON.stringify(
    {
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
    },
    null,
    2,
  );
}

export async function statsCommand(options: StatsOptions): Promise<void> {
  const jsonOutput = options.json === true || options.jsonSummary === true || options.summary === true;
  parseStatsPlatform(options.platform);
  parseStatsAdapter(options.adapter);
  parseStatsExclude(options.exclude);
  parseStatsSnapshot(options.snapshot);
  const since = parseStatsSince(options.since);
  const until = parseStatsUntil(options.until);
  validateStatsDateRange(since, until);
  parseStatsTag(options.tag);
  parseStatsLabel(options.label);
  resolveStatsLimit(options.limit, options.pageSize);
  resolveStatsOffset(options);

  if (!jsonOutput) {
    console.log();
  }

  if (!isInitialized()) {
    if (jsonOutput) {
      console.log(formatStatsMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const config = await loadConfig();
  const index = await loadIndex();
  const matching = filterStatsEntries(index.snapshots, options);
  const filtered = applyStatsFilters(index.snapshots, options);

  if (jsonOutput) {
    const offset = resolveStatsOffset(options) ?? 0;
    const limit = resolveStatsLimit(options.limit, options.pageSize) ?? null;
    // An offset without a page size is a one-shot slice, not a navigable page.
    const hasPrevious = hasStatsPreviousPage(offset, limit);
    const hasMore =
      limit !== null &&
      offset < MAX_STATS_OFFSET &&
      offset + filtered.length < matching.length &&
      offset + filtered.length <= MAX_STATS_OFFSET;
    const suggestedOffset = suggestStatsOffset(matching.length, filtered.length, limit ?? undefined);
    const totalPages = limit === null
      ? matching.length > 0 ? 1 : 0
      : getStatsTotalPages(matching.length, limit);
    console.log(formatStatsJson(filtered, config.storage.type, {
      total: matching.length,
      shown: filtered.length,
      remaining: Math.max(0, matching.length - offset - filtered.length),
      offset,
      limit,
      page: limit === null
        ? matching.length > 0 ? 1 : 0
        : Math.floor(offset / limit) + 1,
      pageSize: limit,
      totalPages,
      emptyReason: filtered.length > 0 ? null : matching.length === 0 ? 'collection' : 'page',
      suggestedOffset,
      hasPrevious,
      previousOffset: getStatsPreviousOffset(matching.length, offset, limit),
      hasMore,
      nextOffset: getStatsNextOffset(offset, limit, hasMore),
    }));
    return;
  }

  const stats = computeStats(filtered);
  const offset = resolveStatsOffset(options) ?? 0;
  const limit = resolveStatsLimit(options.limit, options.pageSize);

  console.log(chalk.bold('📊 SaveState Stats'));
  console.log(chalk.dim(`   Storage: ${config.storage.type}`));
  console.log();

  if (index.snapshots.length === 0) {
    console.log(chalk.dim('  No snapshots yet. Create one with:'));
    console.log();
    console.log(`    ${chalk.cyan('savestate snapshot')}`);
    console.log();
    return;
  }

  if (stats.total === 0) {
    console.log(
      chalk.dim(
        `  ${formatStatsEmptyState(
          matching.length,
          parseStatsOffset(options.offset) ?? 0,
          resolveStatsLimit(options.limit, options.pageSize),
        )}`,
      ),
    );
    console.log();
    return;
  }

  const paginationHint = formatStatsPaginationHint(
    matching.length,
    filtered.length,
    offset,
    limit,
  );
  if (paginationHint) {
    console.log(chalk.dim(`  ${paginationHint}`));
    console.log();
  }

  printRow('Total snapshots', String(stats.total));
  printRow('Total size', formatBytes(stats.totalBytes));
  printRow('Average size', formatBytes(stats.avgBytes));
  printRow('Largest', formatBytes(stats.maxBytes));
  printRow('First snapshot', formatDate(stats.first ?? ''));
  printRow('Latest snapshot', formatDate(stats.latest ?? ''));
  if (stats.spanDays !== null) {
    printRow('Time covered', `${stats.spanDays} day${stats.spanDays === 1 ? '' : 's'}`);
  }
  if (stats.cadenceHours !== null) {
    printRow('Avg cadence', `${stats.cadenceHours.toFixed(1)}h between snapshots`);
  }

  console.log();
  console.log(chalk.dim('  By adapter:'));
  for (const [adapter, count] of Object.entries(stats.byAdapter)) {
    console.log(`    ${chalk.cyan(adapter.padEnd(20))} ${count}`);
  }

  if (shouldShowStatsPlatformSummary(options.platform, stats.byPlatform)) {
    console.log();
    console.log(chalk.dim('  By platform:'));
    for (const [platform, count] of Object.entries(stats.byPlatform)) {
      console.log(`    ${chalk.cyan(platform.padEnd(20))} ${count}`);
    }
  }

  if (stats.tagCount > 0) {
    console.log();
    console.log(chalk.dim('  Top tags:'));
    for (const [tag, count] of stats.topTags) {
      console.log(`    ${chalk.cyan(tag.padEnd(20))} ${count}`);
    }
  }

  console.log();
}

/** Apply non-paginating stats filters so JSON can report the page's total. */
function filterStatsEntries(
  snapshots: SnapshotIndexEntry[],
  options: Pick<StatsOptions, 'platform' | 'adapter' | 'exclude' | 'snapshot' | 'since' | 'until' | 'tag' | 'label'>,
): SnapshotIndexEntry[] {
  const platform = parseStatsPlatform(options.platform);
  const adapter = parseStatsAdapter(options.adapter);
  const exclude = parseStatsExclude(options.exclude);
  const snapshotId = parseStatsSnapshot(options.snapshot);
  const since = parseStatsSince(options.since);
  const until = parseStatsUntil(options.until);
  validateStatsDateRange(since, until);
  const tag = parseStatsTag(options.tag);
  const label = parseStatsLabel(options.label);

  return snapshots.filter((snapshot) => {
    // Indexes created by older adapters may preserve casing or surrounding
    // whitespace. Match normalized CLI input against those legacy values too.
    const normalizedAdapter = snapshot.adapter.trim().toLowerCase();
    const normalizedPlatform = snapshot.platform.trim().toLowerCase();
    if (platform !== undefined && normalizedPlatform !== platform) return false;
    if (adapter !== undefined && normalizedAdapter !== adapter) return false;
    if (exclude !== undefined && exclude.includes(normalizedAdapter)) return false;
    if (snapshotId !== undefined && snapshot.id !== snapshotId) return false;
    if (since !== undefined && new Date(snapshot.timestamp).getTime() < since) return false;
    if (until !== undefined && new Date(snapshot.timestamp).getTime() > until) return false;
    if (
      tag !== undefined &&
      !(snapshot.tags ?? []).some((value) => value.trim().toLowerCase() === tag.toLowerCase())
    ) return false;
    if (
      label !== undefined &&
      snapshot.label?.trim().toLowerCase() !== label.toLowerCase()
    ) return false;
    return true;
  });
}

interface ComputedStats {
  total: number;
  totalBytes: number;
  avgBytes: number;
  maxBytes: number;
  first: string | null;
  latest: string | null;
  spanDays: number | null;
  cadenceHours: number | null;
  byAdapter: Record<string, number>;
  byPlatform: Record<string, number>;
  tagCount: number;
  topTags: Array<[string, number]>;
}

export function computeStats(snapshots: SnapshotIndexEntry[]): ComputedStats {
  if (snapshots.length === 0) {
    return {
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
    };
  }

  const sorted = [...snapshots].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );
  const first = sorted[0].timestamp;
  const latest = sorted[sorted.length - 1].timestamp;
  const totalBytes = sorted.reduce((sum, s) => sum + (s.size || 0), 0);
  const maxBytes = sorted.reduce((m, s) => Math.max(m, s.size || 0), 0);

  const byAdapter: Record<string, number> = {};
  const byPlatform: Record<string, number> = {};
  const tagCounts = new Map<string, number>();

  for (const s of sorted) {
    // Keep legacy index entries from splitting one adapter across multiple
    // buckets in human-readable and JSON summaries.
    const adapter = s.adapter.trim().toLowerCase();
    if (adapter.length > 0) {
      byAdapter[adapter] = (byAdapter[adapter] ?? 0) + 1;
    }
    // Keep legacy platform values aligned with adapter and tag summaries.
    const platform = s.platform.trim().toLowerCase();
    if (platform.length > 0) {
      byPlatform[platform] = (byPlatform[platform] ?? 0) + 1;
    }
    for (const tag of s.tags ?? []) {
      // Match the case-insensitive, trimmed semantics used by --tag filters.
      const normalizedTag = tag.trim().toLowerCase();
      if (normalizedTag.length === 0) continue;
      tagCounts.set(normalizedTag, (tagCounts.get(normalizedTag) ?? 0) + 1);
    }
  }

  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5);

  const spanMs = new Date(latest).getTime() - new Date(first).getTime();
  const spanDays = spanMs > 0 ? Math.ceil(spanMs / (1000 * 60 * 60 * 24)) : null;
  const cadenceHours =
    sorted.length > 1 && spanMs > 0
      ? spanMs / (1000 * 60 * 60) / (sorted.length - 1)
      : null;

  return {
    total: sorted.length,
    totalBytes,
    avgBytes: Math.round(totalBytes / sorted.length),
    maxBytes,
    first,
    latest,
    spanDays,
    cadenceHours,
    byAdapter,
    byPlatform,
    tagCount: tagCounts.size,
    topTags,
  };
}

/** Keep a platform filter visible in human-readable summaries, even for one bucket. */
export function shouldShowStatsPlatformSummary(
  platform: string | undefined,
  byPlatform: Record<string, number>,
): boolean {
  return platform !== undefined || Object.keys(byPlatform).length > 1;
}

function printRow(label: string, value: string): void {
  console.log(`  ${chalk.dim(label.padEnd(18))} ${value}`);
}

function formatDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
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
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
