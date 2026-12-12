/**
 * SaveState Memory CLI Commands
 *
 * Registers the memory tier management commands and lifecycle controls.
 * Issue #110: Memory Lifecycle Controls - mutation, correction, expiry, audit
 */

import type { Command } from 'commander';
import {
  listMemories,
  promoteMemoryCommand,
  demoteMemoryCommand,
  pinMemoryCommand,
  unpinMemoryCommand,
  applyPoliciesCommand,
  showTierConfig,
  explainMemoryCommand,
  parseMemoryConfigLimit,
  parseMemoryConfigOffset,
  parseMemoryListOffset,
  type MemoryFreshnessState,
} from './memory.js';
import {
  editMemoryCommand,
  deleteMemoryCommand,
  rollbackMemoryCommand,
  expireMemoriesCommand,
  memoryLogCommand,
  parseMemoryExpireLimit,
  parseMemoryExpireOffset,
  parseMemoryLogActions,
  parseMemoryLogActor,
  parseMemoryLogSince,
  parseMemoryLogUntil,
  resolveMemoryExpireLimit,
  resolveMemoryLogPageLimit,
  resolveMemoryLogOffset,
  validateMemoryLogDateRange,
} from './memory-lifecycle.js';
import { loadConfig } from '../config.js';
import { resolveStorage } from '../storage/index.js';
import type { MemoryTier } from '../types.js';

const MAX_MEMORY_LIMIT = 1000;
const MAX_MEMORY_VERSION = 1000;
const MEMORY_TIERS = ['L1', 'L2', 'L3'] as const;
const MEMORY_FRESHNESS_STATES = ['active', 'stale', 'needs_confirmation'] as const;
const MEMORY_LIST_FORMATS = ['table', 'json', 'json-summary'] as const;
const MEMORY_LIST_SORTS = ['newest', 'oldest', 'important', 'freshness', 'updated'] as const;
type MemoryListFormat = (typeof MEMORY_LIST_FORMATS)[number];
export type MemoryListSort = (typeof MEMORY_LIST_SORTS)[number];

/** Normalize every memory-log filter before loading encrypted storage. */
export function parseMemoryLogFilters(options: {
  action?: string;
  actor?: string;
  since?: string;
  until?: string;
}): {
  action?: string;
  actor?: string;
  since?: string;
  until?: string;
} {
  const action = parseMemoryLogActions(options.action);
  const actor = parseMemoryLogActor(options.actor);
  const since = parseMemoryLogSince(options.since);
  const until = parseMemoryLogUntil(options.until);
  validateMemoryLogDateRange(since, until);

  return {
    action: action?.join(','),
    actor,
    since,
    until,
  };
}

/** Parse the explicit memory list output format before loading encrypted storage. */
export function parseMemoryListFormat(value: string | undefined): MemoryListFormat | undefined {
  if (value === undefined) return undefined;

  const format = value.trim().toLowerCase();
  if (format === 'pretty' || format === 'text' || format === 'human') return 'table';
  if (format === 'summary') return 'json-summary';
  if ((MEMORY_LIST_FORMATS as readonly string[]).includes(format)) {
    return format as MemoryListFormat;
  }

  throw new Error(
    `Invalid --format value "${value}". Expected one of table, json, json-summary, summary, or text. Aliases: pretty, text, human.`,
  );
}

/** Resolve explicit and legacy output flags without silently choosing one. */
export function resolveMemoryListFormat(
  format: MemoryListFormat | undefined,
  json: boolean | undefined,
  jsonSummary: boolean | undefined,
  metadataOnly: boolean | undefined,
): MemoryListFormat {
  const legacyFormat = jsonSummary || metadataOnly ? 'json-summary' : json ? 'json' : undefined;
  if (format !== undefined && legacyFormat !== undefined && format !== legacyFormat) {
    throw new Error(`Cannot combine --format ${format} with legacy JSON output flags.`);
  }
  return format ?? legacyFormat ?? 'table';
}

/** Parse memory --freshness with the same state names returned by JSON output. */
export function parseMemoryFreshness(value: string | undefined): MemoryFreshnessState | undefined {
  if (value === undefined) return undefined;

  // Accept CLI-friendly hyphenated and phrase-style spellings while keeping
  // the JSON/API state name stable for consumers.
  const freshness = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (freshness === 'needs_attention') return 'needs_confirmation';
  if ((MEMORY_FRESHNESS_STATES as readonly string[]).includes(freshness)) {
    return freshness as MemoryFreshnessState;
  }

  throw new Error(
    `Invalid --freshness value "${value}". Expected one of active, stale, or needs_confirmation (needs-confirmation, needs confirmation, and needs-attention are also accepted).`,
  );
}

/** Parse the concise memory list sort selector for scripts and interactive users. */
export function parseMemoryListSort(value: string | undefined): MemoryListSort | undefined {
  if (value === undefined) return undefined;

  const sort = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (
    sort === 'recent' ||
    sort === 'latest' ||
    sort === 'most recent' ||
    sort === 'most-recent' ||
    sort === 'most_recent' ||
    sort === 'most recent first' ||
    sort === 'most-recent-first' ||
    sort === 'most_recent_first' ||
    sort === 'newest-first' ||
    sort === 'newest_first' ||
    sort === 'newest first' ||
    sort === 'latest-first' ||
    sort === 'latest_first' ||
    sort === 'latest first' ||
    sort === 'recent-first' ||
    sort === 'recent_first' ||
    sort === 'recent first'
  ) return 'newest';
  if (
    sort === 'oldest-first' ||
    sort === 'oldest_first' ||
    sort === 'oldest first' ||
    sort === 'least recent' ||
    sort === 'earliest' ||
    sort === 'earliest-first' ||
    sort === 'earliest_first' ||
    sort === 'earliest first'
  ) return 'oldest';
  if (
    sort === 'importance' ||
    sort === 'priority' ||
    sort === 'most important' ||
    sort === 'most important first' ||
    sort === 'high priority' ||
    sort === 'high priority first' ||
    sort === 'highest priority' ||
    sort === 'highest priority first' ||
    sort === 'top priority' ||
    sort === 'top priority first' ||
    sort === 'high_priority' ||
    sort === 'high_priority_first' ||
    sort === 'highest_priority' ||
    sort === 'highest_priority_first' ||
    sort === 'high-priority' ||
    sort === 'high-priority-first' ||
    sort === 'top-priority' ||
    sort === 'top-priority-first' ||
    sort === 'top_priority' ||
    sort === 'top_priority_first' ||
    sort === 'highest-priority' ||
    sort === 'highest-priority-first' ||
    sort === 'important-first' ||
    sort === 'important_first' ||
    sort === 'important first'
  ) return 'important';
  if (
    sort === 'modified' ||
    sort === 'edited' ||
    sort === 'changed' ||
    sort === 'last updated' ||
    sort === 'last-updated' ||
    sort === 'last edited' ||
    sort === 'last-edited' ||
    sort === 'last changed' ||
    sort === 'last-changed' ||
    sort === 'last modified' ||
    sort === 'last-modified' ||
    sort === 'recently updated' ||
    sort === 'recently-updated' ||
    sort === 'recently_updated' ||
    sort === 'newly updated' ||
    sort === 'newly-updated' ||
    sort === 'newly_updated' ||
    sort === 'most recently updated' ||
    sort === 'most-recently-updated' ||
    sort === 'most_recently_updated' ||
    sort === 'recently edited' ||
    sort === 'recently-edited' ||
    sort === 'recently_edited' ||
    sort === 'most recently edited' ||
    sort === 'most-recently-edited' ||
    sort === 'most_recently_edited' ||
    sort === 'recently changed' ||
    sort === 'recently-changed' ||
    sort === 'recently_changed' ||
    sort === 'recently changed first' ||
    sort === 'recently-changed-first' ||
    sort === 'recently_changed_first' ||
    sort === 'most recently changed' ||
    sort === 'most-recently-changed' ||
    sort === 'most_recently_changed' ||
    sort === 'most recently changed first' ||
    sort === 'most-recently-changed-first' ||
    sort === 'most_recently_changed_first' ||
    sort === 'recently modified' ||
    sort === 'recently-modified' ||
    sort === 'recently_modified' ||
    sort === 'newly modified' ||
    sort === 'newly-modified' ||
    sort === 'newly_modified' ||
    sort === 'most recently modified' ||
    sort === 'most-recently-modified' ||
    sort === 'most_recently_modified' ||
    sort === 'updated-first' ||
    sort === 'updated_first' ||
    sort === 'updated first' ||
    sort === 'edited-first' ||
    sort === 'edited_first' ||
    sort === 'edited first' ||
    sort === 'modified-first' ||
    sort === 'modified_first' ||
    sort === 'modified first' ||
    sort === 'changed-first' ||
    sort === 'changed_first' ||
    sort === 'changed first'
  ) return 'updated';
  if (
    sort === 'attention' ||
    sort === 'freshness-first' ||
    sort === 'freshness_first' ||
    sort === 'freshness first' ||
    sort === 'needs-confirmation' ||
    sort === 'needs_confirmation' ||
    sort === 'needs-attention' ||
    sort === 'needs_attention' ||
    sort === 'needs attention' ||
    sort === 'needs confirmation' ||
    sort === 'needs attention first' ||
    sort === 'needs confirmation first' ||
    sort === 'needs-confirmation-first' ||
    sort === 'needs_confirmation_first'
  ) return 'freshness';
  if ((MEMORY_LIST_SORTS as readonly string[]).includes(sort)) {
    return sort as MemoryListSort;
  }

  throw new Error(
    `Invalid --sort value "${value}". Expected one of newest (latest, recent, most recent, most-recent, most_recent, most recent first, most-recent-first, most_recent_first, newest-first, newest_first, newest first, latest-first, latest_first, latest first, recent-first, recent_first, recent first), oldest (oldest-first, oldest_first, oldest first, least recent, earliest, earliest-first, earliest_first, earliest first), important (importance, priority, most important, most important first, important-first, important_first, important first), updated (modified, edited, changed, last updated, last-updated, last edited, last-edited, last changed, last-changed, last modified, last-modified, recently updated, recently-updated, recently_updated, newly updated, newly-updated, newly_updated, most recently updated, most-recently-updated, most_recently_updated, recently edited, recently-edited, recently_edited, most recently edited, most-recently-edited, most_recently_edited, recently changed, recently-changed, recently_changed, recently changed first, recently-changed-first, recently_changed_first, most recently changed, most-recently-changed, most_recently_changed, most recently changed first, most-recently-changed-first, most_recently_changed_first, recently modified, recently-modified, recently_modified, newly modified, newly-modified, newly_modified, most recently modified, most-recently-modified, updated-first, updated_first, updated first, edited-first, edited_first, edited first, modified-first, modified_first, modified first, changed-first, changed_first, changed first), or freshness (attention, freshness-first, freshness_first, freshness first, needs-confirmation, needs_confirmation, needs-attention, needs_attention, needs attention, needs confirmation, needs attention first, needs confirmation first, needs-confirmation-first, needs_confirmation_first).`,
  );
}

/** Parse a memory tier with a clear CLI error instead of a downstream lookup failure. */
export function parseMemoryTier(value: string | undefined): MemoryTier | undefined {
  if (value === undefined) return undefined;

  const tier = value.trim().toUpperCase();
  if (!MEMORY_TIERS.includes(tier as (typeof MEMORY_TIERS)[number])) {
    throw new Error(`Invalid memory tier "${value}". Expected one of L1, L2, or L3.`);
  }
  return tier as MemoryTier;
}

const MEMORY_PROMOTE_TIERS = ['L1', 'L2'] as const;
type MemoryPromoteTier = (typeof MEMORY_PROMOTE_TIERS)[number];
const MEMORY_PROMOTE_TIER_LIST = MEMORY_PROMOTE_TIERS.join(', ');

/** Parse promote --to so archival L3 cannot be passed as a promotion target. */
export function parseMemoryPromoteTo(value: string | undefined): MemoryPromoteTier {
  if (value === undefined) {
    throw new Error(
      `Invalid --to value. Expected one of: ${MEMORY_PROMOTE_TIER_LIST}.`,
    );
  }

  const tier = value.trim().toUpperCase();
  if ((MEMORY_PROMOTE_TIERS as readonly string[]).includes(tier)) {
    return tier as MemoryPromoteTier;
  }

  throw new Error(
    `Invalid --to value "${value}". Expected one of: ${MEMORY_PROMOTE_TIER_LIST}.`,
  );
}

const MEMORY_DEMOTE_TIERS = ['L2', 'L3'] as const;
type MemoryDemoteTier = (typeof MEMORY_DEMOTE_TIERS)[number];
const MEMORY_DEMOTE_TIER_LIST = MEMORY_DEMOTE_TIERS.join(', ');

/** Parse demote --to so hot L1 cannot be passed as a demotion target. */
export function parseMemoryDemoteTo(value: string | undefined): MemoryDemoteTier {
  if (value === undefined) {
    throw new Error(
      `Invalid --to value. Expected one of: ${MEMORY_DEMOTE_TIER_LIST}.`,
    );
  }

  const tier = value.trim().toUpperCase();
  if ((MEMORY_DEMOTE_TIERS as readonly string[]).includes(tier)) {
    return tier as MemoryDemoteTier;
  }

  throw new Error(
    `Invalid --to value "${value}". Expected one of: ${MEMORY_DEMOTE_TIER_LIST}.`,
  );
}

/** Parse a memory command limit without silently turning bad input into NaN. */
export function parseMemoryLimit(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MEMORY_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MEMORY_LIMIT}.`,
    );
  }
  return limit;
}

/** Parse a memory rollback version without silently turning bad input into NaN. */
export function parseMemoryVersion(value: string | undefined): number {
  const normalized = value?.trim();
  if (normalized === undefined || !/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --version value "${value}". Expected a positive integer up to ${MAX_MEMORY_VERSION}.`,
    );
  }

  const version = Number(normalized);
  if (!Number.isInteger(version) || version < 1 || version > MAX_MEMORY_VERSION) {
    throw new Error(
      `Invalid --version value "${value}". Expected a positive integer up to ${MAX_MEMORY_VERSION}.`,
    );
  }
  return version;
}

/** Parse a memory importance score without silently turning bad input into NaN. */
export function parseMemoryImportance(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(normalized)) {
    throw new Error(
      `Invalid --importance value "${value}". Expected a number between 0 and 1.`,
    );
  }

  const importance = Number(normalized);
  if (!Number.isFinite(importance) || importance < 0 || importance > 1) {
    throw new Error(
      `Invalid --importance value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return importance;
}

/** Parse memory list --min-importance without silently accepting malformed scores. */
export function parseMemoryMinImportance(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(normalized)) {
    throw new Error(
      `Invalid --min-importance value "${value}". Expected a number between 0 and 1.`,
    );
  }

  const importance = Number(normalized);
  if (!Number.isFinite(importance) || importance < 0 || importance > 1) {
    throw new Error(
      `Invalid --min-importance value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return importance;
}

/** Parse memory list --max-importance without silently accepting malformed scores. */
export function parseMemoryMaxImportance(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(normalized)) {
    throw new Error(
      `Invalid --max-importance value "${value}". Expected a number between 0 and 1.`,
    );
  }

  const importance = Number(normalized);
  if (!Number.isFinite(importance) || importance < 0 || importance > 1) {
    throw new Error(
      `Invalid --max-importance value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return importance;
}

/** Parse memory explain criticality bounds without silently accepting malformed scores. */
function parseMemoryCriticalityBound(
  value: string | undefined,
  flag: '--min-criticality' | '--max-criticality',
): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(normalized)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a number between 0 and 1.`,
    );
  }

  const criticality = Number(normalized);
  if (!Number.isFinite(criticality) || criticality < 0 || criticality > 1) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return criticality;
}

export function parseMemoryMinCriticality(value: string | undefined): number | undefined {
  return parseMemoryCriticalityBound(value, '--min-criticality');
}

export function parseMemoryMaxCriticality(value: string | undefined): number | undefined {
  return parseMemoryCriticalityBound(value, '--max-criticality');
}

/** Reject an inverted importance range before loading encrypted storage. */
export function validateMemoryImportanceRange(
  minImportance: number | undefined,
  maxImportance: number | undefined,
): void {
  validateMemoryScoreRange(minImportance, maxImportance, 'importance');
}

/** Reject an inverted score range before loading encrypted storage. */
export function validateMemoryScoreRange(
  min: number | undefined,
  max: number | undefined,
  label: 'importance' | 'criticality',
): void {
  if (min === undefined || max === undefined) return;
  if (min > max) {
    throw new Error(
      `Invalid memory ${label} range: --min-${label} (${min}) must be at or below --max-${label} (${max}).`,
    );
  }
}

/** Parse memory --snapshot without treating blank ids as the latest snapshot. */
export function parseMemorySnapshot(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const snapshot = value.trim();
  if (snapshot.length === 0 || snapshot.includes(',') || /\s/.test(snapshot)) {
    throw new Error(
      `Invalid --snapshot value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return snapshot;
}

/** Parse memory --tags without treating blank or empty comma-separated tags as filters. */
export function parseMemoryTags(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const tags: string[] = [];
  const seen = new Set<string>();
  for (const token of value.split(',').map((part) => part.trim())) {
    // Keep CLI de-duplication stable across hosts; retrieval uses the same
    // locale-independent case normalization for legacy tag metadata.
    const normalized = token.toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      tags.push(token);
    }
  }
  if (tags.length === 0 || tags.some((token) => token.length === 0)) {
    throw new Error(
      `Invalid --tags value "${value}". Expected one or more non-empty memory tags (comma-separated).`,
    );
  }

  return tags;
}

/** Reject ambiguous use of the canonical and singular tag flags together. */
export function parseMemoryTagOptions(
  tags: string | undefined,
  tag: string | undefined,
): string[] | undefined {
  if (tags !== undefined && tag !== undefined) {
    throw new Error('Use either --tags or --tag, not both.');
  }
  return parseMemoryTags(tags ?? tag);
}

/** Parse memory --source while matching the normalized source labels shown in output. */
export function parseMemorySource(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const source = value.trim().replace(/\s+/g, ' ');
  if (source.length === 0 || source.includes(',')) {
    throw new Error(
      `Invalid --source value "${value}". Expected a single non-empty source id or label.`,
    );
  }

  return source;
}

/** Parse memory --until as an ISO-8601 creation cutoff. */
export function parseMemoryListUntil(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const until = value.trim();
  if (!isIsoMemoryDateOrTimestamp(until)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO-8601 date or timestamp.`,
    );
  }

  return until;
}

/** Parse memory --since as an ISO-8601 creation cutoff. */
export function parseMemoryListSince(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const since = value.trim();
  if (!isIsoMemoryDateOrTimestamp(since)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO-8601 date or timestamp.`,
    );
  }

  return since;
}

/** Keep date filters portable across runtimes by accepting only ISO-8601 forms. */
function isIsoMemoryDateOrTimestamp(value: string): boolean {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value);
  if (!dateOnly && !timestamp) {
    return false;
  }

  // Date.parse normalizes impossible calendar dates such as February 30.
  // Validate the calendar portion before relying on it for filtering.
  return isValidIsoCalendarDate(value.slice(0, 10)) && !Number.isNaN(Date.parse(value));
}

function isValidIsoCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;

  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Reject an impossible memory creation range before loading encrypted storage. */
export function validateMemoryListDateRange(
  since: string | undefined,
  until: string | undefined,
): void {
  if (since === undefined || until === undefined) return;

  // Keep validation consistent with filtering: a date-only --until includes
  // the entire UTC calendar day, while a date-only --since starts at midnight.
  const sinceBoundary = Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(since)
      ? `${since}T00:00:00.000Z`
      : since,
  );
  const untilBoundary = Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(until)
      ? `${until}T23:59:59.999Z`
      : until,
  );

  if (sinceBoundary > untilBoundary) {
    throw new Error(
      `Invalid memory date range: --since (${since}) must be on or before --until (${until}).`,
    );
  }
}

/** Parse memory --actor without treating blank or comma-separated ids as an audit actor. */
export function parseMemoryActor(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const actor = value.trim();
  if (actor.length === 0 || actor.includes(',') || /\s/.test(actor)) {
    throw new Error(
      `Invalid --actor value "${value}". Expected a single non-empty actor id.`,
    );
  }

  return actor;
}

/** Parse memory --namespace without treating blank or comma-separated values as a namespace. */
export function parseMemoryNamespace(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const namespace = value.trim();
  const parts = namespace.split(':');
  if (
    namespace.length === 0 ||
    namespace.includes(',') ||
    /\s/.test(namespace) ||
    (parts.length !== 3 && parts.length !== 4) ||
    parts.some((part) => part.length === 0)
  ) {
    throw new Error(
      `Invalid --namespace value "${value}". Expected a single non-empty namespace (org:app:agent[:user]).`,
    );
  }

  return namespace;
}

/** Reject contradictory namespace selectors before loading encrypted storage. */
export function validateMemoryNamespaceFilters(
  namespace: string | undefined,
  unassigned: boolean | undefined,
): void {
  if (namespace !== undefined && unassigned) {
    throw new Error('The --namespace and --unassigned options cannot be used together.');
  }
}

/** Resolve the mutually exclusive memory list pin filters. */
export function parseMemoryPinnedFilter(
  pinned: boolean | undefined,
  unpinned: boolean | undefined,
): boolean | undefined {
  if (pinned && unpinned) {
    throw new Error('The --pinned and --unpinned options cannot be used together.');
  }
  if (pinned) return true;
  if (unpinned) return false;
  return undefined;
}

/** Parse memory --reason without writing a blank audit reason. */
export function parseMemoryReason(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid --reason value. Expected a non-empty reason.',
    );
  }

  const reason = value.trim();
  if (reason.length === 0) {
    throw new Error(
      `Invalid --reason value "${value}". Expected a non-empty reason.`,
    );
  }

  return reason;
}

/** Parse memory --content without writing blank memory text. */
export function parseMemoryContent(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid --content value. Expected non-empty memory content.',
    );
  }

  const content = value.trim();
  if (content.length === 0) {
    throw new Error(
      `Invalid --content value "${value}". Expected non-empty memory content.`,
    );
  }

  return content;
}

/** Parse memory-id without decrypting archives for blank or comma-separated ids. */
export function parseMemoryId(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid memory id. Expected a single non-empty memory id.',
    );
  }

  const id = value.trim();
  if (id.length === 0 || id.includes(',') || /\s/.test(id)) {
    throw new Error(
      `Invalid memory id "${value}". Expected a single non-empty memory id.`,
    );
  }

  return id;
}

/** Parse memory explain query without decrypting archives for blank input. */
export function parseMemoryQuery(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid memory query. Expected a non-empty query.',
    );
  }

  const query = value.trim();
  if (query.length === 0) {
    throw new Error(
      `Invalid memory query "${value}". Expected a non-empty query.`,
    );
  }

  return query;
}

/** Parse the optional memory list content filter without rejecting its omission. */
export function parseMemoryContentFilter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  // Keep the filter contract aligned with matching: copied phrases that span
  // line breaks or repeated whitespace should have one stable representation
  // before they reach storage and JSON filter metadata.
  return parseMemoryContent(value).replace(/\s+/g, ' ');
}

/** Parse memory list --page as a 1-based page number. */
export function parseMemoryListPage(value: string | undefined): number | undefined {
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

/** Resolve the explain page-size alias while rejecting ambiguous pagination settings. */
export function resolveMemoryExplainLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseMemoryLimit(pageSizeValue ?? limitValue, 10);
}

/** Resolve the list page-size alias while rejecting ambiguous pagination settings. */
export function resolveMemoryListLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return parseMemoryLimit(pageSizeValue ?? limitValue, 20);
}

/** Resolve the readable page-size alias shared by memory status commands. */
export function resolveMemoryPageSize(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue ?? limitValue;
}

/** Resolve memory config pagination while keeping page navigation consistent with memory list. */
export function resolveMemoryConfigPagination(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
  offsetValue: string | undefined,
  pageValue: string | undefined,
): { limit: number | undefined; offset: number | undefined } {
  const pageSize = resolveMemoryPageSize(limitValue, pageSizeValue);
  const requestedLimit = parseMemoryConfigLimit(pageSize);
  const page = parseMemoryListPage(pageValue);
  const offset = parseMemoryConfigOffset(offsetValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return { limit: requestedLimit, offset };

  const limit = requestedLimit ?? 20;

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > 1000) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of 1000.`,
    );
  }
  return { limit, offset: resolved };
}

/** Validate audit-log pagination before loading storage or prompting for a passphrase. */
export function validateMemoryLogPagination(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
  offsetValue: string | undefined,
  pageValue: string | undefined,
): void {
  const limit = resolveMemoryLogPageLimit(limitValue, pageSizeValue, pageValue);
  resolveMemoryLogOffset(offsetValue, pageValue, limit ?? undefined);
}

/** Resolve a page number into the existing bounded offset contract. */
export function resolveMemoryListOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number,
): number | undefined {
  const offset = parseMemoryListOffset(offsetValue);
  const page = parseMemoryListPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > 1000) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of 1000.`,
    );
  }
  return resolved;
}

/** Resolve memory list pagination once so CLI actions pass page-derived offsets through. */
export function resolveMemoryListPagination(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
  offsetValue: string | undefined,
  pageValue: string | undefined,
): { limit: number; offset: number | undefined } {
  const limit = resolveMemoryListLimit(limitValue, pageSizeValue);
  return {
    limit,
    offset: resolveMemoryListOffset(offsetValue, pageValue, limit),
  };
}

/** Reject contradictory ordering flags before loading encrypted storage. */
export function validateMemoryListOrdering(
  oldestFirst: boolean | undefined,
  reverse: boolean | undefined,
): void {
  if (oldestFirst && reverse) {
    throw new Error('Cannot use --oldest-first and --reverse together; choose one ordering flag.');
  }
}

/** Resolve the explicit sort selector without silently overriding legacy flags. */
export function resolveMemoryListOrdering(
  sort: MemoryListSort | undefined,
  oldestFirst: boolean | undefined,
  reverse: boolean | undefined,
  importantFirst: boolean | undefined,
): { oldestFirst: boolean; importantFirst: boolean; freshnessFirst: boolean; updatedFirst: boolean } {
  validateMemoryListOrdering(oldestFirst, reverse);
  if (sort !== undefined && (oldestFirst || reverse || importantFirst)) {
    throw new Error('Cannot use --sort with ordering flags; choose one ordering option.');
  }
  if (sort === 'oldest') return { oldestFirst: true, importantFirst: false, freshnessFirst: false, updatedFirst: false };
  if (sort === 'important') return { oldestFirst: false, importantFirst: true, freshnessFirst: false, updatedFirst: false };
  if (sort === 'freshness') return { oldestFirst: false, importantFirst: false, freshnessFirst: true, updatedFirst: false };
  if (sort === 'updated') return { oldestFirst: false, importantFirst: false, freshnessFirst: false, updatedFirst: true };
  return {
    oldestFirst: Boolean(oldestFirst || reverse),
    importantFirst: Boolean(importantFirst),
    freshnessFirst: false,
    updatedFirst: false,
  };
}

/**
 * Register memory-related commands on the CLI program.
 */
export function registerMemoryCommands(program: Command): void {
  const memory = program
    .command('memory')
    .description('Manage multi-tier memory (L1/L2/L3) for long-running agents')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate memory list --tier L1\n' +
        '  $ savestate memory list --source chatgpt\n' +
        '  $ savestate memory list --content "preferred editor" --json-summary\n' +
        '  $ savestate memory list --namespace org:app:agent --json-summary\n' +
        '  $ savestate memory list --unassigned --summary\n' +
        '  $ savestate memory list --tags work,urgent\n' +
        '  $ savestate memory list --freshness active\n' +
        '  $ savestate memory list --freshness needs-confirmation --json-summary\n' +
        '  $ savestate memory list --since 2026-01-01 --until 2026-01-31\n' +
        '  $ savestate memory list --sort recent --limit 20\n' +
        '  $ savestate memory list --sort "most recent" --limit 20\n' +
        '  $ savestate memory list --sort most-recent --limit 20\n' +
        '  $ savestate memory list --sort "most recent first" --limit 20\n' +
        '  $ savestate memory list --sort "newest first" --limit 20\n' +
        '  $ savestate memory list --sort "earliest first" --limit 20\n' +
        '  $ savestate memory list --sort updated --limit 20\n' +
        '  $ savestate memory list --sort "last updated" --limit 20\n' +
        '  $ savestate memory list --sort "last edited" --limit 20\n' +
        '  $ savestate memory list --sort "last changed" --limit 20\n' +
        '  $ savestate memory list --sort "last modified" --limit 20\n' +
        '  $ savestate memory list --sort "recently updated" --limit 20\n' +
        '  $ savestate memory list --sort "newly updated" --limit 20\n' +
        '  $ savestate memory list --sort "newly modified" --limit 20\n' +
        '  $ savestate memory list --sort "modified first" --limit 20\n' +
        '  $ savestate memory list --sort "changed first" --limit 20\n' +
        '  $ savestate memory list --sort "most recently updated" --limit 20\n' +
        '  $ savestate memory list --sort "most-recently-updated" --limit 20\n' +
        '  $ savestate memory list --sort "recently edited" --limit 20\n' +
        '  $ savestate memory list --sort "most recently edited" --limit 20\n' +
        '  $ savestate memory list --sort "recently changed" --limit 20\n' +
        '  $ savestate memory list --sort "recently changed first" --limit 20\n' +
        '  $ savestate memory list --sort "most recently changed" --limit 20\n' +
        '  $ savestate memory list --sort "most recently changed first" --limit 20\n' +
        '  $ savestate memory list --sort "recently modified" --limit 20\n' +
        '  $ savestate memory list --sort "most recently modified" --limit 20\n' +
        '  $ savestate memory list --sort edited --limit 20\n' +
        '  $ savestate memory list --sort attention --limit 20\n' +
        '  $ savestate memory list --sort "freshness first" --limit 20\n' +
        '  $ savestate memory list --sort freshness --limit 20\n' +
        '  $ savestate memory list --sort needs-confirmation --limit 20\n' +
        '  $ savestate memory list --sort "needs confirmation" --limit 20\n' +
        '  $ savestate memory list --sort "needs attention first" --limit 20\n' +
        '  $ savestate memory list --min-importance 0.8 --max-importance 1 --json\n' +
        '  $ savestate memory list --summary\n' +
        '  $ savestate memory list --important-first --oldest-first --json-summary\n' +
        '  $ savestate memory list --page 2 --limit 20\n' +
        '  $ savestate memory list --page 2 --page-size 20\n' +
        '  $ savestate memory list --limit 20 --offset 20\n' +
        '  $ savestate memory explain "preferred editor" --json\n' +
        '  $ savestate memory explain "preferred editor" --source claude-code --json\n' +
        '  $ savestate memory explain "preferred editor" --page-size 10\n' +
        '  $ savestate memory log <memory-id>\n' +
        '  $ savestate memory log <memory-id> --page 2\n',
    );

  // ─── savestate memory list ───────────────────────────────────

  memory
    .command('list')
    .alias('ls')
    .description('List memories with tier information')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate memory list --since 2026-01-01 --until 2026-01-31\n' +
        '  $ savestate memory list --namespace org:app:agent --json-summary\n' +
        '  $ savestate memory list --unassigned --summary\n' +
        '  $ savestate memory list --content "preferred editor" --json-summary\n' +
        '  $ savestate memory list --sort recent --limit 20\n' +
        '  $ savestate memory list --sort "most recent" --limit 20\n' +
        '  $ savestate memory list --sort most-recent --limit 20\n' +
        '  $ savestate memory list --sort "most recent first" --limit 20\n' +
        '  $ savestate memory list --sort "newest first" --limit 20\n' +
        '  $ savestate memory list --sort "earliest first" --limit 20\n' +
        '  $ savestate memory list --sort updated --limit 20\n' +
        '  $ savestate memory list --sort "last updated" --limit 20\n' +
        '  $ savestate memory list --sort "last edited" --limit 20\n' +
        '  $ savestate memory list --sort "last changed" --limit 20\n' +
        '  $ savestate memory list --sort "last modified" --limit 20\n' +
        '  $ savestate memory list --sort "recently updated" --limit 20\n' +
        '  $ savestate memory list --sort "newly updated" --limit 20\n' +
        '  $ savestate memory list --sort "newly modified" --limit 20\n' +
        '  $ savestate memory list --sort "modified first" --limit 20\n' +
        '  $ savestate memory list --sort "changed first" --limit 20\n' +
        '  $ savestate memory list --sort "most recently updated" --limit 20\n' +
        '  $ savestate memory list --sort "most-recently-updated" --limit 20\n' +
        '  $ savestate memory list --sort "recently edited" --limit 20\n' +
        '  $ savestate memory list --sort "most recently edited" --limit 20\n' +
        '  $ savestate memory list --sort "recently changed" --limit 20\n' +
        '  $ savestate memory list --sort "recently changed first" --limit 20\n' +
        '  $ savestate memory list --sort "most recently changed" --limit 20\n' +
        '  $ savestate memory list --sort "most recently changed first" --limit 20\n' +
        '  $ savestate memory list --sort "recently modified" --limit 20\n' +
        '  $ savestate memory list --sort "most recently modified" --limit 20\n' +
        '  $ savestate memory list --sort "updated first" --limit 20\n' +
        '  $ savestate memory list --sort edited --limit 20\n' +
        '  $ savestate memory list --sort attention --limit 20\n' +
        '  $ savestate memory list --sort "freshness first" --limit 20\n' +
        '  $ savestate memory list --sort importance --limit 20\n' +
        '  $ savestate memory list --sort "most important" --limit 20\n' +
        '  $ savestate memory list --sort "most important first" --limit 20\n' +
        '  $ savestate memory list --sort "high priority" --limit 20\n' +
        '  $ savestate memory list --sort "high priority first" --limit 20\n' +
        '  $ savestate memory list --sort "top priority" --limit 20\n' +
        '  $ savestate memory list --sort "top priority first" --limit 20\n' +
        '  $ savestate memory list --sort important-first --limit 20\n' +
        '  $ savestate memory list --sort "important first" --limit 20\n' +
        '  $ savestate memory list --sort important-first --limit 20\n' +
        '  $ savestate memory list --sort "important first" --limit 20\n' +
        '  $ savestate memory list --sort freshness --limit 20\n' +
        '  $ savestate memory list --sort needs-confirmation --limit 20\n' +
        '  $ savestate memory list --sort "needs confirmation" --limit 20\n' +
        '  $ savestate memory list --sort "needs attention first" --limit 20\n' +
        '  $ savestate memory list --freshness needs-confirmation --json-summary\n' +
        '  $ savestate memory list --page 2 --page-size 20\n' +
        '  $ savestate memory list --limit 20 --offset 20\n',
    )
    .option('-t, --tier <tier>', 'Filter by tier (L1, L2, L3)')
    .option('-p, --pinned', 'Show only pinned memories')
    .option('-u, --unpinned', 'Show only unpinned memories')
    .option('--source <id>', 'Filter by source id or label (matching is case-insensitive)')
    .option('--until <date>', 'Show memories created on or before an ISO-8601 date or timestamp (date-only values include the full UTC day)')
    .option('-n, --namespace <ns>', 'Filter by namespace (org:app:agent[:user]; matching is case-insensitive)')
    .option('--unassigned', 'Show only memories without an assigned namespace')
    .option('--content <text>', 'Filter by case-insensitive content substring (whitespace and line breaks are normalized)')
    .option('--tags <tags>', 'Filter by tags (comma-separated; all must match)')
    .option('--tag <tag>', 'Alias for --tags (also accepts comma-separated tags)')
    .option('--since <date>', 'Show memories created on or after an ISO-8601 date or timestamp (date-only values start at 00:00 UTC)')
    .option('-f, --freshness <state>', 'Filter by freshness (active, stale, needs_confirmation/needs-confirmation/needs confirmation/needs-attention)')
    .option('--min-importance <n>', 'Show memories with importance at least this score (0-1)')
    .option('--max-importance <n>', 'Show memories with importance at most this score (0-1)')
    .option('--important-first', 'Show highest-importance memories first (ties use creation date)')
    .option('--oldest-first', 'Show oldest memories first (default: newest first)')
    .option('--reverse', 'Alias for --oldest-first')
    .addHelpText('after', '\nThe updated sort also accepts changed, changed-first, changed_first, and "changed first" aliases, plus most-recently-changed-first, most_recently_changed_first, and "most recently changed first".\n')
    .option('--sort <order>', 'Sort by newest (latest, recent, most recent, most-recent, most_recent, most recent first, most-recent-first, most_recent_first, newest-first, newest first), oldest (oldest-first, oldest first, least recent, earliest, earliest-first, earliest_first, earliest first), important (importance, priority, most important, most important first, high priority, high priority first, highest priority, highest priority first, top priority, top priority first, high_priority, high_priority_first, highest_priority, highest_priority_first, high-priority, high-priority-first, top-priority, top-priority-first, top_priority, top_priority_first, highest-priority, highest-priority-first, important-first, important_first, important first), updated (modified, edited, last updated, last-updated, last edited, last-edited, last changed, last-changed, last modified, last-modified, recently updated, recently-updated, recently_updated, newly updated, newly-updated, newly_updated, most recently updated, most-recently-updated, most_recently_updated, recently edited, recently-edited, recently_edited, most recently edited, most-recently-edited, most_recently_edited, recently changed, recently-changed, recently_changed, most recently changed, most-recently-changed, most_recently_changed, recently modified, recently-modified, recently_modified, newly modified, newly-modified, newly_modified, most recently modified, most-recently-modified, most_recently_modified, updated-first, updated first), or freshness (attention, freshness-first, freshness first, needs-confirmation, needs confirmation, needs attention first; use instead of ordering flags)')
    .option('-l, --limit <n>', 'Entries per page (positive integer up to 1000; default: 20)')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--page <n>', '1-based page number (use instead of --offset)')
    .option('--offset <n>', 'Skip the first N memories (0-1000; use nextOffset for continuation)')
    .option('-s, --snapshot <id>', 'Snapshot to inspect (default: latest)')
    .option('--format <format>', 'Output format: table, json, json-summary, summary, pretty, text, or human (aliases for table)')
    .option('--json', 'Output as JSON')
    .option('--json-summary, --summary', 'Output JSON metadata without memory content; --summary is the short alias (implies --json)')
    .option('--metadata-only', 'Output JSON metadata without memory content (implies --json)')
    .action(async (options) => {
      try {
        const until = parseMemoryListUntil(options.until);
        const since = parseMemoryListSince(options.since);
        validateMemoryListDateRange(since, until);
        const minImportance = parseMemoryMinImportance(options.minImportance);
        const maxImportance = parseMemoryMaxImportance(options.maxImportance);
        validateMemoryImportanceRange(minImportance, maxImportance);
        const ordering = resolveMemoryListOrdering(
          parseMemoryListSort(options.sort),
          options.oldestFirst,
          options.reverse,
          options.importantFirst,
        );
        // Validate pagination before touching encrypted storage or prompting for a passphrase.
        const { limit, offset } = resolveMemoryListPagination(
          options.limit,
          options.pageSize,
          options.offset,
          options.page,
        );
        const source = parseMemorySource(options.source);
        const namespace = parseMemoryNamespace(options.namespace);
        validateMemoryNamespaceFilters(namespace, options.unassigned);
        const format = resolveMemoryListFormat(
          parseMemoryListFormat(options.format),
          options.json,
          options.jsonSummary,
          options.metadataOnly,
        );
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await listMemories(storage, passphrase, {
          tier: parseMemoryTier(options.tier),
          pinned: parseMemoryPinnedFilter(options.pinned, options.unpinned),
          source,
          until,
          namespace,
          unassignedNamespace: options.unassigned,
          content: parseMemoryContentFilter(options.content),
          tags: parseMemoryTagOptions(options.tags, options.tag),
          since,
          freshness: parseMemoryFreshness(options.freshness),
          minImportance,
          maxImportance,
          importantFirst: ordering.importantFirst,
          freshnessFirst: ordering.freshnessFirst,
          updatedFirst: ordering.updatedFirst,
          oldestFirst: ordering.oldestFirst,
          limit,
          offset,
          snapshotId: parseMemorySnapshot(options.snapshot),
          format,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory promote ────────────────────────────────

  memory
    .command('promote <memory-id>')
    .description('Promote a memory to a higher tier (faster access; single non-empty memory id)')
    .option('-t, --to <tier>', 'Target tier (L1 or L2)', 'L1')
    .option('-s, --snapshot <id>', 'Snapshot to modify (default: latest)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const limit = resolveMemoryPageSize(options.limit, options.pageSize);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await promoteMemoryCommand(storage, passphrase, id, {
          to: parseMemoryPromoteTo(options.to),
          snapshotId: parseMemorySnapshot(options.snapshot),
          format: options.json ? 'json' : 'pretty',
          limit,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory demote ─────────────────────────────────

  memory
    .command('demote <memory-id>')
    .description('Demote a memory to a lower tier (archival; single non-empty memory id)')
    .option('-t, --to <tier>', 'Target tier (L2 or L3)', 'L3')
    .option('-s, --snapshot <id>', 'Snapshot to modify (default: latest)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const limit = resolveMemoryPageSize(options.limit, options.pageSize);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await demoteMemoryCommand(storage, passphrase, id, {
          to: parseMemoryDemoteTo(options.to),
          snapshotId: parseMemorySnapshot(options.snapshot),
          format: options.json ? 'json' : 'pretty',
          limit,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory pin ────────────────────────────────────

  memory
    .command('pin <memory-id>')
    .description('Pin a memory (prevents automatic demotion; single non-empty memory id)')
    .option('-s, --snapshot <id>', 'Snapshot to modify (default: latest)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const limit = resolveMemoryPageSize(options.limit, options.pageSize);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await pinMemoryCommand(storage, passphrase, id, {
          snapshotId: parseMemorySnapshot(options.snapshot),
          format: options.json ? 'json' : 'pretty',
          limit,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory unpin ──────────────────────────────────

  memory
    .command('unpin <memory-id>')
    .description('Unpin a memory (allows automatic demotion; single non-empty memory id)')
    .option('-s, --snapshot <id>', 'Snapshot to modify (default: latest)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const limit = resolveMemoryPageSize(options.limit, options.pageSize);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await unpinMemoryCommand(storage, passphrase, id, {
          snapshotId: parseMemorySnapshot(options.snapshot),
          format: options.json ? 'json' : 'pretty',
          limit,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory apply-policies ─────────────────────────

  memory
    .command('apply-policies')
    .description('Apply automatic tier policies (age-based demotion, etc.)')
    .option('-s, --snapshot <id>', 'Snapshot to modify (default: latest)')
    .option('--dry-run', 'Show what would change without applying')
    .option('--limit <n>', 'Maximum number of tier changes to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N tier changes (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const limit = resolveMemoryPageSize(options.limit, options.pageSize);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await applyPoliciesCommand(storage, passphrase, {
          snapshotId: parseMemorySnapshot(options.snapshot),
          dryRun: options.dryRun,
          format: options.json ? 'json' : 'pretty',
          limit,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory config ─────────────────────────────────

  memory
    .command('config')
    .description('Show tier configuration')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate memory config --offset 10 --limit 5\n' +
        '  $ savestate memory config --page 2 --page-size 20\n' +
        '  $ savestate memory config --page-size 20 --json\n',
    )
    .option('-s, --snapshot <id>', 'Snapshot to inspect (default: latest)')
    .option('--limit <n>', 'Maximum number of configuration setting rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--page <n>', '1-based page number (use instead of --offset)')
    .option('--offset <n>', 'Skip the first N configuration setting rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { limit, offset } = resolveMemoryConfigPagination(
          options.limit,
          options.pageSize,
          options.offset,
          options.page,
        );
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await showTierConfig(storage, passphrase, {
          snapshotId: parseMemorySnapshot(options.snapshot),
          format: options.json ? 'json' : 'pretty',
          limit,
          offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory explain ───────────────────────────────

  memory
    .command('explain <query>')
    .description('Explain why memories were retrieved for a query (non-empty query)')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate memory explain "preferred editor" --content "VS Code" --json-summary\n' +
        '  $ savestate memory explain "inbox preference" --source claude-code --json\n' +
        '  $ savestate memory explain "inbox preference" --page 2 --page-size 10\n',
    )
    .option('-s, --snapshot <id>', 'Snapshot to inspect (default: latest)')
    .option('-t, --tier <tier>', 'Filter by tier (L1, L2, L3)')
    .option('-n, --namespace <ns>', 'Namespace to search (single non-empty org:app:agent[:user])')
    .option('--unassigned', 'Search only memories without an assigned namespace')
    .option('--source <id>', 'Source id or label to search (matching is case-insensitive)')
    .option('--content <text>', 'Filter by case-insensitive content substring (whitespace and line breaks are normalized)')
    .option('-p, --pinned', 'Filter to pinned memories')
    .option('-u, --unpinned', 'Filter to unpinned memories')
    .option('--until <date>', 'Search memories created on or before an ISO-8601 date or timestamp (date-only values include the full UTC day)')
    .option('--since <date>', 'Search memories created on or after an ISO-8601 date or timestamp (date-only values start at 00:00 UTC)')
    .option('-l, --limit <n>', 'Maximum number of retrieval results to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--page <n>', '1-based result page number (use instead of --offset)')
    .option('--offset <n>', 'Skip the first N retrieval results (non-negative integer up to 1000)')
    .option('--tags <tags>', 'Filter by tags (comma-separated non-empty tags)')
    .option('--tag <tag>', 'Alias for --tags (also accepts comma-separated tags)')
    .option('-f, --freshness <state>', 'Filter by freshness (active, stale, needs_confirmation/needs-confirmation/needs-attention)')
    .option('--min-importance <n>', 'Show memories with importance at least this score (0-1)')
    .option('--max-importance <n>', 'Show memories with importance at most this score (0-1)')
    .option('--min-criticality <n>', 'Show explain matches with criticality at least this score (0-1)')
    .option('--max-criticality <n>', 'Show explain matches with criticality at most this score (0-1)')
    .option('--format <format>', 'Output format: table, json, json-summary, summary, or pretty (alias for table)')
    .option('--json', 'Output as JSON')
    .option('--json-summary, --summary', 'Output JSON pagination metadata without retrieval details; --summary is the short alias (implies --json)')
    .option('--metadata-only', 'Output JSON pagination metadata without retrieval details (implies --json)')
    .action(async (query, options) => {
      try {
        const parsedQuery = parseMemoryQuery(query);
        const until = parseMemoryListUntil(options.until);
        const since = parseMemoryListSince(options.since);
        validateMemoryListDateRange(since, until);
        const minImportance = parseMemoryMinImportance(options.minImportance);
        const maxImportance = parseMemoryMaxImportance(options.maxImportance);
        const minCriticality = parseMemoryMinCriticality(options.minCriticality);
        const maxCriticality = parseMemoryMaxCriticality(options.maxCriticality);
        validateMemoryImportanceRange(minImportance, maxImportance);
        validateMemoryScoreRange(minCriticality, maxCriticality, 'criticality');
        const namespace = parseMemoryNamespace(options.namespace);
        validateMemoryNamespaceFilters(namespace, options.unassigned);
        const limit = resolveMemoryExplainLimit(options.limit, options.pageSize);
        const outputFormat = resolveMemoryListFormat(
          parseMemoryListFormat(options.format),
          options.json,
          options.jsonSummary,
          options.metadataOnly,
        );
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await explainMemoryCommand(storage, passphrase, parsedQuery, {
          snapshotId: parseMemorySnapshot(options.snapshot),
          tier: parseMemoryTier(options.tier),
          namespace,
          unassigned: options.unassigned,
          source: parseMemorySource(options.source),
          content: parseMemoryContentFilter(options.content),
          pinned: parseMemoryPinnedFilter(options.pinned, options.unpinned),
          until,
          since,
          limit,
          offset: resolveMemoryListOffset(
            options.offset,
            options.page,
            limit,
          ),
          tags: parseMemoryTagOptions(options.tags, options.tag),
          freshness: parseMemoryFreshness(options.freshness),
          minImportance,
          maxImportance,
          minCriticality,
          maxCriticality,
          format: outputFormat === 'table' ? 'pretty' : outputFormat,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── Lifecycle Controls (Issue #110) ───────────────────────

  // ─── savestate memory edit ──────────────────────────────────

  memory
    .command('edit <memory-id>')
    .description('Edit a memory\'s content or metadata (single non-empty memory id)')
    .option('-c, --content <content>', 'New content for the memory (non-empty)')
    .option('-t, --tags <tags>', 'New tags (comma-separated non-empty tags)')
    .option('-i, --importance <n>', 'New importance score (0-1, inclusive)')
    .option('--actor <id>', 'Actor ID for audit trail (single non-empty id)', 'cli-user')
    .option('-r, --reason <reason>', 'Reason for the edit (non-empty)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await editMemoryCommand(storage, passphrase, id, {
          content: options.content === undefined ? undefined : parseMemoryContent(options.content),
          tags: parseMemoryTags(options.tags),
          importance: parseMemoryImportance(options.importance),
          actorId: parseMemoryActor(options.actor) ?? 'cli-user',
          reason: options.reason === undefined ? undefined : parseMemoryReason(options.reason),
          format: options.json ? 'json' : 'pretty',
          limit: options.limit,
          pageSize: options.pageSize,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory delete ────────────────────────────────

  memory
    .command('delete <memory-id>')
    .alias('rm')
    .description('Delete a memory (soft delete with audit trail; single non-empty memory id)')
    .option('--actor <id>', 'Actor ID for audit trail (single non-empty id)', 'cli-user')
    .requiredOption('-r, --reason <reason>', 'Reason for deletion (non-empty)')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await deleteMemoryCommand(storage, passphrase, id, {
          actorId: parseMemoryActor(options.actor) ?? 'cli-user',
          reason: parseMemoryReason(options.reason),
          format: options.json ? 'json' : 'pretty',
          limit: options.limit,
          pageSize: options.pageSize,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory rollback ──────────────────────────────

  memory
    .command('rollback <memory-id>')
    .description('Rollback a memory to a previous version (single non-empty memory id)')
    .requiredOption('-v, --version <n>', 'Version number to rollback to')
    .option('--actor <id>', 'Actor ID for audit trail (single non-empty id)', 'cli-user')
    .option('--limit <n>', 'Maximum number of status field rows to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N status field rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await rollbackMemoryCommand(storage, passphrase, id, {
          version: parseMemoryVersion(options.version),
          actorId: parseMemoryActor(options.actor) ?? 'cli-user',
          format: options.json ? 'json' : 'pretty',
          limit: options.limit,
          pageSize: options.pageSize,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory expire ────────────────────────────────

  memory
    .command('expire')
    .description('Expire memories based on TTL policy')
    .requiredOption('-n, --namespace <ns>', 'Namespace (single non-empty org:app:agent[:user])')
    .option('--dry-run', 'Show what would be expired without applying')
    .option('--limit <n>', 'Maximum number of expirable memories to expire')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N expirable memories (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        // Reject invalid input before loading config, resolving storage, or
        // prompting for a passphrase. Expiry is destructive, so validation
        // must complete before any archive work begins.
        const namespace = parseMemoryNamespace(options.namespace);
        const limit = resolveMemoryExpireLimit(options.limit, options.pageSize);
        parseMemoryExpireLimit(limit);
        parseMemoryExpireOffset(options.offset);
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await expireMemoriesCommand(storage, passphrase, {
          namespace: namespace ?? options.namespace,
          dryRun: options.dryRun,
          format: options.json ? 'json' : 'pretty',
          limit,
          pageSize: options.pageSize,
          offset: options.offset,
        });
      } catch (err) {
        handleError(err);
      }
    });

  // ─── savestate memory log ───────────────────────────────────

  memory
    .command('log <memory-id>')
    .alias('history')
    .description('Show audit history for a memory (single non-empty memory id)')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate memory log <memory-id> --action edited\n' +
        '  $ savestate memory log <memory-id> --action edited,rolled_back --json\n' +
        '  $ savestate memory log <memory-id> --actor agent --since 2026-01-01\n' +
        '  $ savestate memory log <memory-id> --since 2026-01-01 --until 2026-01-31\n' +
        '  $ savestate memory log <memory-id> --page 2 --page-size 20\n' +
        '  $ savestate memory log <memory-id> --limit 20 --offset 20\n' +
        '  $ savestate memory log <memory-id> --summary\n',
    )
    .option('--limit <n>', 'Maximum number of audit events to show')
    .option('--page-size <n>', 'Alias for --limit (positive integer up to 1000)')
    .option('--offset <n>', 'Skip the first N audit events (non-negative integer up to 1000)')
    .option('--page <n>', '1-based page number (default page size: 20)')
    .option('--action <names>', 'Filter audit events by lifecycle action (comma-separated)')
    .option('--actor <id>', 'Filter audit events by actor id (single non-empty id)')
    .option('--since <date>', 'Show audit events on or after an ISO-8601 date or timestamp')
    .option('--until <date>', 'Show audit events on or before an ISO-8601 date or timestamp')
    .option('--format <format>', 'Output format: table, json, json-summary, or summary')
    .option('--json', 'Output as JSON')
    .option('--json-summary, --summary', 'Output JSON pagination metadata without audit events; --summary is the short alias (implies --json)')
    .action(async (memoryId, options) => {
      try {
        const id = parseMemoryId(memoryId);
        const filters = parseMemoryLogFilters(options);
        validateMemoryLogPagination(
          options.limit,
          options.pageSize,
          options.offset,
          options.page,
        );
        const format = resolveMemoryListFormat(
          parseMemoryListFormat(options.format),
          options.json,
          options.jsonSummary,
          false,
        );
        const config = await loadConfig();
        const storage = await resolveStorage(config);
        const passphrase = await promptPassphrase();

        await memoryLogCommand(storage, passphrase, id, {
          format: format === 'table' ? 'table' : 'json',
          includeEvents: format === 'json',
          limit: options.limit,
          pageSize: options.pageSize,
          offset: options.offset,
          page: options.page,
          action: filters.action,
          actor: filters.actor,
          since: filters.since,
          until: filters.until,
        });
      } catch (err) {
        handleError(err);
      }
    });
}

// ─── Helpers ─────────────────────────────────────────────────

import { createInterface } from 'node:readline';

async function promptPassphrase(): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    // Check for env var first
    const envPass = process.env.SAVESTATE_PASSPHRASE;
    if (envPass) {
      rl.close();
      resolve(envPass);
      return;
    }

    rl.question('Passphrase: ', (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function handleError(err: unknown): void {
  if (err instanceof Error) {
    console.error(`Error: ${err.message}`);
    if (process.env.DEBUG) {
      console.error(err.stack);
    }
  } else {
    console.error('An unexpected error occurred');
  }
  process.exit(1);
}
