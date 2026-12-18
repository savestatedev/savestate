/**
 * savestate cloud — Cloud storage commands (Pro/Team)
 *
 * Manages cloud backups through the SaveState API.
 * Requires Pro or Team subscription.
 */

import chalk from 'chalk';
import ora from 'ora';
import { existsSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { isInitialized, loadConfig } from '../config.js';
import { snapshotFilename } from '../format.js';
import { resolveStorage } from '../storage/resolve.js';
import { loadIndex } from '../index-file.js';

/** Get the snapshots directory (global ~/.savestate/snapshots/) */
function getSnapshotsDir(): string {
  return join(homedir(), '.savestate', 'snapshots');
}

const API_BASE = process.env.SAVESTATE_API_URL || 'https://savestate.dev/api';

interface CloudOptions {
  id?: string;
  adapter?: string;
  exclude?: string;
  since?: string;
  until?: string;
  label?: string;
  tag?: string;
  limit?: string;
  pageSize?: string;
  offset?: string;
  all?: boolean;
  force?: boolean;
  json?: boolean;
}

/** Parse cloud --id without treating blank or comma-separated values as a snapshot id. */
export function parseCloudId(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const id = value.trim();
  if (id.length === 0 || id.includes(',') || /\s/.test(id)) {
    throw new Error(
      `Invalid --id value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return id;
}

const CLOUD_ADAPTERS = [
  'clawdbot',
  'claude-code',
  'claude-web',
  'openai-assistants',
  'chatgpt',
  'gemini',
  'cursor',
  'windsurf',
] as const;
const CLOUD_ADAPTER_LIST = CLOUD_ADAPTERS.join(', ');

/** Parse cloud --adapter without treating unknown ids as the latest snapshot. */
export function parseCloudAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((CLOUD_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${CLOUD_ADAPTER_LIST}.`,
  );
}

/** Parse cloud --exclude without treating unknown ids as the latest snapshot. */
export function parseCloudExclude(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const adapters = value
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (
    adapters.length === 0 ||
    adapters.some((adapter) => !(CLOUD_ADAPTERS as readonly string[]).includes(adapter))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${CLOUD_ADAPTER_LIST}.`,
    );
  }

  return adapters;
}

/** Parse cloud --since without treating invalid dates as the latest snapshot. */
export function parseCloudSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  const ms = dateOnly
    ? new Date(`${normalized}T00:00:00.000Z`).getTime()
    : new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse cloud --until without treating invalid dates as the latest snapshot. */
export function parseCloudUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  const ms = dateOnly
    ? new Date(`${normalized}T23:59:59.999Z`).getTime()
    : new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse cloud --label without treating blank or comma-separated values as the latest snapshot. */
export function parseCloudLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  return label;
}

/** Parse cloud --tag without treating blank or comma-separated values as the latest snapshot. */
export function parseCloudTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  return tag;
}

const MAX_CLOUD_LIMIT = 1000;

/** Resolve the readable cloud pagination alias without silently choosing between limits. */
export function resolveCloudLimit(options: Pick<CloudOptions, 'limit' | 'pageSize'>): string | undefined {
  if (options.limit !== undefined && options.pageSize !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one limit option.');
  }
  return options.pageSize ?? options.limit;
}

/** Parse cloud --limit without treating invalid counts as the latest snapshot. */
export function parseCloudLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_CLOUD_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CLOUD_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_CLOUD_LIMIT}.`,
    );
  }
  return limit;
}

const MAX_CLOUD_OFFSET = 1000;

/** Parse cloud --offset without treating invalid skips as the latest snapshot. */
export function parseCloudOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CLOUD_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N snapshots when cloud --offset is set. */
export function selectCloudOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

const MAX_CLOUD_LIST_LIMIT = 1000;

/** Parse cloud list --limit without turning user input errors into an empty cloud inventory. */
export function parseCloudListLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_LIST_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CLOUD_LIST_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_LIST_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N cloud snapshots when --limit is set. */
export function selectCloudListSnapshots<T>(snapshots: T[], limit?: number): T[] {
  if (limit === undefined) return snapshots;
  return snapshots.slice(0, limit);
}

const MAX_CLOUD_LIST_OFFSET = 1000;

/** Parse cloud list --offset without turning user input errors into an empty cloud inventory. */
export function parseCloudListOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_LIST_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CLOUD_LIST_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_LIST_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N cloud snapshots before applying --limit. */
export function selectCloudListPage<T>(snapshots: T[], limit?: number, offset?: number): T[] {
  const page = offset === undefined ? snapshots : snapshots.slice(offset);
  return limit === undefined ? page : page.slice(0, limit);
}

const MAX_CLOUD_PULL_LIMIT = 1000;

/** Parse cloud pull --limit without turning user input errors into an empty download list. */
export function parseCloudPullLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_PULL_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CLOUD_PULL_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_PULL_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N cloud snapshots when --limit is set on pull. */
export function selectCloudPullSnapshots<T>(snapshots: T[], limit?: number): T[] {
  if (limit === undefined) return snapshots;
  return snapshots.slice(0, limit);
}

/** Skip the first N cloud snapshots before applying --limit on pull. */
export function selectCloudPullPage<T>(snapshots: T[], limit?: number, offset?: number): T[] {
  const page = offset === undefined ? snapshots : snapshots.slice(offset);
  return limit === undefined ? page : page.slice(0, limit);
}

const MAX_CLOUD_DELETE_LIMIT = 1000;

const MAX_CLOUD_DELETE_OFFSET = 1000;

/** Parse cloud delete --offset without turning invalid skips into a full delete. */
export function parseCloudDeleteOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_DELETE_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CLOUD_DELETE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CLOUD_DELETE_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse cloud delete --limit without turning user input errors into an empty delete list. */
export function parseCloudDeleteLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_DELETE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CLOUD_DELETE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CLOUD_DELETE_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N cloud snapshots when --limit is set on delete. */
export function selectCloudDeleteSnapshots<T>(snapshots: T[], limit?: number): T[] {
  if (limit === undefined) return snapshots;
  return snapshots.slice(0, limit);
}

/** Skip the first N matching cloud snapshots before applying --limit on delete. */
export function selectCloudDeletePage<T>(snapshots: T[], limit?: number, offset?: number): T[] {
  const page = offset === undefined ? snapshots : snapshots.slice(offset);
  return limit === undefined ? page : page.slice(0, limit);
}

/** Explain why a destructive page selected no snapshots without prompting for confirmation. */
export function formatCloudDeleteEmptyState(matchingCount: number, offset?: number): string {
  if (offset === undefined) return 'No snapshots selected for deletion.';

  const noun = matchingCount === 1 ? 'snapshot' : 'snapshots';
  return `No snapshots selected: --offset ${offset} skips past ${matchingCount} matching ${noun}.`;
}

/** Resolve cloud push --adapter/--exclude/--since/--until/--label/--tag/--limit/--offset/--id/--all to the local snapshots that should upload. */
export function resolveCloudPushSnapshots<
  T extends { id: string; timestamp: string; adapter?: string; label?: string; tags?: string[] },
>(
  snapshots: T[],
  options: { id?: string; adapter?: string; exclude?: string; since?: string; until?: string; label?: string; tag?: string; limit?: string; offset?: string; all?: boolean },
): T[] {
  const id = parseCloudId(options.id);
  const adapter = parseCloudAdapter(options.adapter);
  const exclude = parseCloudExclude(options.exclude);
  const since = parseCloudSince(options.since);
  const until = parseCloudUntil(options.until);
  const label = parseCloudLabel(options.label);
  const tag = parseCloudTag(options.tag);
  const limit = parseCloudLimit(options.limit);
  const offset = parseCloudOffset(options.offset);

  let matches = snapshots;
  if (adapter !== undefined) {
    matches = matches.filter((entry) => entry.adapter === adapter);
  }
  if (exclude !== undefined) {
    matches = matches.filter((entry) => !exclude.includes(entry.adapter ?? ''));
  }
  if (since !== undefined) {
    matches = matches.filter((entry) => new Date(entry.timestamp).getTime() >= since);
  }
  if (until !== undefined) {
    matches = matches.filter((entry) => new Date(entry.timestamp).getTime() <= until);
  }
  if (label !== undefined) {
    matches = matches.filter((entry) => entry.label === label);
  }
  if (tag !== undefined) {
    matches = matches.filter((entry) => (entry.tags ?? []).includes(tag));
  }
  if (id !== undefined) {
    matches = matches.filter((entry) => entry.id === id || entry.id.startsWith(id));
    if (limit !== undefined || offset !== undefined) {
      matches = selectCloudOffsetEntries(
        [...matches].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
        offset,
      );
      return limit !== undefined ? matches.slice(0, limit) : matches;
    }
    return matches;
  }
  if (limit !== undefined || offset !== undefined) {
    matches = selectCloudOffsetEntries(
      [...matches].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
      offset,
    );
    if (limit !== undefined) {
      return matches.slice(0, limit);
    }
    if (options.all) {
      return matches;
    }
    return matches.slice(0, 1);
  }
  if (options.all) {
    return matches;
  }
  if (adapter !== undefined || exclude !== undefined || since !== undefined || until !== undefined || label !== undefined || tag !== undefined) {
    matches = [...matches].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    return matches.slice(0, 1);
  }
  return matches.length > 0 ? [matches[matches.length - 1]] : [];
}

const CLOUD_SUBCOMMANDS = ['push', 'pull', 'list', 'delete'] as const;
export type CloudSubcommand = (typeof CLOUD_SUBCOMMANDS)[number];
const CLOUD_SUBCOMMAND_LIST = CLOUD_SUBCOMMANDS.join(', ');

/** Parse cloud subcommand without treating blank or comma-separated values as an action. */
export function parseCloudSubcommand(value: string | undefined): CloudSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty cloud subcommand (${CLOUD_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty cloud subcommand (${CLOUD_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((CLOUD_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as CloudSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty cloud subcommand (${CLOUD_SUBCOMMAND_LIST}).`,
  );
}

export interface CloudSnapshotJson {
  id: string;
  size: number;
  createdAt: string;
}

export interface CloudListResult {
  tier: string;
  cloudStorageUsed: number;
  cloudStorageLimit: number;
  snapshots: CloudSnapshotJson[];
  total?: number;
  offset?: number;
  limit?: number;
}

export interface CloudListGuidance {
  action: 'next' | 'previous' | 'retry' | null;
  offset: number | null;
}

export function formatCloudListJson(result: CloudListResult): string {
  const total = result.total ?? result.snapshots.length;
  const offset = result.offset ?? 0;
  const limit = result.limit ?? null;
  const shown = result.snapshots.length;
  const hasMore = limit !== null && offset + shown < total;
  const remaining = Math.max(0, total - offset - shown);
  const page = limit !== null && total > 0 ? Math.floor(offset / limit) + 1 : null;
  const totalPages = limit !== null ? Math.ceil(total / limit) : null;
  const emptyReason = shown > 0 ? null : total === 0 ? 'collection' : 'page';
  const hasPrevious = offset > 0 && limit !== null;
  const suggestedOffset = emptyReason === 'page' && limit !== null
    ? Math.floor((total - 1) / limit) * limit
    : null;
  const guidance: CloudListGuidance = emptyReason === 'page'
    ? { action: 'retry', offset: suggestedOffset }
    : hasMore
      ? { action: 'next', offset: offset + shown }
      : hasPrevious
        ? { action: 'previous', offset: Math.max(0, offset - limit) }
        : { action: null, offset: null };

  return JSON.stringify(
    {
      found: shown > 0,
      total,
      shown,
      remaining,
      offset,
      limit,
      page,
      pageSize: limit,
      totalPages,
      hasPrevious,
      hasMore,
      nextOffset: hasMore ? offset + shown : null,
      previousOffset: hasPrevious
        ? suggestedOffset ?? Math.max(0, offset - limit)
        : null,
      suggestedOffset,
      guidance,
      emptyReason,
      tier: result.tier,
      cloudStorageUsed: result.cloudStorageUsed,
      cloudStorageLimit: result.cloudStorageLimit,
      snapshots: result.snapshots,
    },
    null,
    2,
  );
}

/** Describe the visible cloud-list range for human-readable pagination. */
export function formatCloudListRange(total: number, offset: number, shown: number, limit?: number): string {
  if (limit === undefined) return `${shown} snapshot(s) in cloud`;
  if (shown === 0) return `No snapshots shown (offset ${offset} is past ${total} snapshot(s))`;

  const first = offset + 1;
  const last = offset + shown;
  return `Showing snapshots ${first}-${last} of ${total}`;
}

/** Explain how to recover when a stale cloud-list offset skips past every snapshot. */
export function formatCloudListEmptyState(
  total: number,
  offset: number,
  limit?: number,
  pageSizeFlag: '--limit' | '--page-size' = '--limit',
): string {
  const suggestedOffset = limit !== undefined && limit > 0
    ? Math.floor((total - 1) / limit) * limit
    : 0;
  const retry = limit === undefined || pageSizeFlag === '--limit'
    ? `--offset ${suggestedOffset}`
    : `--offset ${suggestedOffset} ${pageSizeFlag} ${limit}`;
  return `No snapshots shown: offset ${offset} skips past ${total} ${
    total === 1 ? 'snapshot' : 'snapshots'
  }. Try ${retry} to open the nearest available page.`;
}

/** Describe how an interactive user can move through cloud-list pages. */
export function formatCloudListNavigation(
  total: number,
  offset: number,
  shown: number,
  limit?: number,
  pageSizeFlag: '--limit' | '--page-size' = '--limit',
): string[] {
  if (limit === undefined) return [];

  const hints: string[] = [];
  if (shown === 0) {
    if (total > 0) {
      const suggestedOffset = Math.floor((total - 1) / limit) * limit;
      hints.push(`Try --offset ${suggestedOffset} ${pageSizeFlag} ${limit} to view an available page.`);
    }
    return hints;
  }

  if (offset > 0) {
    hints.push(`Previous page: use --offset ${Math.max(0, offset - limit)} ${pageSizeFlag} ${limit}.`);
  }
  if (offset + shown < total) {
    hints.push(`Next page: use --offset ${offset + shown} ${pageSizeFlag} ${limit}.`);
  }
  return hints;
}

export interface CloudListMissingJson {
  found: false;
  total: 0;
  shown: 0;
}

export function formatCloudListMissingJson(): string {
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

export interface CloudPushSnapshotJson {
  id: string;
  uploaded: boolean;
}

export interface CloudPushResult {
  pushed: number;
  failed: number;
  all: boolean;
  snapshots: CloudPushSnapshotJson[];
}

export function formatCloudPushJson(result: CloudPushResult): string {
  return JSON.stringify(
    {
      found: result.snapshots.length > 0,
      pushed: result.pushed,
      failed: result.failed,
      all: result.all,
      snapshots: result.snapshots,
    },
    null,
    2,
  );
}

export interface CloudDeleteSnapshotJson {
  id: string;
  deleted: boolean;
}

export interface CloudDeleteResult {
  deleted: number;
  failed: number;
  all: boolean;
  snapshots: CloudDeleteSnapshotJson[];
}

export function formatCloudDeleteJson(result: CloudDeleteResult): string {
  return JSON.stringify(
    {
      found: result.snapshots.length > 0,
      deleted: result.deleted,
      failed: result.failed,
      all: result.all,
      snapshots: result.snapshots,
    },
    null,
    2,
  );
}

export interface CloudDeleteMissingJson {
  found: false;
  id: string;
  deleted: 0;
  failed: 0;
}

export function formatCloudDeleteMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      deleted: 0,
      failed: 0,
    },
    null,
    2,
  );
}

export interface CloudPushMissingJson {
  found: false;
  id: string;
  pushed: 0;
  failed: 0;
}

export function formatCloudPushMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      pushed: 0,
      failed: 0,
    },
    null,
    2,
  );
}

export interface CloudPullSnapshotJson {
  id: string;
  downloaded: boolean;
  skipped: boolean;
}

export interface CloudPullResult {
  pulled: number;
  failed: number;
  skipped: number;
  all: boolean;
  snapshots: CloudPullSnapshotJson[];
}

export function formatCloudPullJson(result: CloudPullResult): string {
  return JSON.stringify(
    {
      found: result.snapshots.length > 0,
      pulled: result.pulled,
      failed: result.failed,
      skipped: result.skipped,
      all: result.all,
      snapshots: result.snapshots,
    },
    null,
    2,
  );
}

export interface CloudPullMissingJson {
  found: false;
  id: string;
  pulled: 0;
  failed: 0;
  skipped: 0;
}

export function formatCloudPullMissingJson(id: string): string {
  return JSON.stringify(
    {
      found: false,
      id,
      pulled: 0,
      failed: 0,
      skipped: 0,
    },
    null,
    2,
  );
}

interface SubscriptionStatus {
  valid: boolean;
  tier?: string;
  error?: string;
  cloudStorageUsed?: number;
  cloudStorageLimit?: number;
}

/**
 * Verify subscription is Pro or Team
 */
async function verifySubscription(): Promise<SubscriptionStatus> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  if (!apiKey) {
    return { valid: false, error: 'Not logged in. Run `savestate login` first.' };
  }

  try {
    const res = await fetch(`${API_BASE}/account`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      return { valid: false, error: 'Could not verify subscription.' };
    }

    const data = await res.json() as Record<string, unknown>;
    const tier = (data.tier as string || 'free').toLowerCase();
    const storage = data.storage as { used?: number; limit?: number } || {};
    const cloudStorageUsed = storage.used || 0;
    const cloudStorageLimit = storage.limit || 0;

    if (tier === 'pro' || tier === 'team') {
      return { valid: true, tier, cloudStorageUsed, cloudStorageLimit };
    }

    return { 
      valid: false, 
      tier, 
      error: 'Cloud storage requires a Pro or Team subscription.' 
    };
  } catch {
    return { valid: false, error: 'Could not verify subscription. Check your internet connection.' };
  }
}

/**
 * Upload snapshot to cloud via proxy API
 */
async function uploadToCloud(snapshotId: string, data: Buffer): Promise<{ success: boolean; error?: string }> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  try {
    const key = `snapshots/${snapshotId}.saf.enc`;
    const res = await fetch(`${API_BASE}/storage?key=${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/octet-stream',
      },
      body: data,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string };
      return { success: false, error: body.error || `HTTP ${res.status}` };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Upload failed' };
  }
}

/**
 * Download snapshot from cloud via proxy API
 */
async function downloadFromCloud(snapshotId: string): Promise<Buffer | null> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  try {
    const key = `snapshots/${snapshotId}.saf.enc`;
    const res = await fetch(`${API_BASE}/storage?key=${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * Delete snapshot from cloud
 */
async function deleteFromCloud(snapshotId: string): Promise<boolean> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  try {
    const key = `snapshots/${snapshotId}.saf.enc`;
    const res = await fetch(`${API_BASE}/storage?key=${encodeURIComponent(key)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * List cloud snapshots from API
 */
async function listCloudSnapshots(): Promise<Array<{ id: string; size: number; createdAt: string }>> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  try {
    const res = await fetch(`${API_BASE}/storage?list=true`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) return [];
    const data = await res.json() as { items: Array<{ key: string; size: number; lastModified: string }> };
    
    // Transform API response to expected format
    return (data.items || []).map(item => ({
      id: item.key.replace('snapshots/', '').replace('.saf.enc', ''),
      size: item.size,
      createdAt: item.lastModified,
    }));
  } catch {
    return [];
  }
}

/**
 * Push local snapshots to cloud
 */
export async function cloudPushCommand(options: CloudOptions): Promise<void> {
  const id = parseCloudId(options.id);
  const adapter = parseCloudAdapter(options.adapter);
  const exclude = parseCloudExclude(options.exclude);
  const since = parseCloudSince(options.since);
  const until = parseCloudUntil(options.until);
  const label = parseCloudLabel(options.label);
  const tag = parseCloudTag(options.tag);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatCloudPushMissingJson(id ?? ''));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  // Verify subscription
  const spinner = options.json ? null : ora('Verifying subscription...').start();
  const sub = await verifySubscription();

  if (!sub.valid) {
    spinner?.fail('Subscription required');
    console.log();
    console.log(chalk.red(`  ${sub.error}`));
    if (sub.tier === 'free') {
      console.log();
      console.log(chalk.dim('  Upgrade at: https://savestate.dev/#pricing'));
    }
    process.exit(1);
  }

  spinner?.succeed(`Subscription verified (${sub.tier})`);

  // Show storage usage
  if (!options.json && sub.cloudStorageLimit) {
    const usedMB = Math.round((sub.cloudStorageUsed || 0) / 1024 / 1024);
    const limitMB = Math.round(sub.cloudStorageLimit / 1024 / 1024);
    console.log(chalk.dim(`  Cloud storage: ${usedMB} MB / ${limitMB} MB`));
  }
  if (!options.json) {
    console.log();
  }

  // Get local snapshots
  const index = await loadIndex();
  const entries = index.snapshots || [];

  if (entries.length === 0) {
    if (options.json) {
      if (id || adapter || exclude || since !== undefined || until !== undefined || label || tag) {
        console.log(formatCloudPushMissingJson(id ?? adapter ?? options.exclude ?? options.since ?? options.until ?? label ?? tag ?? ''));
        return;
      }
      console.log(formatCloudPushJson({ pushed: 0, failed: 0, all: Boolean(options.all), snapshots: [] }));
      return;
    }
    console.log(chalk.yellow('No local snapshots to push.'));
    console.log(chalk.dim('  Run `savestate snapshot` to create one.'));
    process.exit(0);
  }

  const toPush = resolveCloudPushSnapshots(entries, {
    id: options.id,
    adapter: options.adapter,
    exclude: options.exclude,
    since: options.since,
    until: options.until,
    label: options.label,
    tag: options.tag,
    limit: options.limit,
    offset: options.offset,
    all: options.all,
  });
  if ((id || adapter || exclude || since !== undefined || until !== undefined || label || tag) && toPush.length === 0) {
    if (options.json) {
      console.log(formatCloudPushMissingJson(id ?? adapter ?? options.exclude ?? options.since ?? options.until ?? label ?? tag ?? ''));
      return;
    }
    console.log(chalk.red(`Snapshot not found: ${id ?? adapter ?? options.exclude ?? options.since ?? options.until ?? label ?? tag}`));
    process.exit(1);
  }

  if (!options.json) {
    console.log(chalk.blue(`Pushing ${toPush.length} snapshot(s) to cloud...`));
    console.log();
  }

  const storage = resolveStorage(await loadConfig());
  const snapshots: CloudPushSnapshotJson[] = [];
  let success = 0;
  let failed = 0;

  for (const entry of toPush) {
    const filename = snapshotFilename(entry.id);

    if (!(await storage.exists(filename))) {
      if (!options.json) {
        console.log(chalk.yellow(`  ⚠ ${entry.id.slice(0, 8)} — file not found, skipping`));
      }
      snapshots.push({ id: entry.id, uploaded: false });
      failed++;
      continue;
    }

    const uploadSpinner = options.json
      ? null
      : ora(`  Uploading ${entry.id.slice(0, 8)}... (${Math.round(entry.size / 1024)} KB)`).start();

    try {
      // Read and upload the file through the proxy API
      const fileBuffer = await storage.get(filename);
      const result = await uploadToCloud(entry.id, fileBuffer);

      if (!result.success) {
        uploadSpinner?.fail(`  ${entry.id.slice(0, 8)} — ${result.error || 'upload failed'}`);
        snapshots.push({ id: entry.id, uploaded: false });
        failed++;
        continue;
      }

      uploadSpinner?.succeed(`  ${entry.id.slice(0, 8)} — uploaded`);
      snapshots.push({ id: entry.id, uploaded: true });
      success++;
    } catch (err) {
      uploadSpinner?.fail(`  ${entry.id.slice(0, 8)} — ${err instanceof Error ? err.message : 'failed'}`);
      snapshots.push({ id: entry.id, uploaded: false });
      failed++;
    }
  }

  if (options.json) {
    console.log(formatCloudPushJson({
      pushed: success,
      failed,
      all: Boolean(options.all),
      snapshots,
    }));
    return;
  }

  console.log();
  if (success > 0) {
    console.log(chalk.green(`✓ Pushed ${success} snapshot(s) to cloud`));
  }
  if (failed > 0) {
    console.log(chalk.yellow(`⚠ ${failed} snapshot(s) failed`));
  }
}

/**
 * Pull snapshots from cloud
 */
export async function cloudPullCommand(options: CloudOptions): Promise<void> {
  const id = parseCloudId(options.id);
  const limit = parseCloudPullLimit(options.limit);
  const offset = parseCloudOffset(options.offset);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatCloudPullMissingJson(id ?? ''));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  // Verify subscription
  const spinner = options.json ? null : ora('Verifying subscription...').start();
  const sub = await verifySubscription();

  if (!sub.valid) {
    spinner?.fail('Subscription required');
    console.log();
    console.log(chalk.red(`  ${sub.error}`));
    process.exit(1);
  }

  spinner?.succeed(`Subscription verified (${sub.tier})`);
  if (!options.json) {
    console.log();
  }

  // Get cloud snapshots
  const listSpinner = options.json ? null : ora('Fetching cloud snapshots...').start();
  const cloudSnapshots = await listCloudSnapshots();
  listSpinner?.stop();

  if (cloudSnapshots.length === 0) {
    if (options.json) {
      if (id) {
        console.log(formatCloudPullMissingJson(id));
        return;
      }
      console.log(formatCloudPullJson({ pulled: 0, failed: 0, skipped: 0, all: Boolean(options.all), snapshots: [] }));
      return;
    }
    console.log(chalk.yellow('No snapshots in cloud storage.'));
    console.log(chalk.dim('  Run `savestate cloud push` to upload snapshots.'));
    process.exit(0);
  }

  // Filter
  let toPull = cloudSnapshots;
  if (id) {
    toPull = cloudSnapshots.filter(s => s.id === id || s.id.startsWith(id));
    if (toPull.length === 0) {
      if (options.json) {
        console.log(formatCloudPullMissingJson(id));
        return;
      }
      console.log(chalk.red(`Snapshot not found in cloud: ${id}`));
      process.exit(1);
    }
  } else if (!options.all && limit === undefined && offset === undefined) {
    toPull = [cloudSnapshots[cloudSnapshots.length - 1]];
  }
  toPull = selectCloudPullPage(toPull, limit, offset);

  if (!options.json) {
    console.log(chalk.blue(`Pulling ${toPull.length} snapshot(s) from cloud...`));
    console.log();
  }

  const snapshotsDir = getSnapshotsDir();
  const snapshots: CloudPullSnapshotJson[] = [];
  let success = 0;
  let failed = 0;
  let skipped = 0;

  for (const snap of toPull) {
    const filePath = join(snapshotsDir, `${snap.id}.saf.enc`);
    
    if (existsSync(filePath) && !options.force) {
      if (!options.json) {
        console.log(chalk.dim(`  ⏭ ${snap.id.slice(0, 8)} — already exists locally`));
      }
      snapshots.push({ id: snap.id, downloaded: false, skipped: true });
      skipped++;
      continue;
    }

    const dlSpinner = options.json
      ? null
      : ora(`  Downloading ${snap.id.slice(0, 8)}...`).start();

    try {
      const data = await downloadFromCloud(snap.id);
      if (!data) {
        dlSpinner?.fail(`  ${snap.id.slice(0, 8)} — download failed`);
        snapshots.push({ id: snap.id, downloaded: false, skipped: false });
        failed++;
        continue;
      }

      const fileStream = createWriteStream(filePath);
      fileStream.write(data);
      fileStream.end();

      dlSpinner?.succeed(`  ${snap.id.slice(0, 8)} — downloaded`);
      snapshots.push({ id: snap.id, downloaded: true, skipped: false });
      success++;
    } catch (err) {
      dlSpinner?.fail(`  ${snap.id.slice(0, 8)} — ${err instanceof Error ? err.message : 'failed'}`);
      snapshots.push({ id: snap.id, downloaded: false, skipped: false });
      failed++;
    }
  }

  if (options.json) {
    console.log(formatCloudPullJson({
      pulled: success,
      failed,
      skipped,
      all: Boolean(options.all),
      snapshots,
    }));
    return;
  }

  console.log();
  console.log(chalk.green(`✓ Pulled ${success} snapshot(s) from cloud`));
}

/**
 * List cloud snapshots
 */
export async function cloudListCommand(options: CloudOptions = {}): Promise<void> {
  const limit = parseCloudListLimit(options.limit);
  const offset = parseCloudListOffset(options.offset);
  const pageSizeFlag = options.pageSize === undefined ? '--limit' : '--page-size';

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatCloudListMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const spinner = options.json ? null : ora('Verifying subscription...').start();
  const sub = await verifySubscription();

  if (!sub.valid) {
    spinner?.fail('Subscription required');
    console.log();
    console.log(chalk.red(`  ${sub.error}`));
    process.exit(1);
  }

  if (spinner) {
    spinner.text = 'Fetching cloud snapshots...';
  }
  const allSnapshots = await listCloudSnapshots();
  const snapshots = selectCloudListPage(allSnapshots, limit, offset);
  spinner?.stop();

  if (options.json) {
    console.log(
      formatCloudListJson({
        tier: sub.tier ?? 'unknown',
        cloudStorageUsed: sub.cloudStorageUsed ?? 0,
        cloudStorageLimit: sub.cloudStorageLimit ?? 0,
        snapshots,
        total: allSnapshots.length,
        offset: offset ?? 0,
        limit,
      }),
    );
    return;
  }

  console.log(chalk.blue(`Cloud Storage (${sub.tier})`));
  
  if (sub.cloudStorageLimit) {
    const usedMB = Math.round((sub.cloudStorageUsed || 0) / 1024 / 1024);
    const limitMB = Math.round(sub.cloudStorageLimit / 1024 / 1024);
    const pct = Math.round((sub.cloudStorageUsed || 0) / sub.cloudStorageLimit * 100);
    console.log(chalk.dim(`  Usage: ${usedMB} MB / ${limitMB} MB (${pct}%)`));
  }
  console.log();

  if (snapshots.length === 0) {
    if (allSnapshots.length === 0) {
      console.log(chalk.yellow('  No snapshots in cloud.'));
      console.log(chalk.dim('  Run `savestate cloud push` to upload.'));
    } else {
      console.log(chalk.yellow(`  ${formatCloudListEmptyState(allSnapshots.length, offset ?? 0, limit, pageSizeFlag)}`));
    }
    console.log();
    console.log(chalk.dim(`  ${formatCloudListRange(allSnapshots.length, offset ?? 0, snapshots.length, limit)}`));
    for (const hint of formatCloudListNavigation(allSnapshots.length, offset ?? 0, snapshots.length, limit, pageSizeFlag)) {
      console.log(chalk.dim(`  ${hint}`));
    }
    return;
  }

  console.log(chalk.dim('  ID         Size       Date'));
  console.log(chalk.dim('  ─────────  ─────────  ──────────────────'));
  
  for (const snap of snapshots) {
    const sizeKB = Math.round(snap.size / 1024);
    const date = new Date(snap.createdAt).toLocaleDateString();
    console.log(`  ${snap.id.slice(0, 8)}   ${String(sizeKB).padStart(6)} KB   ${date}`);
  }
  
  console.log();
  console.log(chalk.dim(`  ${formatCloudListRange(allSnapshots.length, offset ?? 0, snapshots.length, limit)}`));
  for (const hint of formatCloudListNavigation(allSnapshots.length, offset ?? 0, snapshots.length, limit, pageSizeFlag)) {
    console.log(chalk.dim(`  ${hint}`));
  }
}

/**
 * Delete cloud snapshots
 */
export async function cloudDeleteCommand(options: CloudOptions): Promise<void> {
  const id = parseCloudId(options.id);
  const limit = parseCloudDeleteLimit(options.limit);
  const offset = parseCloudDeleteOffset(options.offset);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatCloudDeleteMissingJson(id ?? ''));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  if (!id && !options.all) {
    console.log(chalk.red('✗ Specify --id <snapshot> or --all to delete'));
    process.exit(1);
  }

  // Verify subscription
  const spinner = options.json ? null : ora('Verifying subscription...').start();
  const sub = await verifySubscription();

  if (!sub.valid) {
    spinner?.fail('Subscription required');
    console.log();
    console.log(chalk.red(`  ${sub.error}`));
    process.exit(1);
  }

  if (spinner) {
    spinner.text = 'Fetching cloud snapshots...';
  }
  const cloudSnapshots = await listCloudSnapshots();
  spinner?.stop();

  if (cloudSnapshots.length === 0) {
    if (options.json) {
      if (id) {
        console.log(formatCloudDeleteMissingJson(id));
        return;
      }
      console.log(formatCloudDeleteJson({ deleted: 0, failed: 0, all: Boolean(options.all), snapshots: [] }));
      return;
    }
    console.log(chalk.yellow('No snapshots in cloud storage.'));
    process.exit(0);
  }

  // Filter
  let toDelete = cloudSnapshots;
  if (id) {
    toDelete = cloudSnapshots.filter(s => s.id === id || s.id.startsWith(id));
    if (toDelete.length === 0) {
      if (options.json) {
        console.log(formatCloudDeleteMissingJson(id));
        return;
      }
      console.log(chalk.red(`Snapshot not found in cloud: ${id}`));
      process.exit(1);
    }
  }
  const matchingSnapshotCount = toDelete.length;
  toDelete = selectCloudDeletePage(toDelete, limit, offset);

  if (toDelete.length === 0) {
    const message = formatCloudDeleteEmptyState(matchingSnapshotCount, offset);
    if (options.json) {
      console.log(formatCloudDeleteJson({ deleted: 0, failed: 0, all: Boolean(options.all), snapshots: [] }));
      return;
    }
    console.log(chalk.yellow(message));
    return;
  }

  // Confirm deletion (JSON mode is non-interactive)
  if (!options.force && !options.json) {
    const readline = await import('node:readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const answer = await new Promise<string>((resolve) => {
      rl.question(chalk.yellow(`  Delete ${toDelete.length} snapshot(s) from cloud? [y/N] `), (ans) => {
        rl.close();
        resolve(ans.trim().toLowerCase());
      });
    });

    if (answer !== 'y' && answer !== 'yes') {
      console.log(chalk.dim('  Cancelled.'));
      process.exit(0);
    }
  }

  if (!options.json) {
    console.log();
    console.log(chalk.blue(`Deleting ${toDelete.length} snapshot(s)...`));
    console.log();
  }

  const snapshots: CloudDeleteSnapshotJson[] = [];
  let success = 0;
  let failed = 0;
  for (const snap of toDelete) {
    const delSpinner = options.json
      ? null
      : ora(`  Deleting ${snap.id.slice(0, 8)}...`).start();
    const ok = await deleteFromCloud(snap.id);
    if (ok) {
      delSpinner?.succeed(`  ${snap.id.slice(0, 8)} — deleted`);
      snapshots.push({ id: snap.id, deleted: true });
      success++;
    } else {
      delSpinner?.fail(`  ${snap.id.slice(0, 8)} — failed`);
      snapshots.push({ id: snap.id, deleted: false });
      failed++;
    }
  }

  if (options.json) {
    console.log(formatCloudDeleteJson({
      deleted: success,
      failed,
      all: Boolean(options.all),
      snapshots,
    }));
    return;
  }

  console.log();
  console.log(chalk.green(`✓ Deleted ${success} snapshot(s) from cloud`));
}

/**
 * Main cloud command handler
 */
export async function cloudCommand(rawSubcommand: string, options: CloudOptions): Promise<void> {
  const subcommand = parseCloudSubcommand(rawSubcommand);
  parseCloudAdapter(options.adapter);
  parseCloudExclude(options.exclude);
  parseCloudUntil(options.until);
  parseCloudLabel(options.label);
  parseCloudTag(options.tag);
  const limit = resolveCloudLimit(options);
  parseCloudLimit(limit, options.pageSize === undefined ? '--limit' : '--page-size');
  parseCloudOffset(options.offset);
  const resolvedOptions = { ...options, limit };
  switch (subcommand) {
    case 'push':
      await cloudPushCommand(resolvedOptions);
      break;
    case 'pull':
      await cloudPullCommand(resolvedOptions);
      break;
    case 'list':
      await cloudListCommand(resolvedOptions);
      break;
    case 'delete':
      await cloudDeleteCommand(resolvedOptions);
      break;
  }
}
