/**
 * savestate config — View/edit configuration
 */

import chalk from 'chalk';
import { isInitialized, loadConfig, saveConfig, localConfigPath } from '../config.js';
import type { SaveStateConfig } from '../types.js';

interface ConfigOptions {
  set?: string | string[];
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  json?: boolean;
}

const MAX_CONFIG_LIMIT = 1000;
const MAX_CONFIG_OFFSET = 1000;

/** Parse config --limit without turning user input errors into an empty adapter list. */
export function parseConfigLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONFIG_LIMIT}.`,
    );
  }

  const limit = Number(trimmed);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONFIG_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONFIG_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N configured adapters when --limit is set. */
export function selectConfigAdapters<T>(adapters: T[], limit?: number): T[] {
  if (limit === undefined) return adapters;
  return adapters.slice(0, limit);
}

/** Parse config --offset without turning user input errors into an empty adapter list. */
export function parseConfigOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const trimmed = value.trim();
  const offset = Number(trimmed);
  if (
    trimmed.length === 0 ||
    !/^\d+$/.test(trimmed) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > MAX_CONFIG_OFFSET
  ) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONFIG_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse config --page as a one-based page number. */
export function parseConfigPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer page number.`);
  }
  return Number(trimmed);
}

/** Resolve page navigation while keeping config --offset and --page unambiguous. */
export function resolveConfigOffset(options: Pick<ConfigOptions, 'offset' | 'page' | 'limit' | 'pageSize'>): number | undefined {
  const offset = parseConfigOffset(options.offset);
  const page = parseConfigPage(options.page);
  const limit = parseConfigLimit(options.limit ?? options.pageSize);

  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --offset with --page; choose one pagination option.');
  }
  if (page !== undefined && limit === undefined) {
    throw new Error('Cannot use --page without --limit or --page-size.');
  }
  if (page === undefined || limit === undefined) return offset;

  const resolvedOffset = (page - 1) * limit;
  if (!Number.isSafeInteger(resolvedOffset) || resolvedOffset > MAX_CONFIG_OFFSET) {
    throw new Error(
      `Invalid --page value "${options.page}". The resulting offset must be at most ${MAX_CONFIG_OFFSET}.`,
    );
  }
  return resolvedOffset;
}

/** Skip the first N configured adapters when --offset is set. */
export function selectConfigOffsetEntries<T>(adapters: T[], offset?: number): T[] {
  if (offset === undefined) return adapters;
  return adapters.slice(offset);
}

/** Describe a narrowed config adapter page so interactive users can navigate it. */
export function formatConfigPageSummary(
  total: number,
  shown: number,
  offset = 0,
  limit?: number,
  page?: number,
): string {
  const pageOptions = [
    `${page !== undefined ? `page ${page}, ` : ''}offset ${offset}${limit !== undefined ? `, limit ${limit}` : ''}`,
  ];
  const navigation: string[] = [];
  if (offset > 0) {
    navigation.push(`previous offset ${Math.max(0, offset - (limit ?? (shown || 1)))}`);
  }
  if (limit !== undefined && offset + shown < total) {
    navigation.push(`next offset ${offset + shown}`);
  }
  if (navigation.length > 0) pageOptions.push(navigation.join(', '));
  return `(showing ${shown} of ${total} configured adapters; ${pageOptions.join('; ')})`;
}

/** Apply config --offset then --limit. */
export function applyConfigFilters<T>(
  adapters: T[],
  options: { offset?: string; limit?: string; pageSize?: string; page?: string },
): T[] {
  validateConfigLimitOptions(options);
  return selectConfigAdapters(
    selectConfigOffsetEntries(adapters, resolveConfigOffset(options)),
    parseConfigLimit(options.limit ?? options.pageSize),
  );
}

function validateConfigLimitOptions(options: Pick<ConfigOptions, 'limit' | 'pageSize'>): void {
  if (options.limit !== undefined && options.pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one limit option.');
  }
}

export interface ConfigPaginationJson {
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
  guidance: {
    action: 'none' | 'next' | 'previous' | 'retry';
    offset: number | null;
    page: number | null;
  };
}

/** Keep paged config output recoverable for scripts without changing unpaged callers. */
export function formatConfigJson(
  config: SaveStateConfig,
  pagination?: ConfigPaginationJson,
): string {
  return JSON.stringify(
    {
      version: config.version,
      storage: {
        ...config.storage,
        options: redactConfigValue(config.storage.options, 'storage.options'),
      },
      adapters: config.adapters,
      ...(config.encryption !== undefined ? { encryption: config.encryption } : {}),
      ...(config.defaultAdapter !== undefined ? { defaultAdapter: config.defaultAdapter } : {}),
      ...(config.schedule !== undefined ? { schedule: config.schedule } : {}),
      ...(config.retention !== undefined ? { retention: config.retention } : {}),
      ...(config.memory !== undefined ? { memory: config.memory } : {}),
      ...(config.mcp !== undefined ? { mcp: config.mcp } : {}),
      ...(config.integrity !== undefined ? { integrity: config.integrity } : {}),
      ...(pagination !== undefined ? { pagination } : {}),
    },
    null,
    2,
  );
}

export function formatConfigPaginationJson(
  total: number,
  shown: number,
  offset: number,
  limit: number | undefined,
): ConfigPaginationJson {
  const pageLimit = limit ?? null;
  const hasMore = pageLimit !== null && offset + shown < total;
  const suggestedOffset = shown === 0 && offset > 0 && total > 0 && pageLimit !== null
    ? Math.floor((total - 1) / pageLimit) * pageLimit
    : null;
  const nextOffset = hasMore ? offset + shown : null;
  const previousOffset = offset > 0
    ? suggestedOffset ?? Math.max(0, offset - (pageLimit ?? 1))
    : null;
  const guidanceOffset = suggestedOffset ?? nextOffset ?? previousOffset;

  return {
    total,
    shown,
    offset,
    limit: pageLimit,
    page: pageLimit === null ? (shown > 0 ? 1 : 0) : Math.floor(offset / pageLimit) + 1,
    pageSize: pageLimit,
    totalPages: pageLimit === null ? (total > 0 ? 1 : 0) : Math.ceil(total / pageLimit),
    emptyReason: shown === 0 ? (offset > 0 ? 'page' : 'collection') : null,
    suggestedOffset,
    hasPrevious: previousOffset !== null,
    previousOffset,
    hasMore,
    nextOffset,
    guidance: {
      action: suggestedOffset !== null
        ? 'retry'
        : nextOffset !== null
          ? 'next'
          : previousOffset !== null
            ? 'previous'
            : 'none',
      offset: guidanceOffset,
      page: guidanceOffset === null || pageLimit === null
        ? null
        : Math.floor(guidanceOffset / pageLimit) + 1,
    },
  };
}

export interface ConfigMissingJson {
  found: false;
  version: null;
  storage: null;
  defaultAdapter: null;
}

export function formatConfigMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      version: null,
      storage: null,
      defaultAdapter: null,
    },
    null,
    2,
  );
}

export interface ConfigSetJson {
  updated: boolean;
  path?: string;
  paths?: string[];
  version: string;
}

/** Keep config mutations scriptable without echoing the assigned value. */
export function formatConfigSetJson(result: ConfigSetJson): string {
  return JSON.stringify(
    {
      updated: result.updated,
      ...(result.path !== undefined ? { path: result.path } : {}),
      ...(result.paths !== undefined ? { paths: result.paths } : {}),
      version: result.version,
    },
    null,
    2,
  );
}

export interface ConfigSetAssignment {
  path: string;
  value: string;
}

const SENSITIVE_CONFIG_PATH = /(?:api[_-]?key|access[_-]?key|secret(?:[_-]?key)?|token|password|passphrase|private[_-]?key)/i;
const UNSAFE_CONFIG_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

/** Keep interactive config confirmations from echoing credentials to the terminal. */
export function formatConfigSetDisplayValue(path: string, value: string): string {
  return SENSITIVE_CONFIG_PATH.test(path) ? '[redacted]' : value;
}

/** Redact credential-shaped keys anywhere in a value shown by config output. */
function redactConfigValue(value: unknown, path: string): unknown {
  if (SENSITIVE_CONFIG_PATH.test(path)) return '[redacted]';
  if (Array.isArray(value)) return value.map((entry, index) => redactConfigValue(entry, `${path}[${index}]`));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        redactConfigValue(entry, `${path}.${key}`),
      ]),
    );
  }
  return value;
}

/** Parse config --set without treating blank or malformed pairs as updates. */
export function parseConfigSet(value: string | undefined): ConfigSetAssignment | undefined {
  if (value === undefined) return undefined;

  const trimmed = value.trim();
  const eq = trimmed.indexOf('=');
  if (eq <= 0 || eq === trimmed.length - 1) {
    throw new Error(
      `Invalid --set value "${value}". Expected a non-empty key=value pair.`,
    );
  }

  const path = trimmed.slice(0, eq).trim();
  const parsedValue = trimmed.slice(eq + 1).trim();
  if (path.length === 0 || parsedValue.length === 0) {
    throw new Error(
      `Invalid --set value "${value}". Expected a non-empty key=value pair.`,
    );
  }

  if (path.split('.').some((segment) => UNSAFE_CONFIG_PATH_SEGMENTS.has(segment))) {
    throw new Error(
      `Invalid --set path "${path}". Path cannot contain reserved object keys.`,
    );
  }

  return { path, value: parsedValue };
}

/** Parse each repeated config --set assignment before mutating the config. */
export function parseConfigSets(values: string | string[] | undefined): ConfigSetAssignment[] {
  const rawValues = values === undefined ? [] : Array.isArray(values) ? values : [values];
  return rawValues.map((value) => parseConfigSet(value)).filter(
    (assignment): assignment is ConfigSetAssignment => assignment !== undefined,
  );
}

/** Convert config --set scalars to the JSON-like values users expect. */
export function coerceConfigSetValue(rawValue: string): unknown {
  if (rawValue === 'true') return true;
  if (rawValue === 'false') return false;
  if (rawValue === 'null') return null;

  // Keep this deliberately narrower than Number(): values such as "NaN" and
  // "Infinity" should remain strings instead of becoming invalid JSON values.
  // Exponent notation is part of JSON's number grammar and is useful for
  // small thresholds such as 1e-3.
  if (/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(rawValue)) {
    const numericValue = Number(rawValue);
    // Do not silently round large integer settings beyond JavaScript's safe
    // integer range; keeping them as strings preserves the user's input.
    if (
      Number.isFinite(numericValue) &&
      (!Number.isInteger(numericValue) || Number.isSafeInteger(numericValue))
    ) {
      return numericValue;
    }
  }

  return rawValue;
}

/**
 * Set a deeply nested property on an object using dot-notation path.
 * Auto-creates intermediate objects as needed.
 */
function setNestedValue(obj: Record<string, unknown>, path: string, rawValue: string): void {
  const keys = path.split('.');
  let current: Record<string, unknown> = obj;

  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (typeof current[key] !== 'object' || current[key] === null) {
      current[key] = {};
    }
    current = current[key] as Record<string, unknown>;
  }

  const finalKey = keys[keys.length - 1];

  current[finalKey] = coerceConfigSetValue(rawValue);
}

export async function configCommand(options: ConfigOptions): Promise<void> {
  validateConfigLimitOptions(options);
  parseConfigLimit(options.limit ?? options.pageSize);
  resolveConfigOffset(options);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatConfigMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  const config = await loadConfig();
  const configPath = localConfigPath();

  const assignments = parseConfigSets(options.set);
  if (assignments.length > 0) {
    for (const assignment of assignments) {
      setNestedValue(config as unknown as Record<string, unknown>, assignment.path, assignment.value);
    }
    await saveConfig(config);

    if (options.json) {
      console.log(formatConfigSetJson({
        updated: true,
        ...(assignments.length === 1
          ? { path: assignments[0].path }
          : { paths: assignments.map((assignment) => assignment.path) }),
        version: config.version,
      }));
      return;
    }

    for (const assignment of assignments) {
      console.log(chalk.green(
        `  ✓ Set ${chalk.bold(assignment.path)} = ${chalk.bold(formatConfigSetDisplayValue(assignment.path, assignment.value))}`,
      ));
    }
    console.log(chalk.dim(`    ${configPath}`));
    console.log();
    return;
  }

  const adapters = applyConfigFilters(config.adapters, options);

  if (options.json) {
    const offset = resolveConfigOffset(options) ?? 0;
    const limit = parseConfigLimit(options.limit ?? options.pageSize);
    console.log(formatConfigJson(
      { ...config, adapters },
      formatConfigPaginationJson(config.adapters.length, adapters.length, offset, limit),
    ));
    return;
  }

  console.log(chalk.bold('⚙️  SaveState Configuration'));
  console.log(chalk.dim(`   ${configPath}`));
  console.log();

  console.log(`  ${chalk.dim('Version:')}         ${config.version}`);
  console.log(`  ${chalk.dim('Storage:')}         ${config.storage.type}`);

  if (config.storage.options && Object.keys(config.storage.options).length > 0) {
    for (const [key, value] of Object.entries(config.storage.options)) {
      const displayValue = redactConfigValue(value, `storage.options.${key}`);
      console.log(`  ${chalk.dim(`  ${key}:`)}       ${typeof displayValue === 'string' ? displayValue : JSON.stringify(displayValue)}`);
    }
  }

  console.log(`  ${chalk.dim('Default Adapter:')} ${config.defaultAdapter ?? chalk.dim('(auto-detect)')}`);
  console.log(`  ${chalk.dim('Schedule:')}        ${config.schedule ?? chalk.dim('(manual)')}`);

  if (config.retention) {
    console.log(`  ${chalk.dim('Retention:')}`);
    if (config.retention.maxSnapshots) {
      console.log(`  ${chalk.dim('  Max snapshots:')} ${config.retention.maxSnapshots}`);
    }
    if (config.retention.maxAge) {
      console.log(`  ${chalk.dim('  Max age:')}       ${config.retention.maxAge}`);
    }
  }

  const hasPagination =
    options.limit !== undefined ||
    options.pageSize !== undefined ||
    options.page !== undefined ||
    options.offset !== undefined;
  if (adapters.length > 0 || hasPagination) {
    const offset = resolveConfigOffset(options) ?? 0;
    const limit = parseConfigLimit(options.limit ?? options.pageSize);
    const page = parseConfigPage(options.page);
    const summary = hasPagination
      ? ` ${chalk.dim(formatConfigPageSummary(config.adapters.length, adapters.length, offset, limit, page))}`
      : '';
    console.log(`  ${chalk.dim('Adapters:')}${summary}`);
  }

  if (adapters.length > 0) {
    for (const adapter of adapters) {
      const status = adapter.enabled ? chalk.green('enabled') : chalk.red('disabled');
      console.log(`    • ${adapter.id} (${status})`);
    }
  }

  console.log();
}
