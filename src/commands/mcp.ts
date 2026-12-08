/**
 * MCP CLI Commands
 *
 * Issue #107: MCP-native memory interface
 *
 * Commands:
 * - savestate mcp serve - Start the MCP server
 * - savestate mcp status - Check MCP server status
 * - savestate mcp export - Export memory passport
 * - savestate mcp import - Import memory passport
 */

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

import { isInitialized, loadConfig, saveConfig } from '../config.js';
import { loadIndex } from '../index-file.js';
import { KnowledgeLane } from '../checkpoint/memory.js';
import { InMemoryCheckpointStorage } from '../checkpoint/storage/index.js';
import type { Namespace } from '../checkpoint/types.js';
import type { MemoryEntry, Snapshot } from '../types.js';

// ─── Memory Passport Types ───────────────────────────────────

/**
 * Memory Passport format for cross-platform memory transfer.
 * Portable JSON format that can be imported into any MCP-compatible client.
 */
export interface MemoryPassport {
  /** Passport format version */
  version: string;
  /** Export timestamp */
  exported_at: string;
  /** Source agent identifier */
  source_agent: {
    id: string;
    platform?: string;
    name?: string;
  };
  /** Memories included in the passport */
  memories: PassportMemory[];
  /** Snapshots included (metadata only) */
  snapshots: PassportSnapshot[];
  /** Export metadata */
  metadata: {
    total_memories: number;
    total_snapshots: number;
    export_tool: string;
    export_tool_version: string;
  };
}

export interface PassportMemory {
  id: string;
  content: string;
  content_type: string;
  tags: string[];
  importance: number;
  created_at: string;
  source: {
    type: string;
    identifier: string;
  };
}

export interface PassportSnapshot {
  id: string;
  timestamp: string;
  platform: string;
  label?: string;
  size?: number;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Guard the fields the importer needs before reading nested passport data. */
export function isValidMemoryPassport(value: unknown): value is MemoryPassport {
  if (value === null || typeof value !== 'object') return false;

  const passport = value as Partial<MemoryPassport>;
  const sourceAgent = passport.source_agent;

  return (
    isNonEmptyString(passport.version) &&
    Array.isArray(passport.memories) &&
    passport.memories.every(isValidPassportMemory) &&
    Array.isArray(passport.snapshots) &&
    passport.snapshots.every(isValidPassportSnapshot) &&
    sourceAgent !== null &&
    typeof sourceAgent === 'object' &&
    isNonEmptyString(sourceAgent.id)
  );
}

function isValidPassportMemory(value: unknown): value is PassportMemory {
  if (value === null || typeof value !== 'object') return false;

  const memory = value as Partial<PassportMemory>;
  const source = memory.source;

  return (
    isNonEmptyString(memory.id) &&
    isNonEmptyString(memory.content) &&
    isNonEmptyString(memory.content_type) &&
    Array.isArray(memory.tags) &&
    memory.tags.every((tag) => typeof tag === 'string') &&
    typeof memory.importance === 'number' &&
    Number.isFinite(memory.importance) &&
    memory.importance >= 0 &&
    memory.importance <= 1 &&
    isNonEmptyString(memory.created_at) &&
    source !== null &&
    typeof source === 'object' &&
    isNonEmptyString(source.type) &&
    isNonEmptyString(source.identifier)
  );
}

function isValidPassportSnapshot(value: unknown): value is PassportSnapshot {
  if (value === null || typeof value !== 'object') return false;

  const snapshot = value as Partial<PassportSnapshot>;
  return (
    isNonEmptyString(snapshot.id) &&
    isNonEmptyString(snapshot.timestamp) &&
    isNonEmptyString(snapshot.platform)
  );
}

// ─── MCP Serve Command ───────────────────────────────────────

const DEFAULT_MCP_PORT = 3333;
const MIN_MCP_PORT = 1;
const MAX_MCP_PORT = 65535;

/** Parse mcp serve --port without silently accepting parseInt leftovers like 123abc. */
export function parseMcpPort(value: string | undefined): number {
  if (value === undefined) return DEFAULT_MCP_PORT;

  const port = Number(value);
  if (!Number.isInteger(port) || port < MIN_MCP_PORT || port > MAX_MCP_PORT) {
    throw new Error(
      `Invalid --port value "${value}". Expected an integer from ${MIN_MCP_PORT} to ${MAX_MCP_PORT}.`,
    );
  }
  return port;
}

/** Parse mcp --agent without treating blank or comma-separated ids as an agent. */
export function parseMcpAgent(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const agent = value.trim();
  if (agent.length === 0 || agent.includes(',') || /\s/.test(agent)) {
    throw new Error(
      `Invalid --agent value "${value}". Expected a single non-empty agent id.`,
    );
  }

  return agent;
}

/** Parse mcp export --output without treating blank or comma-separated values as a path. */
export function parseMcpOutput(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const output = value.trim();
  if (output.length === 0 || output.includes(',') || /\s/.test(output)) {
    throw new Error(
      `Invalid --output value "${value}". Expected a single non-empty path.`,
    );
  }

  return output;
}

/** Parse mcp import --input without treating blank or comma-separated values as a path. */
export function parseMcpInput(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const input = value.trim();
  if (input.length === 0 || input.includes(',') || /\s/.test(input)) {
    throw new Error(
      `Invalid --input value "${value}". Expected a single non-empty path.`,
    );
  }

  return input;
}

const MAX_MCP_EXPORT_LIMIT = 1000;

/** Resolve MCP's readable page-size alias without silently choosing between two limits. */
export function resolveMcpLimit(
  limit: string | undefined,
  pageSize: string | undefined,
  parseLimit: (value: string | undefined) => number | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }

  if (pageSize === undefined) return parseLimit(limit);

  try {
    return parseLimit(pageSize);
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Parse mcp export --limit without turning user input errors into an empty passport. */
export function parseMcpExportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_EXPORT_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MCP_EXPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_EXPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N memories or snapshot metadata rows when --limit is set. */
export function selectMcpExportItems<T>(items: T[], limit?: number): T[] {
  if (limit === undefined) return items;
  return items.slice(0, limit);
}

const MAX_MCP_EXPORT_OFFSET = 1000;

/** Parse mcp export --offset without turning user input into an unbounded skip. */
export function parseMcpExportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value.trim())) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_EXPORT_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MCP_EXPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_EXPORT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip passport items before applying --limit during export. */
export function selectMcpExportOffsetItems<T>(items: T[], offset?: number): T[] {
  if (offset === undefined) return items;
  return items.slice(offset);
}

/** Export snapshot metadata only when the caller explicitly requests it. */
export function selectMcpExportSnapshots<T>(
  items: T[],
  includeSnapshots: boolean | undefined,
  offset?: number,
  limit?: number,
): T[] {
  if (!includeSnapshots) return [];
  return selectMcpExportItems(selectMcpExportOffsetItems(items, offset), limit);
}

const MAX_MCP_IMPORT_LIMIT = 1000;

/** Parse mcp import --limit without turning user input errors into an empty import. */
export function parseMcpImportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_IMPORT_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MCP_IMPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_IMPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N passport memories when --limit is set. */
export function selectMcpImportItems<T>(items: T[], limit?: number): T[] {
  if (limit === undefined) return items;
  return items.slice(0, limit);
}

const MAX_MCP_IMPORT_OFFSET = 1000;

/** Parse mcp import --offset without turning user input into an unbounded skip. */
export function parseMcpImportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value.trim())) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_IMPORT_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MCP_IMPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_IMPORT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip passport memories before applying --limit during import. */
export function selectMcpImportOffsetItems<T>(items: T[], offset?: number): T[] {
  if (offset === undefined) return items;
  return items.slice(offset);
}

const MAX_MCP_STATUS_LIMIT = 1000;

/** Parse mcp status --limit without turning user input errors into an empty tool list. */
export function parseMcpStatusLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_STATUS_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MCP_STATUS_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_STATUS_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N MCP tools or resources when --limit is set. */
export function selectMcpStatusItems<T>(items: T[], limit?: number): T[] {
  if (limit === undefined) return items;
  return items.slice(0, limit);
}

const MAX_MCP_STATUS_OFFSET = 1000;

/** Parse mcp status --offset without turning user input errors into an empty tool list. */
export function parseMcpStatusOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_STATUS_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_MCP_STATUS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_MCP_STATUS_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N MCP tools or resources when --offset is set. */
export function selectMcpStatusOffsetEntries<T>(items: T[], offset?: number): T[] {
  if (offset === undefined) return items;
  return items.slice(offset);
}

/** Apply mcp status --offset, then the selected --limit/--page-size value. */
export function applyMcpStatusFilters<T>(
  items: T[],
  options: { offset?: string; limit?: string; pageSize?: string },
): T[] {
  return selectMcpStatusItems(
    selectMcpStatusOffsetEntries(items, parseMcpStatusOffset(options.offset)),
    resolveMcpLimit(options.limit, options.pageSize, parseMcpStatusLimit),
  );
}

const MAX_MCP_SERVE_LIMIT = 1000;

/** Parse mcp serve --limit without turning user input errors into an empty serve. */
export function parseMcpServeLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_SERVE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_MCP_SERVE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_MCP_SERVE_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N serve status field rows when --limit is set. */
export function selectMcpServeEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

const MCP_SUBCOMMANDS = ['serve', 'status', 'export', 'import'] as const;
export type McpSubcommand = (typeof MCP_SUBCOMMANDS)[number];
const MCP_SUBCOMMAND_LIST = MCP_SUBCOMMANDS.join(', ');

/** Parse mcp subcommand without treating blank or comma-separated values as an action. Bare `savestate mcp` starts the server. */
export function parseMcpSubcommand(value: string | undefined): McpSubcommand {
  if (value === undefined) return 'serve';

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty mcp subcommand (${MCP_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((MCP_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as McpSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty mcp subcommand (${MCP_SUBCOMMAND_LIST}).`,
  );
}

interface MCPServeOptions {
  port?: string;
  stdio?: boolean;
  limit?: string;
  pageSize?: string;
}

async function mcpServeCommand(options: MCPServeOptions): Promise<void> {
  const limit = resolveMcpLimit(options.limit, options.pageSize, parseMcpServeLimit);
  const spinner = ora('Starting MCP server...').start();

  try {
    // Default to stdio mode for MCP
    if (options.stdio !== false) {
      spinner.succeed('Starting MCP server in stdio mode');
      const rows = [
        chalk.cyan('MCP server will communicate via stdin/stdout.'),
        chalk.gray('Configure your MCP client to use this command.'),
      ];
      console.log();
      for (const row of selectMcpServeEntries(rows, limit)) {
        console.log(row);
      }
      console.log();

      // Import and start the MCP server
      const { startMCPServer } = await import('../mcp/server.js');
      await startMCPServer();
    } else {
      // HTTP mode (future implementation)
      const port = parseMcpPort(options.port);

      spinner.text = `Starting MCP HTTP server on port ${port}...`;

      // For now, HTTP mode is not implemented
      spinner.warn('HTTP mode not yet implemented. Use --stdio (default) instead.');
      const rows = [
        chalk.yellow('HTTP server mode is planned for a future release.'),
        chalk.gray('For now, use stdio mode with your MCP client.'),
      ];
      console.log();
      for (const row of selectMcpServeEntries(rows, limit)) {
        console.log(row);
      }
    }
  } catch (err) {
    spinner.fail('Failed to start MCP server');
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

// ─── MCP Status Command ──────────────────────────────────────

/** Keep the CLI status inventory aligned with the tools registered by the MCP server. */
export const MCP_TOOLS = [
  'savestate_snapshot',
  'savestate_restore',
  'savestate_list',
  'savestate_status',
  'savestate_memory_store',
  'savestate_memory_search',
  'savestate_memory_delete',
  'savestate_search_snapshots',
  'savestate_stats',
  'add_memories',
  'search_memory',
  'list_memories',
  'delete_memory',
  'delete_all_memories',
];

const MCP_RESOURCES = ['savestate://snapshots', 'savestate://memories'];

export interface McpStatus {
  initialized: boolean;
  enabled: boolean;
  port: number;
  auth: string;
  tools: string[];
  resources: string[];
  pagination?: McpStatusPagination;
}

export interface McpStatusPage {
  offset: number;
  limit: number | null;
  total: number;
  shown: number;
  hasMore: boolean;
  nextOffset: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  suggestedOffset: number | null;
}

export interface McpStatusPagination {
  tools: McpStatusPage;
  resources: McpStatusPage;
}

export function formatMcpStatusPaginationHints(
  pagination: McpStatusPagination,
  pageSizeFlag: '--limit' | '--page-size' = '--limit',
): string[] {
  const hints: string[] = [];
  for (const [label, page] of [
    ['Tools', pagination.tools],
    ['Resources', pagination.resources],
  ] as const) {
    if (page.shown === 0 && page.total > 0) {
      const suggestedOffset = page.limit === null
        ? 0
        : Math.floor((page.total - 1) / page.limit) * page.limit;
      const limit = page.limit === null ? '' : ` ${pageSizeFlag} ${page.limit}`;
      hints.push(`${label} page is empty: use --offset ${suggestedOffset}${limit}.`);
      continue;
    }
    if (page.total > 0 && page.hasPrevious && page.previousOffset !== null && page.limit !== null) {
      hints.push(`${label} previous page: use --offset ${page.previousOffset} ${pageSizeFlag} ${page.limit}.`);
    }
    if (page.hasMore && page.nextOffset !== null && page.limit !== null) {
      hints.push(`${label} next page: use --offset ${page.nextOffset} ${pageSizeFlag} ${page.limit}.`);
    }
  }
  return hints;
}

/** Explain how many entries are visible when status output is paged. */
export function formatMcpStatusCollectionHeading(
  label: string,
  page: McpStatusPage,
): string {
  return `${label} (${page.shown}/${page.total} shown):`;
}

export function getMcpStatusPage(
  total: number,
  shown: number,
  offset = 0,
  limit?: number,
): McpStatusPage {
  const hasMore = limit !== undefined && offset + shown < total;
  const hasPrevious = limit !== undefined && offset > 0;
  const suggestedOffset = shown === 0 && total > 0
    ? limit === undefined
      ? 0
      : Math.floor((total - 1) / limit) * limit
    : null;
  return {
    offset,
    limit: limit ?? null,
    total,
    shown,
    hasMore,
    nextOffset: hasMore ? offset + shown : null,
    hasPrevious,
    previousOffset: hasPrevious ? Math.max(0, offset - limit!) : null,
    suggestedOffset,
  };
}

export function formatMcpStatusJson(status: McpStatus): string {
  const pagination = status.pagination ?? {
    tools: getMcpStatusPage(status.tools.length, status.tools.length),
    resources: getMcpStatusPage(status.resources.length, status.resources.length),
  };
  return JSON.stringify(
    {
      initialized: status.initialized,
      enabled: status.enabled,
      port: status.port,
      auth: status.auth,
      tools: status.tools,
      resources: status.resources,
      pagination,
    },
    null,
    2,
  );
}

export interface McpStatusMissingJson {
  found: false;
  initialized: false;
  enabled: false;
}

export function formatMcpStatusMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      initialized: false,
      enabled: false,
    },
    null,
    2,
  );
}

export interface McpImportJson {
  input: string;
  sourceAgent: string;
  targetAgent: string;
  importedMemories: number;
  totalMemories: number;
  snapshots: number;
  merge: boolean;
  offset: number;
  limit?: number;
}

export function formatMcpImportJson(result: McpImportJson): string {
  return JSON.stringify(
    {
      input: result.input,
      sourceAgent: result.sourceAgent,
      targetAgent: result.targetAgent,
      importedMemories: result.importedMemories,
      totalMemories: result.totalMemories,
      snapshots: result.snapshots,
      merge: result.merge,
      offset: result.offset,
      ...(result.limit === undefined ? {} : { limit: result.limit }),
    },
    null,
    2,
  );
}

export interface McpImportMissingJson {
  found: false;
  input: string;
  importedMemories: 0;
  totalMemories: 0;
  snapshots: 0;
}

export function formatMcpImportMissingJson(input: string): string {
  return JSON.stringify(
    {
      found: false,
      input,
      importedMemories: 0,
      totalMemories: 0,
      snapshots: 0,
    },
    null,
    2,
  );
}

export interface McpExportJson {
  agent: string;
  output: string;
  memories: number;
  snapshots: number;
  includeSnapshots: boolean;
  written: boolean;
  offset: number;
  limit?: number;
}

export function formatMcpExportJson(result: McpExportJson): string {
  return JSON.stringify(
    {
      agent: result.agent,
      output: result.output,
      memories: result.memories,
      snapshots: result.snapshots,
      includeSnapshots: result.includeSnapshots,
      written: result.written,
      offset: result.offset,
      ...(result.limit === undefined ? {} : { limit: result.limit }),
    },
    null,
    2,
  );
}

export interface McpExportMissingJson {
  found: false;
  agent: string;
  output: string;
  memories: 0;
  snapshots: 0;
  written: false;
}

export function formatMcpExportMissingJson(agent: string, output: string): string {
  return JSON.stringify(
    {
      found: false,
      agent,
      output,
      memories: 0,
      snapshots: 0,
      written: false,
    },
    null,
    2,
  );
}

interface MCPStatusOptions {
  json?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
}

async function mcpStatusCommand(options: MCPStatusOptions): Promise<void> {
  const offset = parseMcpStatusOffset(options.offset) ?? 0;
  const limit = resolveMcpLimit(options.limit, options.pageSize, parseMcpStatusLimit);
  const tools = selectMcpStatusItems(selectMcpStatusOffsetEntries(MCP_TOOLS, offset), limit);
  const resources = selectMcpStatusItems(selectMcpStatusOffsetEntries(MCP_RESOURCES, offset), limit);
  const initialized = isInitialized();
  let configured = false;
  let enabled = false;
  let port = 3333;
  let auth = 'none';

  if (initialized) {
    const config = await loadConfig();
    if (config.mcp) {
      configured = true;
      enabled = config.mcp.enabled;
      port = config.mcp.port;
      auth = config.mcp.auth.type;
    }
  }

  const status: McpStatus = {
    initialized,
    enabled,
    port,
    auth,
    tools,
    resources,
    pagination: {
      tools: getMcpStatusPage(MCP_TOOLS.length, tools.length, offset, limit),
      resources: getMcpStatusPage(MCP_RESOURCES.length, resources.length, offset, limit),
    },
  };

  if (options.json) {
    if (!initialized) {
      console.log(formatMcpStatusMissingJson());
      return;
    }
    console.log(formatMcpStatusJson(status));
    return;
  }

  console.log(chalk.cyan('\nMCP Server Status\n'));

  if (!initialized) {
    console.log(chalk.yellow('SaveState: Not initialized'));
    console.log(chalk.gray('Run `savestate init` to set up SaveState.'));
    return;
  }

  console.log(chalk.green('SaveState: Initialized'));

  console.log('\nMCP Configuration:');
  if (configured) {
    console.log(`  Enabled: ${enabled ? chalk.green('Yes') : chalk.gray('No')}`);
    console.log(`  Port: ${chalk.cyan(port)}`);
    console.log(`  Auth: ${chalk.cyan(auth)}`);
  } else {
    console.log(chalk.gray('  Not configured (using defaults)'));
    console.log(`  Enabled: ${chalk.gray('No')}`);
    console.log(`  Port: ${chalk.cyan('3333')}`);
    console.log(`  Auth: ${chalk.cyan('none')}`);
  }

  console.log(
    '\n' +
      formatMcpStatusCollectionHeading(
        'Available MCP Tools',
        status.pagination!.tools,
      ),
  );
  for (const tool of tools) {
    console.log(chalk.gray(`  - ${tool}`));
  }

  console.log(
    '\n' +
      formatMcpStatusCollectionHeading(
        'Available MCP Resources',
        status.pagination!.resources,
      ),
  );
  for (const resource of resources) {
    console.log(chalk.gray(`  - ${resource}`));
  }

  const paginationHints = formatMcpStatusPaginationHints(
    status.pagination!,
    options.pageSize === undefined ? '--limit' : '--page-size',
  );
  if (paginationHints.length > 0) {
    console.log('\n' + chalk.cyan('Pagination:'));
    for (const hint of paginationHints) {
      console.log(chalk.gray(`  ${hint}`));
    }
  }

  console.log('\n' + chalk.cyan('Usage:'));
  console.log(chalk.gray('  To start the MCP server: savestate mcp serve'));
  console.log(chalk.gray('  To configure in Claude Code:'));
  console.log(chalk.gray('    Add to ~/.claude/settings.json:'));
  console.log(chalk.gray('    {'));
  console.log(chalk.gray('      "mcpServers": {'));
  console.log(chalk.gray('        "savestate": {'));
  console.log(chalk.gray('          "command": "npx",'));
  console.log(chalk.gray('          "args": ["@savestate/cli", "mcp", "serve"]'));
  console.log(chalk.gray('        }'));
  console.log(chalk.gray('      }'));
  console.log(chalk.gray('    }'));
}

// ─── MCP Export Command ──────────────────────────────────────

interface MCPExportOptions {
  agent?: string;
  output?: string;
  includeSnapshots?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
  json?: boolean;
}

async function mcpExportCommand(options: MCPExportOptions): Promise<void> {
  const spinner = options.json ? null : ora('Exporting memory passport...').start();

  try {
    const agentId = parseMcpAgent(options.agent) ?? 'default';
    const output = parseMcpOutput(options.output);
    const limit = resolveMcpLimit(options.limit, options.pageSize, parseMcpExportLimit);
    const offset = parseMcpExportOffset(options.offset);

    if (!isInitialized()) {
      if (options.json) {
        console.log(formatMcpExportMissingJson(agentId, output ?? ''));
        return;
      }
      spinner?.fail('SaveState not initialized');
      console.error(chalk.red('Run `savestate init` first.'));
      process.exit(1);
    }
    const outputPath = output ?? `passport-${agentId}-${Date.now()}.json`;

    // Create namespace for the agent
    const namespace: Namespace = {
      org_id: 'default',
      app_id: 'default',
      agent_id: agentId,
    };

    // Get memories
    const storage = new InMemoryCheckpointStorage();
    const lane = new KnowledgeLane(storage);

    // Note: In a real implementation, we'd load from persistent storage
    // For now, we'll export from the index
    const memories: PassportMemory[] = selectMcpExportItems(
      selectMcpExportOffsetItems([], offset),
      limit,
    );

    // Get snapshots
    if (spinner) spinner.text = 'Loading snapshots...';
    const index = await loadIndex();
    const snapshots: PassportSnapshot[] = selectMcpExportSnapshots(
      index.snapshots
        .filter((s) => !options.agent || s.platform.includes(agentId) || s.id.includes(agentId))
        .map((s) => ({
          id: s.id,
          timestamp: s.timestamp,
          platform: s.platform,
          label: s.label,
          size: s.size,
        })),
      options.includeSnapshots,
      offset,
      limit,
    );

    if (options.json && memories.length === 0 && snapshots.length === 0) {
      console.log(formatMcpExportMissingJson(agentId, outputPath));
      return;
    }

    // Create passport
    const passport: MemoryPassport = {
      version: '1.0.0',
      exported_at: new Date().toISOString(),
      source_agent: {
        id: agentId,
        platform: 'savestate',
        name: `SaveState Agent ${agentId}`,
      },
      memories,
      snapshots,
      metadata: {
        total_memories: memories.length,
        total_snapshots: snapshots.length,
        export_tool: 'savestate-cli',
        export_tool_version: '0.9.0',
      },
    };

    // Write to file
    if (spinner) spinner.text = 'Writing passport file...';
    await writeFile(outputPath, JSON.stringify(passport, null, 2), 'utf-8');

    if (options.json) {
      console.log(formatMcpExportJson({
        agent: agentId,
        output: outputPath,
        memories: memories.length,
        snapshots: snapshots.length,
        includeSnapshots: options.includeSnapshots ?? false,
        written: true,
        offset: offset ?? 0,
        limit,
      }));
      return;
    }

    spinner?.succeed('Memory passport exported successfully!');
    console.log('');
    console.log(`Output: ${chalk.cyan(outputPath)}`);
    console.log(`Agent: ${chalk.cyan(agentId)}`);
    console.log(`Memories: ${chalk.cyan(memories.length)}`);
    console.log(`Snapshots: ${chalk.cyan(snapshots.length)}`);
    console.log('');
    console.log(chalk.gray('Import this passport with: savestate mcp import --input ' + outputPath));
  } catch (err) {
    spinner?.fail('Export failed');
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

// ─── MCP Import Command ──────────────────────────────────────

interface MCPImportOptions {
  input?: string;
  agent?: string;
  merge?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
  json?: boolean;
}

interface McpCommandOptions {
  port?: string;
  stdio?: boolean;
  json?: boolean;
  agent?: string;
  output?: string;
  includeSnapshots?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
  input?: string;
  merge?: boolean;
}

export async function mcpCommand(
  rawSubcommand: string | undefined,
  options: McpCommandOptions,
): Promise<void> {
  const subcommand = parseMcpSubcommand(rawSubcommand);
  switch (subcommand) {
    case 'serve':
      return mcpServeCommand(options);
    case 'status':
      return mcpStatusCommand(options);
    case 'export':
      return mcpExportCommand(options);
    case 'import':
      return mcpImportCommand(options);
  }
}

async function mcpImportCommand(options: MCPImportOptions): Promise<void> {
  const spinner = options.json ? null : ora('Importing memory passport...').start();

  try {
    const agentId = parseMcpAgent(options.agent);
    const input = parseMcpInput(options.input);
    const limit = resolveMcpLimit(options.limit, options.pageSize, parseMcpImportLimit);
    const offset = parseMcpImportOffset(options.offset);

    if (!isInitialized()) {
      if (options.json) {
        console.log(formatMcpImportMissingJson(input ?? ''));
        return;
      }
      spinner?.fail('SaveState not initialized');
      console.error(chalk.red('Run `savestate init` first.'));
      process.exit(1);
    }

    const inputPath = input ?? '';

    if (!existsSync(inputPath)) {
      if (options.json) {
        console.log(formatMcpImportMissingJson(inputPath));
        return;
      }
      spinner?.fail('Passport file not found');
      console.error(chalk.red(`File not found: ${inputPath}`));
      process.exit(1);
    }

    // Read passport file
    if (spinner) spinner.text = 'Reading passport file...';
    const passportData = await readFile(inputPath, 'utf-8');
    const passport: unknown = JSON.parse(passportData);

    // Validate passport format
    if (!isValidMemoryPassport(passport)) {
      spinner?.fail('Invalid passport format');
      console.error(chalk.red('The file does not appear to be a valid memory passport.'));
      process.exit(1);
    }

    const targetAgent = agentId ?? passport.source_agent.id;

    // Create namespace for the target agent
    const namespace: Namespace = {
      org_id: 'default',
      app_id: 'default',
      agent_id: targetAgent,
    };

    // Import memories
    if (spinner) spinner.text = 'Importing memories...';
    const storage = new InMemoryCheckpointStorage();
    const lane = new KnowledgeLane(storage);

    let importedMemories = 0;
    for (const memory of selectMcpImportItems(
      selectMcpImportOffsetItems(passport.memories, offset),
      limit,
    )) {
      try {
        await lane.storeMemory({
          namespace,
          content: memory.content,
          content_type: memory.content_type,
          tags: memory.tags,
          importance: memory.importance,
          source: {
            type: memory.source.type as 'user_input' | 'tool_output' | 'agent_inference' | 'external' | 'system',
            identifier: memory.source.identifier,
          },
        });
        importedMemories++;
      } catch (err) {
        // Skip failed imports but continue
        console.error(chalk.yellow(`\nWarning: Failed to import memory ${memory.id}`));
      }
    }

    if (options.json) {
      console.log(formatMcpImportJson({
        input: inputPath,
        sourceAgent: passport.source_agent.id,
        targetAgent,
        importedMemories,
        totalMemories: passport.memories.length,
        snapshots: passport.snapshots.length,
        merge: options.merge ?? false,
        offset: offset ?? 0,
        limit,
      }));
      return;
    }

    spinner?.succeed('Memory passport imported successfully!');
    console.log('');
    console.log(`Source: ${chalk.cyan(inputPath)}`);
    console.log(`Original agent: ${chalk.cyan(passport.source_agent.id)}`);
    console.log(`Target agent: ${chalk.cyan(targetAgent)}`);
    console.log(`Memories imported: ${chalk.cyan(importedMemories)} / ${passport.memories.length}`);
    console.log(`Snapshots referenced: ${chalk.cyan(passport.snapshots.length)}`);
    console.log('');
    console.log(chalk.gray('Note: Snapshot data must be transferred separately using savestate restore.'));
  } catch (err) {
    spinner?.fail('Import failed');
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

// ─── Register MCP Commands ───────────────────────────────────

export function registerMCPCommands(program: Command): void {
  program
    .command('mcp [subcommand]')
    .description('MCP server commands for cross-platform interoperability (serve, status, export, import; defaults to serve; single non-empty subcommand: serve, status, export, or import)')
    .option('-p, --port <port>', 'HTTP server port (default: 3333)')
    .option('--stdio', 'Use stdio transport (default, recommended for MCP)')
    .option('--no-stdio', 'Use HTTP transport instead of stdio')
    .option('-a, --agent <id>', 'Agent ID to export or import (single non-empty id, default: "default")')
    .option('-o, --output <path>', 'Output file path (single non-empty path, default: passport-{agent}-{timestamp}.json)')
    .option('--include-snapshots', 'Include snapshot metadata in passport')
    .option('--limit <n>', 'Maximum number of MCP tools and resources to show on status, memories and snapshot metadata rows on export, memories to import, or serve status field rows')
    .option('--page-size <n>', 'Readable alias for --limit (use one page-size option at a time)')
    .option('--offset <n>', 'Skip the first N MCP tools and resources on status, snapshot metadata on export, or memories on import before the selected page size (non-negative integer up to 1000)')
    .option('-i, --input <path>', 'Passport file to import (single non-empty path)')
    .option('--merge', 'Merge with existing memories instead of replacing')
    .option('--json', 'Output as JSON')
    .action(mcpCommand);
}
