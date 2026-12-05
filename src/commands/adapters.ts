/**
 * savestate adapters — List available platform adapters
 */

import chalk from 'chalk';
import ora from 'ora';
import { getAdapterInfo } from '../adapters/registry.js';
import { isInitialized } from '../config.js';

export interface AdapterListEntry {
  id: string;
  name: string;
  platform: string;
  version: string;
  detected: boolean;
}

interface AdaptersOptions {
  json?: boolean;
  jsonSummary?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  platform?: string;
}

const MAX_ADAPTERS_LIMIT = 1000;
const MAX_ADAPTERS_OFFSET = 1000;

/** Reject an empty platform filter instead of making a typo look like no adapters exist. */
export function parseAdaptersPlatform(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const platform = value.trim();
  if (platform.length === 0 || /[\s,]/.test(platform)) {
    throw new Error(
      'Invalid --platform value. Expected one non-empty platform ID with no spaces or commas.',
    );
  }
  return platform;
}

/** Parse adapters --limit without turning user input errors into an empty adapter list. */
export function parseAdaptersLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ADAPTERS_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ADAPTERS_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ADAPTERS_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveAdaptersLimit(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return limit !== undefined ? parseAdaptersLimit(limit) : parseAdaptersLimit(pageSize);
}

/** Keep the first N adapters when --limit is set. */
export function selectAdapters(
  adapters: AdapterListEntry[],
  limit?: number,
): AdapterListEntry[] {
  if (limit === undefined) return adapters;
  return adapters.slice(0, limit);
}

/** Parse adapters --offset without turning user input errors into an empty adapter list. */
export function parseAdaptersOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ADAPTERS_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_ADAPTERS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ADAPTERS_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse adapters --page as a one-based page number. */
export function parseAdaptersPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized) || Number(normalized) < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer page number.`);
  }
  return Number(normalized);
}

/** Resolve page-oriented input without allowing ambiguous offset navigation. */
export function resolveAdaptersOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseAdaptersOffset(offsetValue);
  const page = parseAdaptersPage(pageValue);

  if (page === undefined) return offset;
  if (offsetValue !== undefined) {
    throw new Error('Cannot combine --page with --offset; choose one pagination mode.');
  }
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolvedOffset = (page - 1) * limit;
  if (!Number.isSafeInteger(resolvedOffset) || resolvedOffset > MAX_ADAPTERS_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The resulting offset must be at most ${MAX_ADAPTERS_OFFSET}.`,
    );
  }
  return resolvedOffset;
}

/** Skip the first N adapters when --offset is set. */
export function selectAdaptersOffset<T>(adapters: T[], offset?: number): T[] {
  if (offset === undefined) return adapters;
  return adapters.slice(offset);
}

/** Keep adapters reported by a specific platform when --platform is set. */
export function selectAdaptersPlatform(
  adapters: AdapterListEntry[],
  platform?: string,
): AdapterListEntry[] {
  if (platform === undefined) return adapters;
  const normalizedPlatform = platform.trim().toLowerCase();
  return adapters.filter(
    (adapter) => adapter.platform.trim().toLowerCase() === normalizedPlatform,
  );
}

/** Apply adapters --offset then --limit. */
export function applyAdaptersFilters(
  adapters: AdapterListEntry[],
  options: { offset?: string; limit?: string; pageSize?: string; page?: string; platform?: string },
): AdapterListEntry[] {
  const limit = resolveAdaptersLimit(options.limit, options.pageSize);
  return selectAdapters(
    selectAdaptersOffset(
      selectAdaptersPlatform(adapters, parseAdaptersPlatform(options.platform)),
      resolveAdaptersOffset(options.offset, options.page, limit),
    ),
    limit,
  );
}

/** Describe the visible adapter page so interactive users can recover from a stale offset. */
export function formatAdaptersPageSummary(
  total: number,
  shown: number,
  offset = 0,
  limit?: number,
  page?: number,
): string {
  const isEmptyPage = shown === 0 && total > 0 && offset > 0;
  const recoveryOffset = isEmptyPage
    ? limit !== undefined
      ? Math.floor((total - 1) / limit) * limit
      : 0
    : null;

  if ((total > 0 && offset > 0) || (limit !== undefined && shown < total)) {
    const pageOptions = [
      `${page !== undefined ? `page ${page}, ` : ''}offset ${offset}${limit !== undefined ? `, limit ${limit}` : ''}`,
    ];
    const navigation: string[] = [];
    if (recoveryOffset !== null) {
      navigation.push(`retry offset ${recoveryOffset}`);
    } else if (offset > 0) {
      navigation.push(`previous offset ${Math.max(0, offset - (limit ?? (shown || 1)))}`);
    }
    if (limit !== undefined && offset + shown < total) {
      navigation.push(`next offset ${offset + shown}`);
    }
    if (navigation.length > 0) pageOptions.push(navigation.join(', '));
    return `(showing ${shown} of ${total} after filters; ${pageOptions.join('; ')})`;
  }
  return `(showing ${shown} of ${total} after filters)`;
}

/** Show result context whenever adapters output has been narrowed by a user option. */
export function shouldShowAdaptersPageSummary(options: {
  platform?: string;
  offset?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
}): boolean {
  return (
    options.platform !== undefined ||
    options.offset !== undefined ||
    options.limit !== undefined ||
    options.pageSize !== undefined ||
    options.page !== undefined
  );
}

/** Summary output is machine-readable just like the plain JSON mode. */
export function isAdaptersJsonMode(options: {
  json?: boolean;
  jsonSummary?: boolean;
}): boolean {
  return options.json === true || options.jsonSummary === true;
}

export function formatAdaptersJson(adapters: AdapterListEntry[]): string {
  return JSON.stringify(adapters, null, 2);
}

export interface AdaptersSummaryJson {
  found: boolean;
  entries: AdapterListEntry[];
  pagination: {
    total: number;
    shown: number;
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
    /** One actionable navigation step for clients recovering from a stale page. */
    guidance: {
      action: 'none' | 'next' | 'previous' | 'retry';
      offset: number | null;
      page: number | null;
    };
  };
}

/** Keep adapter pagination recoverable for scripts without changing --json arrays. */
export function formatAdaptersSummaryJson(input: {
  entries: AdapterListEntry[];
  total: number;
  offset?: number;
  limit?: number;
}): string {
  const offset = input.offset ?? 0;
  const limit = input.limit ?? null;
  const shown = input.entries.length;
  const pageSize = limit;
  const page = limit === null ? (shown > 0 ? 1 : 0) : Math.floor(offset / limit) + 1;
  const totalPages = limit === null ? (input.total > 0 ? 1 : 0) : Math.ceil(input.total / limit);
  const hasMore = limit !== null && offset + shown < input.total;
  // An empty collection has no populated page to recover to. Only suggest a
  // retry when the offset skipped past an otherwise non-empty collection.
  const suggestedOffset = shown === 0 && offset > 0 && input.total > 0
    ? limit === null
      ? 0
      : Math.floor((input.total - 1) / limit) * limit
    : null;
  const nextOffset = hasMore ? offset + shown : null;
  const hasPrevious = offset > 0 && input.total > 0;
  const previousOffset = hasPrevious
    ? shown === 0 && suggestedOffset !== null
      ? suggestedOffset
      : Math.max(0, offset - (limit ?? 1))
    : null;
  const guidanceOffset = suggestedOffset ?? nextOffset ?? previousOffset;
  const guidance = {
    action: suggestedOffset !== null
      ? 'retry' as const
      : nextOffset !== null
        ? 'next' as const
        : previousOffset !== null
          ? 'previous' as const
          : 'none' as const,
    offset: guidanceOffset,
    page: guidanceOffset === null || limit === null ? null : Math.floor(guidanceOffset / limit) + 1,
  };

  return JSON.stringify(
    {
      found: shown > 0,
      entries: input.entries,
      pagination: {
        total: input.total,
        shown,
        offset,
        limit,
        page,
        pageSize,
        totalPages,
        emptyReason: shown === 0 ? (input.total > 0 && offset > 0 ? 'page' : 'collection') : null,
        suggestedOffset,
        hasPrevious,
        previousOffset,
        hasMore,
        nextOffset,
        guidance,
      },
    } satisfies AdaptersSummaryJson,
    null,
    2,
  );
}

export interface AdaptersMissingJson {
  found: false;
  total: 0;
}

export function formatAdaptersMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      total: 0,
    },
    null,
    2,
  );
}

export async function adaptersCommand(options: AdaptersOptions = {}): Promise<void> {
  const jsonMode = isAdaptersJsonMode(options);

  if (!isInitialized()) {
    if (options.jsonSummary) {
      console.log(formatAdaptersSummaryJson({ entries: [], total: 0 }));
      return;
    }
    if (options.json) {
      console.log(formatAdaptersMissingJson());
      return;
    }
    console.log();
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  if (!jsonMode) {
    console.log();
    console.log(chalk.bold('🔌 Available Adapters'));
    console.log();
  }

  const spinner = jsonMode ? null : ora('Scanning for adapters...').start();

  try {
    const allAdapterInfos = await getAdapterInfo();
    const platform = parseAdaptersPlatform(options.platform);
    const limit = resolveAdaptersLimit(options.limit, options.pageSize);
    const offset = resolveAdaptersOffset(options.offset, options.page, limit);
    const filteredAdapterInfos = selectAdaptersPlatform(allAdapterInfos, platform);
    const adapterInfos = selectAdapters(
      selectAdaptersOffset(filteredAdapterInfos, offset),
      limit,
    );
    spinner?.stop();

    if (options.jsonSummary) {
      console.log(formatAdaptersSummaryJson({
        entries: adapterInfos,
        total: filteredAdapterInfos.length,
        offset: offset ?? 0,
        limit,
      }));
      return;
    }

    if (options.json) {
      console.log(formatAdaptersJson(adapterInfos));
      return;
    }

    if (adapterInfos.length === 0) {
      console.log(chalk.dim('  No adapters found.'));
    } else {
      for (const info of adapterInfos) {
        const detected = info.detected
          ? chalk.green('● detected')
          : chalk.dim('○ not detected');

        console.log(`  ${chalk.cyan(info.name)} ${chalk.dim(`v${info.version}`)}`);
        console.log(`    ID: ${info.id}  |  Platform: ${info.platform}  |  ${detected}`);
        console.log();
      }
    }

    if (shouldShowAdaptersPageSummary(options)) {
      console.log(chalk.dim(`  ${formatAdaptersPageSummary(
        filteredAdapterInfos.length,
        adapterInfos.length,
        offset,
        limit,
        parseAdaptersPage(options.page),
      )}`));
    }

    console.log(chalk.dim('  Built-in adapters:'));
    console.log(chalk.dim('    • clawdbot          — Clawdbot/Moltbot workspaces (SOUL.md, memory/, skills/, etc.)'));
    console.log(chalk.dim('    • claude-code       — Claude Code projects (CLAUDE.md, .claude/, settings)'));
    console.log(chalk.dim('    • claude-web        — Claude.ai conversations, memory & projects (data export)'));
    console.log(chalk.dim('    • openai-assistants  — OpenAI Assistants API (config, files, vector stores, threads)'));
    console.log(chalk.dim('    • chatgpt           — ChatGPT data export (conversations, memories, instructions)'));
    console.log(chalk.dim('    • gemini            — Google Gemini & Gems (Takeout export + optional API)'));
    console.log();
    console.log(chalk.dim('  Coming soon:'));
    console.log(chalk.dim('    • custom-files  — Configurable file-based agents'));
    console.log();
    console.log(chalk.dim('  Install community adapters:'));
    console.log(chalk.dim(`    ${chalk.white('npm install @savestate/adapter-<name>')}`));
    console.log();

  } catch (err) {
    if (spinner) {
      spinner.fail('Failed to list adapters');
    }
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}
