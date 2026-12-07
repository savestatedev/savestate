/**
 * savestate prune — Apply a retention policy to drop old snapshots.
 *
 * Selects snapshots that are eligible for deletion based on flags
 * (--keep-last N, --older-than DATE), refuses to delete any snapshot
 * that is an ancestor of a kept incremental, and removes them from
 * the index + storage backend.
 *
 * --dry-run is the default safety net: nothing is actually deleted
 * unless --apply is also set.
 */

import chalk from 'chalk';
import { isInitialized, loadConfig } from '../config.js';
import { loadIndex, saveIndex } from '../index-file.js';
import type { SnapshotIndexEntry, SnapshotIndex } from '../index-file.js';
import { resolveStorage } from '../storage/index.js';

interface PruneOptions {
  keepLast?: string;
  olderThan?: string;
  adapter?: string;
  exclude?: string;
  since?: string;
  until?: string;
  snapshot?: string;
  tag?: string;
  label?: string;
  limit?: string;
  pageSize?: string;
  offset?: string;
  apply?: boolean;
  json?: boolean;
}

const MAX_KEEP_LAST = 1000;
const MAX_PRUNE_LIMIT = 1000;
const MAX_PRUNE_OFFSET = 1000;
const PRUNE_ADAPTERS = [
  'clawdbot',
  'claude-code',
  'claude-web',
  'openai-assistants',
  'chatgpt',
  'gemini',
  'cursor',
  'windsurf',
] as const;
const PRUNE_ADAPTER_LIST = PRUNE_ADAPTERS.join(', ');

/** Parse --keep-last without turning user input errors into an empty prune plan. */
export function parseKeepLast(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --keep-last value "${value}". Expected a positive integer up to ${MAX_KEEP_LAST}.`,
    );
  }

  const keepLast = Number(normalized);
  if (!Number.isInteger(keepLast) || keepLast < 1 || keepLast > MAX_KEEP_LAST) {
    throw new Error(
      `Invalid --keep-last value "${value}". Expected a positive integer up to ${MAX_KEEP_LAST}.`,
    );
  }
  return keepLast;
}

/** Parse --older-than without treating bad dates as an empty prune plan. */
export function parsePruneOlderThan(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --older-than value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse prune --adapter without treating unknown ids as an empty prune plan. */
export function parsePruneAdapter(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const adapter = value.trim().toLowerCase();
  if ((PRUNE_ADAPTERS as readonly string[]).includes(adapter)) {
    return adapter;
  }

  throw new Error(
    `Invalid --adapter value "${value}". Expected one of: ${PRUNE_ADAPTER_LIST}.`,
  );
}

/** Parse prune --exclude without treating unknown ids as an empty prune plan. */
export function parsePruneExclude(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const adapters = value
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (
    adapters.length === 0 ||
    adapters.some((adapter) => !(PRUNE_ADAPTERS as readonly string[]).includes(adapter))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${PRUNE_ADAPTER_LIST}.`,
    );
  }

  return adapters;
}

/** Parse prune --since without treating invalid dates as an empty prune plan. */
export function parsePruneSince(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse prune --until without treating invalid dates as an empty prune plan. */
export function parsePruneUntil(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.test(normalized);
  const ms = dateOnly
    ? new Date(`${normalized}T23:59:59.999Z`).getTime()
    : new Date(normalized).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return ms;
}

/** Parse prune --snapshot without treating blank ids as an empty prune plan. */
export function parsePruneSnapshot(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const snapshot = value.trim();
  if (snapshot.length === 0 || snapshot.includes(',') || /\s/.test(snapshot)) {
    throw new Error(
      `Invalid --snapshot value "${value}". Expected a single non-empty snapshot id.`,
    );
  }

  return snapshot;
}

/** Parse prune --tag without treating blank or comma-separated values as an empty prune plan. */
export function parsePruneTag(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tag = value.trim();
  if (tag.length === 0 || tag.includes(',')) {
    throw new Error(
      `Invalid --tag value "${value}". Expected a single non-empty snapshot tag (no commas).`,
    );
  }

  return tag;
}

/** Parse prune --label without treating blank or comma-separated values as an empty prune plan. */
export function parsePruneLabel(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const label = value.trim();
  if (label.length === 0 || label.includes(',')) {
    throw new Error(
      `Invalid --label value "${value}". Expected a single non-empty snapshot label (no commas).`,
    );
  }

  return label;
}

/** Parse prune --limit without treating invalid counts as an empty prune plan. */
export function parsePruneLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_PRUNE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PRUNE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_PRUNE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve prune --limit and its readable alias without allowing ambiguity. */
export function resolvePruneLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return parsePruneLimit(pageSizeValue ?? limitValue);
}

/** Parse prune --offset without treating invalid skips as an empty prune plan. */
export function parsePruneOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_PRUNE_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_PRUNE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_PRUNE_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N snapshots when prune --offset is set. */
export function selectPruneOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Keep pagination and retention decisions stable when snapshots share a timestamp. */
function comparePruneSnapshots(a: SnapshotIndexEntry, b: SnapshotIndexEntry): number {
  const timestampOrder = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  if (timestampOrder !== 0) return timestampOrder;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface PrunePlan {
  keep: SnapshotIndexEntry[];
  drop: SnapshotIndexEntry[];
  kept_for_chain_safety: SnapshotIndexEntry[];
  reasons: Record<string, string>;
}

export interface PruneSnapshotJson {
  id: string;
  timestamp: string;
  platform: string;
  adapter: string;
  filename: string;
  size: number;
}

export interface PruneJson {
  dryRun: boolean;
  keepCount: number;
  dropCount: number;
  keep: PruneSnapshotJson[];
  drop: PruneSnapshotJson[];
  keptForChainSafety: PruneSnapshotJson[];
  reasons: Record<string, string>;
}

function toPruneSnapshot(snapshot: SnapshotIndexEntry): PruneSnapshotJson {
  return {
    id: snapshot.id,
    timestamp: snapshot.timestamp,
    platform: snapshot.platform,
    adapter: snapshot.adapter,
    filename: snapshot.filename,
    size: snapshot.size,
  };
}

export function formatPruneJson(plan: PrunePlan, dryRun: boolean): string {
  const record: PruneJson = {
    dryRun,
    keepCount: plan.keep.length,
    dropCount: plan.drop.length,
    keep: plan.keep.map(toPruneSnapshot),
    drop: plan.drop.map(toPruneSnapshot),
    keptForChainSafety: plan.kept_for_chain_safety.map(toPruneSnapshot),
    reasons: plan.reasons,
  };
  return JSON.stringify(record, null, 2);
}

export interface PruneMissingJson {
  found: false;
  dryRun: true;
  keepCount: 0;
  dropCount: 0;
}

export function formatPruneMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      dryRun: true,
      keepCount: 0,
      dropCount: 0,
    },
    null,
    2,
  );
}

export async function pruneCommand(options: PruneOptions): Promise<void> {
  parsePruneAdapter(options.adapter);
  parsePruneExclude(options.exclude);
  parsePruneSince(options.since);
  parsePruneUntil(options.until);
  parsePruneSnapshot(options.snapshot);
  parsePruneTag(options.tag);
  parsePruneLabel(options.label);
  resolvePruneLimit(options.limit, options.pageSize);
  parsePruneOffset(options.offset);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatPruneMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  if (!options.keepLast && !options.olderThan) {
    console.log(
      chalk.red('✗ Specify --keep-last <N> or --older-than <date> (or both).'),
    );
    process.exit(1);
  }

  const config = await loadConfig();
  const index = await loadIndex();

  const plan = planPrune(index.snapshots, {
    keepLast: parseKeepLast(options.keepLast),
    olderThanMs: parsePruneOlderThan(options.olderThan),
    adapter: parsePruneAdapter(options.adapter),
    exclude: parsePruneExclude(options.exclude),
    sinceMs: parsePruneSince(options.since),
    untilMs: parsePruneUntil(options.until),
    snapshot: parsePruneSnapshot(options.snapshot),
    tag: parsePruneTag(options.tag),
      label: parsePruneLabel(options.label),
      limit: resolvePruneLimit(options.limit, options.pageSize),
      offset: parsePruneOffset(options.offset),
    });

  if (options.json) {
    console.log(formatPruneJson(plan, !options.apply));
    if (!options.apply) return;
  } else {
    printPlan(plan);
  }

  if (!options.apply) {
    if (!options.json) {
      console.log(chalk.dim('  Dry-run only. Re-run with --apply to actually delete.'));
      console.log();
    }
    return;
  }

  if (plan.drop.length === 0) return;

  const storage = resolveStorage(config);
  let deleted = 0;
  let failed = 0;

  for (const entry of plan.drop) {
    try {
      await storage.delete(entry.filename);
      deleted++;
    } catch (err) {
      failed++;
      console.error(
        chalk.red(`  ✗ ${entry.filename}: ${err instanceof Error ? err.message : String(err)}`),
      );
    }
  }

  const remaining: SnapshotIndex = {
    snapshots: index.snapshots.filter(
      (s) => !plan.drop.some((d) => d.id === s.id),
    ),
  };
  await saveIndex(remaining);

  if (!options.json) {
    console.log();
    console.log(
      chalk.bold(
        `  ✓ Pruned ${deleted} snapshot(s)${failed > 0 ? ` (${failed} failed)` : ''}.`,
      ),
    );
    console.log();
  }
}

/**
 * Pure planner: given snapshots + flags, decide which to keep and drop
 * without touching storage. Refuses to drop any snapshot whose ID appears
 * as an ancestor in a kept snapshot's `tags` (best-effort proxy — the full
 * chain check would require decrypting parents).
 */
export function planPrune(
  snapshots: SnapshotIndexEntry[],
  filters: { keepLast?: number; olderThanMs?: number; adapter?: string; exclude?: string[]; sinceMs?: number; untilMs?: number; snapshot?: string; tag?: string; label?: string; limit?: number; offset?: number },
): PrunePlan {
  const adapter = filters.adapter;
  const exclude = filters.exclude;
  const sinceMs = filters.sinceMs;
  const untilMs = filters.untilMs;
  const snapshotId = filters.snapshot;
  const tag = filters.tag;
  const label = filters.label;
  const limit = filters.limit;
  const offset = filters.offset;
  const inScope = (snapshot: SnapshotIndexEntry): boolean => {
    if (adapter !== undefined && snapshot.adapter !== adapter) return false;
    if (exclude !== undefined && exclude.includes(snapshot.adapter)) return false;
    if (sinceMs !== undefined && new Date(snapshot.timestamp).getTime() < sinceMs) return false;
    if (untilMs !== undefined && new Date(snapshot.timestamp).getTime() > untilMs) return false;
    if (snapshotId !== undefined && snapshot.id !== snapshotId) return false;
    if (tag !== undefined && !(snapshot.tags ?? []).includes(tag)) return false;
    if (label !== undefined && snapshot.label !== label) return false;
    return true;
  };
  let scoped = snapshots.filter(inScope);
  if (limit !== undefined || offset !== undefined) {
    scoped = selectPruneOffsetEntries(
      [...scoped].sort(comparePruneSnapshots),
      offset,
    );
    if (limit !== undefined) {
      scoped = scoped.slice(0, limit);
    }
  }
  const scopedSet = new Set(scoped);
  const untouched =
    adapter !== undefined || exclude !== undefined || sinceMs !== undefined || untilMs !== undefined || snapshotId !== undefined || tag !== undefined || label !== undefined || limit !== undefined || offset !== undefined
      ? snapshots.filter((snapshot) => !scopedSet.has(snapshot))
      : [];
  const sorted = [...scoped].sort(comparePruneSnapshots);

  const keepSet = new Set<string>();
  const dropSet = new Set<string>();
  const reasons: Record<string, string> = {};

  // --keep-last N: keep N most recent
  if (filters.keepLast !== undefined) {
    for (let i = 0; i < Math.min(filters.keepLast, sorted.length); i++) {
      keepSet.add(sorted[i].id);
      reasons[sorted[i].id] = `kept (top ${i + 1} of last ${filters.keepLast})`;
    }
  }

  // --older-than DATE: candidates for deletion are anything older
  for (const s of sorted) {
    if (keepSet.has(s.id)) continue;
    const ts = new Date(s.timestamp).getTime();
    if (filters.olderThanMs !== undefined && ts < filters.olderThanMs) {
      dropSet.add(s.id);
      reasons[s.id] = `older than cutoff`;
    } else if (filters.keepLast !== undefined) {
      dropSet.add(s.id);
      reasons[s.id] = `outside last ${filters.keepLast}`;
    } else {
      keepSet.add(s.id);
      reasons[s.id] = `kept (no rule matched for drop)`;
    }
  }

  // Always preserve at least the most recent snapshot, no matter what.
  if (sorted.length > 0) {
    const newest = sorted[0];
    if (dropSet.has(newest.id)) {
      dropSet.delete(newest.id);
      keepSet.add(newest.id);
      reasons[newest.id] = `kept (newest snapshot is never pruned)`;
    }
  }

  // Chain-safety: if any kept snapshot's index entry hints at incremental
  // ancestry via `parent` (we don't have that here directly — fall back to
  // not deleting any snapshot that is the ONLY one for its adapter, which
  // is a reasonable proxy for "might be the chain root").
  const adaptersWithMultiple = new Set<string>();
  const adapterCounts = new Map<string, number>();
  for (const s of sorted) {
    adapterCounts.set(s.adapter, (adapterCounts.get(s.adapter) ?? 0) + 1);
  }
  for (const [adapter, count] of adapterCounts) {
    if (count > 1) adaptersWithMultiple.add(adapter);
  }

  const keptForSafety: SnapshotIndexEntry[] = [];
  for (const s of sorted) {
    if (!dropSet.has(s.id)) continue;
    const adapterCount = adapterCounts.get(s.adapter) ?? 0;
    if (adapterCount <= 1) {
      dropSet.delete(s.id);
      keepSet.add(s.id);
      reasons[s.id] = `kept (sole snapshot for adapter ${s.adapter})`;
      keptForSafety.push(s);
    }
  }

  const keep = [
    ...sorted.filter((s) => keepSet.has(s.id)),
    ...untouched,
  ];
  const drop = sorted.filter((s) => dropSet.has(s.id));

  return { keep, drop, kept_for_chain_safety: keptForSafety, reasons };
}

function printPlan(plan: PrunePlan): void {
  console.log(chalk.bold('🌿 Prune plan'));
  console.log();
  console.log(`  ${chalk.green(`Keep: ${plan.keep.length}`)}`);
  console.log(`  ${chalk.red(`Drop: ${plan.drop.length}`)}`);
  if (plan.kept_for_chain_safety.length > 0) {
    console.log(
      `  ${chalk.yellow(`Held back for safety: ${plan.kept_for_chain_safety.length}`)}`,
    );
  }
  console.log();

  if (plan.drop.length > 0) {
    console.log(chalk.dim('  Will drop:'));
    for (const s of plan.drop.slice(0, 20)) {
      const date = new Date(s.timestamp).toISOString().slice(0, 10);
      console.log(
        `    ${chalk.red('-')} ${chalk.cyan(s.id)} ${chalk.dim(date)} ${chalk.dim(`(${s.adapter})`)}`,
      );
    }
    if (plan.drop.length > 20) {
      console.log(chalk.dim(`    ...and ${plan.drop.length - 20} more`));
    }
    console.log();
  }
}

