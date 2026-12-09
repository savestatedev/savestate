/**
 * savestate restore [snapshot-id] — Restore from a snapshot
 */

import chalk from 'chalk';
import ora from 'ora';
import { isInitialized, loadConfig } from '../config.js';
import { getLatestEntry, loadIndex } from '../index-file.js';
import { restoreSnapshot, type RestoreResult } from '../restore.js';
import { resolveStorage } from '../storage/resolve.js';
import { detectAdapter, getAdapter } from '../adapters/registry.js';
import { getPassphrase } from '../passphrase.js';

interface RestoreOptions {
  to?: string;
  dryRun?: boolean;
  include?: string;
  exclude?: string;
  adapter?: string;
  since?: string;
  until?: string;
  tag?: string;
  label?: string;
  limit?: string;
  pageSize?: string;
  offset?: string;
  json?: boolean;
}

const VALID_INCLUDE = ['identity', 'memory', 'conversations'] as const;
type RestoreIncludeCategory = (typeof VALID_INCLUDE)[number];
const RESTORE_INCLUDE_LIST = VALID_INCLUDE.join(', ');
const RESTORE_ADAPTERS = [
  'clawdbot',
  'claude-code',
  'claude-web',
  'openai-assistants',
  'chatgpt',
  'gemini',
  'cursor',
  'windsurf',
] as const;
const RESTORE_ADAPTER_LIST = RESTORE_ADAPTERS.join(', ');

/** Parse restore snapshot-id without decrypting archives for blank or comma-separated ids. */
export function parseRestoreId(value: string | undefined): string {
  if (value === undefined) {
    return 'latest';
  }

  const id = value.trim();
  if (id.length === 0 || id.includes(',') || /\s/.test(id)) {
    throw new Error(
      `Invalid snapshot id "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return id;
}

/** Parse restore --to without treating unknown adapters as a process.exit. */
export function parseRestoreTo(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((RESTORE_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --to value "${value}". Expected one of: ${RESTORE_ADAPTER_LIST}.`,
  );
}

/** Parse restore --include without silently restoring unknown categories. */
export function parseRestoreInclude(
  value: string | undefined,
): RestoreIncludeCategory[] | undefined {
  if (value === undefined) return undefined;

  const categories = value
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);

  if (
    categories.length === 0 ||
    categories.some((token) => !(VALID_INCLUDE as readonly string[]).includes(token))
  ) {
    throw new Error(
      `Invalid --include value "${value}". Expected one or more of: ${RESTORE_INCLUDE_LIST}.`,
    );
  }

  return categories as RestoreIncludeCategory[];
}

/** Parse restore --exclude without silently skipping unknown categories. */
export function parseRestoreExclude(
  value: string | undefined,
): RestoreIncludeCategory[] | undefined {
  if (value === undefined) return undefined;

  const categories = value
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);

  if (
    categories.length === 0 ||
    categories.some((token) => !(VALID_INCLUDE as readonly string[]).includes(token))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${RESTORE_INCLUDE_LIST}.`,
    );
  }

  return categories as RestoreIncludeCategory[];
}

/** Parse restore --adapter without treating unknown ids as a missing snapshot. */
export function parseRestoreAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((RESTORE_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${RESTORE_ADAPTER_LIST}.`,
  );
}

/** Parse restore --since without treating invalid dates as a missing snapshot. */
export function parseRestoreSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse restore --until without treating invalid dates as a missing snapshot. */
export function parseRestoreUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse restore --tag without treating blank or comma-separated values as a missing snapshot. */
export function parseRestoreTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  return tag;
}

/** Parse restore --label without treating blank or comma-separated values as a missing snapshot. */
export function parseRestoreLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  return label;
}

const MAX_RESTORE_LIMIT = 1000;
const MAX_RESTORE_OFFSET = 1000;

/** Parse restore result counts without treating invalid values as a missing snapshot. */
export function parseRestoreLimit(
  value: string | undefined,
  optionName = '--limit',
): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESTORE_LIMIT) {
    throw new Error(
      `Invalid ${optionName} value "${value}". Expected a positive integer up to ${MAX_RESTORE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve restore's readable page-size alias without allowing ambiguous limits. */
export function resolveRestoreLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue !== undefined
    ? parseRestoreLimit(pageSizeValue, '--page-size')
    : parseRestoreLimit(limitValue);
}

/** Show the selector that was actually supplied when no restore snapshot matches. */
export function formatRestoreNotFoundSelector(options: {
  adapter?: string;
  label?: string;
  tag?: string;
  since?: string;
  until?: string;
  limit?: string;
  pageSize?: string;
  offset?: string;
}): string | undefined {
  return options.adapter ?? options.label ?? options.tag ?? options.since ?? options.until
    ?? options.limit ?? options.pageSize ?? options.offset;
}

/** Parse restore --offset without treating invalid skips as a missing snapshot. */
export function parseRestoreOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_RESTORE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_RESTORE_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N snapshots when restore --offset is set. */
export function selectRestoreOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Resolve restore --adapter/--tag/--label/--since/--until/--limit/--offset (and optional snapshot id) to the newest matching snapshot. */
export function resolveRestoreSnapshot(
  snapshots: Array<{ id: string; timestamp: string; adapter?: string; label?: string; tags?: string[] }>,
  options: { snapshot?: string; adapter?: string; label?: string; tag?: string; since?: string; until?: string; limit?: string; pageSize?: string; offset?: string },
): string | undefined {
  const snapshotId = parseRestoreId(options.snapshot);
  const adapter = parseRestoreAdapter(options.adapter);
  const label = parseRestoreLabel(options.label);
  const tag = parseRestoreTag(options.tag);
  const since = parseRestoreSince(options.since);
  const until = parseRestoreUntil(options.until);
  const limit = resolveRestoreLimit(options.limit, options.pageSize);
  const offset = parseRestoreOffset(options.offset);
  if (
    adapter === undefined &&
    label === undefined &&
    tag === undefined &&
    since === undefined &&
    until === undefined &&
    limit === undefined &&
    offset === undefined
  ) {
    return snapshotId;
  }

  let matches = snapshots.filter((entry) => {
    if (adapter !== undefined && entry.adapter !== adapter) return false;
    if (label !== undefined && entry.label !== label) return false;
    if (tag !== undefined && !(entry.tags ?? []).includes(tag)) return false;
    if (since !== undefined && new Date(entry.timestamp).getTime() < since) return false;
    if (until !== undefined && new Date(entry.timestamp).getTime() > until) return false;
    return true;
  });
  matches = selectRestoreOffsetEntries(
    [...matches].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
    offset,
  );
  if (limit !== undefined) {
    matches = matches.slice(0, limit);
  }
  if (snapshotId !== 'latest') {
    matches = matches.filter((entry) => entry.id === snapshotId);
  }
  return matches[0]?.id;
}

export function formatRestoreResultJson(result: RestoreResult, extra?: { dryRun?: boolean }): string {
  return JSON.stringify(
    {
      found: true,
      snapshotId: result.snapshotId,
      timestamp: result.timestamp,
      platform: result.platform,
      adapter: result.adapter,
      label: result.label ?? null,
      memoryCount: result.memoryCount,
      conversationCount: result.conversationCount,
      hasIdentity: result.hasIdentity,
      stateEventCount: result.stateEventCount,
      dryRun: extra?.dryRun ?? false,
    },
    null,
    2,
  );
}

export interface RestoreMissingJson {
  found: false;
  snapshotId: string;
  timestamp: null;
  platform: null;
  hasIdentity: false;
}

export function formatRestoreMissingJson(snapshotId: string): string {
  return JSON.stringify(
    {
      found: false,
      snapshotId,
      timestamp: null,
      platform: null,
      hasIdentity: false,
    },
    null,
    2,
  );
}

export async function restoreCommand(snapshotId: string | undefined, options: RestoreOptions): Promise<void> {
  const adapter = parseRestoreAdapter(options.adapter);
  const label = parseRestoreLabel(options.label);
  const tag = parseRestoreTag(options.tag);
  const since = parseRestoreSince(options.since);
  const until = parseRestoreUntil(options.until);
  const limit = resolveRestoreLimit(options.limit, options.pageSize);
  const offset = parseRestoreOffset(options.offset);
  let resolvedId = parseRestoreId(snapshotId);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatRestoreMissingJson(resolvedId));
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const include = parseRestoreInclude(options.include);
  const exclude = parseRestoreExclude(options.exclude);
  const categories = exclude
    ? (include ?? [...VALID_INCLUDE]).filter((category) => !exclude.includes(category))
    : include;
  const to = parseRestoreTo(options.to);

  if (
    adapter !== undefined ||
    label !== undefined ||
    tag !== undefined ||
    since !== undefined ||
    until !== undefined ||
    limit !== undefined ||
    offset !== undefined
  ) {
    const matched = resolveRestoreSnapshot((await loadIndex()).snapshots, {
      snapshot: snapshotId,
      adapter: options.adapter,
      label: options.label,
      tag: options.tag,
      since: options.since,
      until: options.until,
      limit: options.limit,
      pageSize: options.pageSize,
      offset: options.offset,
    });
    if (!matched) {
      if (options.json) {
        console.log(formatRestoreMissingJson(resolvedId));
        return;
      }
      console.log(chalk.red(`✗ Snapshot not found: ${formatRestoreNotFoundSelector(options)}`));
      process.exit(1);
    }
    resolvedId = matched;
  }

  if (options.json && resolvedId === 'latest') {
    const latest = await getLatestEntry();
    if (!latest) {
      console.log(formatRestoreMissingJson('latest'));
      return;
    }
  }

  const config = await loadConfig();

  if (!options.json) {
    console.log(chalk.bold(`🔄 Restoring from snapshot: ${chalk.cyan(resolvedId)}`));
    console.log();

    if (options.dryRun) {
      console.log(chalk.yellow('  ▸ DRY RUN — no changes will be made'));
      console.log();
    }
  }

  try {
    let adapter;
    if (to) {
      adapter = getAdapter(to);
      if (!adapter) {
        console.log(chalk.red(`✗ Unknown adapter: ${to}`));
        process.exit(1);
      }
    } else if (config.defaultAdapter) {
      adapter = getAdapter(config.defaultAdapter);
    } else {
      adapter = await detectAdapter();
    }

    if (!adapter) {
      console.log(chalk.red('✗ No adapter found. Specify one with --to or configure a default.'));
      process.exit(1);
    }

    const passphrase = await getPassphrase();
    const storage = resolveStorage(config);
    const spinner = options.json ? null : ora('Retrieving and decrypting snapshot...').start();

    const result = await restoreSnapshot(resolvedId, adapter, storage, passphrase, {
      include: categories,
      dryRun: options.dryRun,
    });

    if (options.json) {
      console.log(formatRestoreResultJson(result, { dryRun: options.dryRun }));
      return;
    }

    spinner?.succeed('Restore complete!');
    console.log();
    console.log(`  ${chalk.dim('Snapshot:')}      ${chalk.cyan(result.snapshotId)}`);
    console.log(`  ${chalk.dim('Timestamp:')}     ${result.timestamp}`);
    console.log(`  ${chalk.dim('Platform:')}      ${result.platform}`);
    console.log(`  ${chalk.dim('Adapter:')}       ${result.adapter}`);
    if (result.label) {
      console.log(`  ${chalk.dim('Label:')}         ${result.label}`);
    }
    console.log(`  ${chalk.dim('Identity:')}      ${result.hasIdentity ? chalk.green('✓ restored') : chalk.dim('not present')}`);
    console.log(`  ${chalk.dim('Memory:')}        ${result.memoryCount} entries restored`);
    console.log(`  ${chalk.dim('Conversations:')} ${result.conversationCount} indexed`);
    console.log();

    if (options.dryRun) {
      console.log(chalk.yellow('  This was a dry run. No files were modified.'));
    } else {
      console.log(chalk.green('  ✓ Your AI state has been restored.'));
      console.log(chalk.dim('  Existing files were backed up with .bak extension.'));
    }
    console.log();

  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (options.json && (message.startsWith('No snapshots found') || message.startsWith('Snapshot not found'))) {
      console.log(formatRestoreMissingJson(resolvedId));
      return;
    }
    console.error();
    console.error(chalk.red('✗ Restore failed'));
    console.error(chalk.red(message));
    process.exit(1);
  }
}
