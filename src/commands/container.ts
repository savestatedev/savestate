import { Command } from 'commander';
import { promises as fs } from 'fs';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { encrypt, decrypt, KeySource } from '../container/crypto.js';
import { getPassphrase } from '../passphrase.js';

const TARGET_STATE_FILE = 'agent_state.json';

async function writeTargetState(targetDir: string, state: string): Promise<string> {
  const resolved = resolve(targetDir);
  await fs.mkdir(resolved, { recursive: true });
  const outFile = join(resolved, TARGET_STATE_FILE);
  await fs.writeFile(outFile, state);
  return outFile;
}

export const INCLUDE_PATHS = ['personality', 'memory', 'tools', 'preferences', 'conversation_history'] as const;

export type IncludePath = (typeof INCLUDE_PATHS)[number];

function isIncludePath(value: string): value is IncludePath {
  return INCLUDE_PATHS.some((path) => path === value);
}

export interface ComponentSelection {
  personality: boolean;
  memory: boolean;
  tools: boolean;
  preferences: boolean;
  conversation_history: boolean;
}

export function validateIncludedComponents(
  value: unknown,
): { components: IncludePath[] } | { error: string } {
  if (!Array.isArray(value)) {
    return { error: 'Error: components must be an array of known state paths.' };
  }
  if (value.length === 0) {
    return { error: 'Error: components must include at least one path.' };
  }

  const seen = new Set<string>();
  const components: IncludePath[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !isIncludePath(entry)) {
      const label = typeof entry === 'string' ? entry : JSON.stringify(entry);
      return {
        error: `Error: Unknown component: ${label}. Allowed: ${INCLUDE_PATHS.join(', ')}.`,
      };
    }
    if (seen.has(entry)) {
      return { error: `Error: Duplicate component: ${entry}.` };
    }
    seen.add(entry);
    components.push(entry);
  }
  return { components };
}

export function missingPackedComponent(
  listed: readonly string[],
  packed: readonly string[],
): string | undefined {
  return listed.find((path) => !packed.includes(path));
}

export function validateExcludedComponents(
  value: unknown,
): { excluded: IncludePath[] } | { error: string } {
  if (!Array.isArray(value)) {
    return { error: 'Error: excluded must be an array of known state paths.' };
  }
  if (value.length === 0) {
    return { error: 'Error: excluded must include at least one path.' };
  }

  const seen = new Set<string>();
  const excluded: IncludePath[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !isIncludePath(entry)) {
      const label = typeof entry === 'string' ? entry : JSON.stringify(entry);
      return {
        error: `Error: Unknown excluded path: ${label}. Allowed: ${INCLUDE_PATHS.join(', ')}.`,
      };
    }
    if (seen.has(entry)) {
      return { error: `Error: Duplicate excluded path: ${entry}.` };
    }
    seen.add(entry);
    excluded.push(entry);
  }
  return { excluded };
}

export function parseIncludePaths(raw?: string): { components: ComponentSelection } | { error: string } {
  if (raw === undefined) {
    return {
      components: {
        personality: true,
        memory: true,
        tools: true,
        preferences: true,
        conversation_history: true,
      },
    };
  }

  const tokens = raw.split(',').map((part) => part.trim().toLowerCase());
  const parts = tokens.filter((part) => part.length > 0);

  if (parts.length === 0) {
    return { error: 'Error: --include requires at least one path.' };
  }

  if (parts.length !== tokens.length) {
    return { error: 'Error: --include path must not be empty.' };
  }

  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part)) {
      return { error: `Error: Duplicate include path: ${part}.` };
    }
    seen.add(part);
  }

  const unknown = parts.filter((part) => !INCLUDE_PATHS.includes(part as IncludePath));
  if (unknown.length > 0) {
    return {
      error: `Error: Unknown include path: ${unknown[0]}. Allowed: ${INCLUDE_PATHS.join(', ')}.`,
    };
  }

  const selected = seen;
  return {
    components: {
      personality: selected.has('personality'),
      memory: selected.has('memory'),
      tools: selected.has('tools'),
      preferences: selected.has('preferences'),
      conversation_history: selected.has('conversation_history'),
    },
  };
}

export function applyExcludePaths(
  components: ComponentSelection,
  raw?: string,
): { components: ComponentSelection } | { error: string } {
  if (raw === undefined) {
    return { components };
  }

  const tokens = raw.split(',').map((part) => part.trim().toLowerCase());
  const parts = tokens.filter((part) => part.length > 0);

  if (parts.length === 0) {
    return { error: 'Error: --exclude requires at least one path.' };
  }

  if (parts.length !== tokens.length) {
    return { error: 'Error: --exclude path must not be empty.' };
  }

  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part)) {
      return { error: `Error: Duplicate exclude path: ${part}.` };
    }
    seen.add(part);
  }

  const unknown = parts.filter((part) => !INCLUDE_PATHS.includes(part as IncludePath));
  if (unknown.length > 0) {
    return {
      error: `Error: Unknown exclude path: ${unknown[0]}. Allowed: ${INCLUDE_PATHS.join(', ')}.`,
    };
  }

  const next: ComponentSelection = { ...components };
  for (const part of parts) {
    if (!components[part as IncludePath]) {
      return { error: `Error: Exclude path not selected: ${part}.` };
    }
    next[part as IncludePath] = false;
  }

  if (!INCLUDE_PATHS.some((path) => next[path])) {
    return { error: 'Error: --exclude cannot remove every component.' };
  }

  return { components: next };
}

export function listExcludedPaths(raw?: string): string[] {
  if (raw === undefined) {
    return [];
  }

  return raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
}

/** Parse container/export --agent without treating blank or comma-separated ids as an agent. */
export function parseContainerAgent(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid --agent value. Expected a single non-empty agent id.',
    );
  }

  const agent = value.trim();
  if (agent.length === 0 || agent.includes(',') || /\s/.test(agent)) {
    throw new Error(
      `Invalid --agent value "${value}". Expected a single non-empty agent id.`,
    );
  }

  return agent;
}

/** Parse export --output without treating blank or comma-separated values as a path. */
export function parseContainerOutput(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const output = value.trim();
  if (output.length === 0 || output.includes(',') || /\s/.test(output)) {
    throw new Error(
      `Invalid --output value "${value}". Expected a single non-empty path.`,
    );
  }

  return output;
}

/** Parse import --in without treating blank or comma-separated values as a path. */
export function parseContainerInput(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const input = value.trim();
  if (input.length === 0 || input.includes(',') || /\s/.test(input)) {
    throw new Error(
      `Invalid --in value "${value}". Expected a single non-empty path.`,
    );
  }

  return input;
}

/** Parse container export --out without treating blank or comma-separated values as a path. */
export function parseContainerOut(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const output = value.trim();
  if (output.length === 0 || output.includes(',') || /\s/.test(output)) {
    throw new Error(
      `Invalid --out value "${value}". Expected a single non-empty path.`,
    );
  }

  return output;
}

/** Parse import --target without treating blank or comma-separated values as a path. */
export function parseContainerTarget(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const target = value.trim();
  if (target.length === 0 || target.includes(',') || /\s/.test(target)) {
    throw new Error(
      `Invalid --target value "${value}". Expected a single non-empty path.`,
    );
  }

  return target;
}

/** Parse export --description without storing blank manifest text. */
export function parseContainerDescription(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const description = value.trim();
  if (description.length === 0) {
    throw new Error(
      `Invalid --description value "${value}". Expected a non-empty description.`,
    );
  }

  return description;
}

/** Parse container --passphrase without treating blank values as a key. */
export function parseContainerPassphrase(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  if (value.trim().length === 0) {
    throw new Error(
      `Invalid --passphrase value "${value}". Expected a non-empty passphrase.`,
    );
  }

  return value;
}

/** Parse container --keyfile without treating blank or comma-separated values as a path. */
export function parseContainerKeyfile(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const keyfile = value.trim();
  if (keyfile.length === 0 || keyfile.includes(',') || /\s/.test(keyfile)) {
    throw new Error(
      `Invalid --keyfile value "${value}". Expected a single non-empty path.`,
    );
  }

  return keyfile;
}

const CONTAINER_EXCLUDE_LIST = INCLUDE_PATHS.join(', ');
const CONTAINER_INCLUDE_LIST = INCLUDE_PATHS.join(', ');

/** Parse container --exclude without silently skipping unknown state paths. */
export function parseContainerExclude(value: string | undefined): IncludePath[] | undefined {
  if (value === undefined) return undefined;

  const paths = value
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (
    paths.length === 0 ||
    paths.some((token) => !(INCLUDE_PATHS as readonly string[]).includes(token))
  ) {
    throw new Error(
      `Invalid --exclude value "${value}". Expected one or more of: ${CONTAINER_EXCLUDE_LIST}.`,
    );
  }

  return paths as IncludePath[];
}

/** Parse container --include without silently packing unknown state paths. */
export function parseContainerInclude(value: string | undefined): IncludePath[] | undefined {
  if (value === undefined) return undefined;

  const paths = value
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (
    paths.length === 0 ||
    paths.some((token) => !(INCLUDE_PATHS as readonly string[]).includes(token))
  ) {
    throw new Error(
      `Invalid --include value "${value}". Expected one or more of: ${CONTAINER_INCLUDE_LIST}.`,
    );
  }

  return paths as IncludePath[];
}

export function resolveBooleanIncludeFlags(options: {
  includePersonality?: boolean;
  includeMemory?: boolean;
  includeTools?: boolean;
  includePreferences?: boolean;
  includeConversationHistory?: boolean;
}): ComponentSelection {
  const includeAll =
    !options.includePersonality &&
    !options.includeMemory &&
    !options.includeTools &&
    !options.includePreferences &&
    !options.includeConversationHistory;

  return {
    personality: includeAll || !!options.includePersonality,
    memory: includeAll || !!options.includeMemory,
    tools: includeAll || !!options.includeTools,
    preferences: includeAll || !!options.includePreferences,
    conversation_history: includeAll || !!options.includeConversationHistory,
  };
}

export function formatImportExcluded(excluded: readonly string[]): string {
  return `  Excluded: ${excluded.join(', ')}`;
}

export function formatExportExcluded(excluded: readonly string[]): string {
  return `  Excluded: ${excluded.join(', ')}`;
}

export function formatImportComponents(components: readonly string[]): string {
  return `  Components: ${components.length > 0 ? components.join(', ') : 'none'}`;
}

const MAX_IMPORT_LIMIT = 1000;

/** Parse import --limit without turning user input errors into an empty component list. */
export function parseImportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_IMPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_IMPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable import page-size alias without silently choosing between limits. */
export function resolveImportLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue ?? limitValue;
}

/** Keep the first N packed components when --limit is set. */
export function selectImportComponents<T>(components: T[], limit?: number): T[] {
  if (limit === undefined) return components;
  return components.slice(0, limit);
}

const MAX_IMPORT_OFFSET = 1000;

/** Parse import --offset without turning user input errors into an empty component list. */
export function parseImportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_IMPORT_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_IMPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_IMPORT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N packed components when --offset is set. */
export function selectImportOffsetEntries<T>(components: T[], offset?: number): T[] {
  if (offset === undefined) return components;
  return components.slice(offset);
}

/** Apply import --offset then --limit. */
export function applyImportFilters<T>(
  components: T[],
  options: { offset?: string; limit?: string; pageSize?: string },
): T[] {
  return selectImportComponents(
    selectImportOffsetEntries(components, parseImportOffset(options.offset)),
    parseImportLimit(resolveImportLimit(options.limit, options.pageSize)),
  );
}

const MAX_CONTAINER_IMPORT_LIMIT = 1000;

/** Resolve the canonical import path while rejecting conflicting aliases. */
export function resolveContainerImportInput(
  inputPath: string | undefined,
  inputAlias: string | undefined,
): string | undefined {
  if (inputPath !== undefined && inputAlias !== undefined && inputPath !== inputAlias) {
    throw new Error('Conflicting import paths: --in and --input must match when both are provided.');
  }
  return inputPath ?? inputAlias;
}

/** Parse container import --limit without turning user input errors into an empty component list. */
export function parseContainerImportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTAINER_IMPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTAINER_IMPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable container-import page-size alias before validation. */
export function resolveContainerImportLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  return resolveImportLimit(limitValue, pageSizeValue);
}

/** Keep the first N packed components when --limit is set on container import. */
export function selectContainerImportComponents<T>(components: T[], limit?: number): T[] {
  if (limit === undefined) return components;
  return components.slice(0, limit);
}

export function formatImportDescription(description: string): string {
  return `  Description: ${description}`;
}

function optionalImportDescription(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const description = value.trim();
  return description.length > 0 ? description : undefined;
}

export function formatImportEncryption(algorithm: string): string {
  return `  Encryption: ${algorithm}`;
}

function optionalImportEncryption(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const algorithm = (value as { algorithm?: unknown }).algorithm;
  if (typeof algorithm !== 'string') {
    return undefined;
  }
  const named = algorithm.trim();
  return named.length > 0 ? named : undefined;
}

export function formatImportKeyDerivation(kdf: string): string {
  return `  Key derivation: ${kdf}`;
}

export function formatImportChecksum(checksum: string): string {
  return `  Checksum: ${checksum}`;
}

export function formatExportChecksum(checksum: string): string {
  return `  Checksum: ${checksum}`;
}

export function formatExportDescription(description: string): string {
  return `  Description: ${description}`;
}

export function formatExportEncryption(algorithm: string): string {
  return `  Encryption: ${algorithm}`;
}

export function formatExportKeyDerivation(kdf: string): string {
  return `  Key derivation: ${kdf}`;
}

export function formatImportSize(payloadBytes: number): string {
  return `  Size: ${payloadBytes} bytes`;
}

export function formatExportSize(payloadBytes: number): string {
  return `  Size: ${payloadBytes} bytes`;
}

export function formatImportContentType(contentType: string): string {
  return `  Content-Type: ${contentType}`;
}

export function formatExportContentType(contentType: string): string {
  return `  Content-Type: ${contentType}`;
}

export function formatImportFormatVersion(formatVersion: number): string {
  return `  Format: v${formatVersion}`;
}

export function formatExportFormatVersion(formatVersion: number): string {
  return `  Format: v${formatVersion}`;
}

export function formatExportCreated(created: string): string {
  return `  Created: ${created}`;
}

export function formatImportAgent(agentId: string): string {
  return `  Agent: ${agentId}`;
}

export function formatImportCreated(created: string): string {
  return `  Created: ${created}`;
}

export function formatImportMode(mode: RestoreMode): string {
  return `  Mode: ${mode}`;
}

export function formatImportTarget(target: string): string {
  return `  Target: ${target}`;
}

export function formatImportInput(inFile: string): string {
  return `  Input: ${inFile}`;
}

export function formatImportPayloadName(name: string): string {
  return `  Payload: ${name}`;
}

export function formatExportPayloadName(name: string): string {
  return `  Payload: ${name}`;
}

export function formatExportAgent(agentId: string): string {
  return `  Agent: ${agentId}`;
}

export function formatExportOutput(out: string): string {
  return `  Output: ${out}`;
}

export function formatExportComponents(components: readonly string[]): string {
  return `  Components: ${components.length > 0 ? components.join(', ') : 'none'}`;
}

const MAX_CONTAINER_EXPORT_LIMIT = 1000;

/** Parse container export --limit without turning user input errors into an empty component list. */
export function parseContainerExportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTAINER_EXPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTAINER_EXPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable container export page-size alias without silently choosing between limits. */
export function resolveContainerExportLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue ?? limitValue;
}

/** Keep the first N packed components when --limit is set on container export. */
export function selectContainerExportComponents<T>(components: T[], limit?: number): T[] {
  if (limit === undefined) return components;
  return components.slice(0, limit);
}

const MAX_CONTAINER_EXPORT_OFFSET = 1000;

/** Parse container export --offset without turning user input errors into an empty component list. */
export function parseContainerExportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTAINER_EXPORT_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CONTAINER_EXPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTAINER_EXPORT_OFFSET}.`,
    );
  }
  return offset;
}

const MAX_EXPORT_LIMIT = 1000;

/** Parse export --limit without turning user input errors into an empty component list. */
export function parseExportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EXPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_EXPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable export page-size alias without silently choosing between limits. */
export function resolveExportLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): string | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSizeValue ?? limitValue;
}

/** Keep the first N packed components when --limit is set. */
export function selectExportComponents<T>(components: T[], limit?: number): T[] {
  if (limit === undefined) return components;
  return components.slice(0, limit);
}

const MAX_EXPORT_OFFSET = 1000;

/** Parse export --offset without turning user input errors into an empty component list. */
export function parseExportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_EXPORT_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_EXPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_EXPORT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N packed components when --offset is set. */
export function selectExportOffsetEntries<T>(components: T[], offset?: number): T[] {
  if (offset === undefined) return components;
  return components.slice(offset);
}

/** Apply export --offset then --limit. */
export function applyExportFilters<T>(
  components: T[],
  options: { offset?: string; limit?: string },
): T[] {
  return selectExportComponents(
    selectExportOffsetEntries(components, parseExportOffset(options.offset)),
    parseExportLimit(options.limit),
  );
}

export interface ExportMissingJson {
  found: false;
  output: string;
  written: false;
  agent: null;
}

export function formatExportMissingJson(output: string): string {
  return JSON.stringify(
    {
      found: false,
      output,
      written: false,
      agent: null,
    },
    null,
    2,
  );
}

export function formatExportResultJson(result: {
  agent: string;
  formatVersion: number;
  created: string;
  checksum: string;
  size: number;
  payloadName: string;
  contentType: string;
  description?: string | null;
  components: readonly string[];
  encryption: string;
  keyDerivation: string;
  excluded?: readonly string[];
  output: string;
  written: boolean;
  overwritten: boolean;
  dryRun: boolean;
}): string {
  return JSON.stringify(
    {
      agent: result.agent,
      formatVersion: result.formatVersion,
      created: result.created,
      checksum: result.checksum,
      size: result.size,
      payloadName: result.payloadName,
      contentType: result.contentType,
      description: result.description ?? null,
      components: result.components,
      encryption: result.encryption,
      keyDerivation: result.keyDerivation,
      excluded: result.excluded && result.excluded.length > 0 ? result.excluded : null,
      output: result.output,
      written: result.written,
      overwritten: result.overwritten,
      dryRun: result.dryRun,
    },
    null,
    2,
  );
}

export function formatImportResultJson(result: {
  agent: string;
  formatVersion?: number | null;
  created: string;
  checksum: string;
  size: number;
  payloadName?: string | null;
  contentType?: string | null;
  description?: string | null;
  components: readonly string[];
  encryption?: string | null;
  keyDerivation?: string | null;
  excluded?: readonly string[];
  input: string;
  target?: string | null;
  mode: RestoreMode;
  restored: boolean;
  dryRun: boolean;
}): string {
  return JSON.stringify(
    {
      agent: result.agent,
      formatVersion: result.formatVersion ?? null,
      created: result.created,
      checksum: result.checksum,
      size: result.size,
      payloadName: result.payloadName ?? null,
      contentType: result.contentType ?? null,
      description: result.description ?? null,
      components: result.components,
      encryption: result.encryption ?? null,
      keyDerivation: result.keyDerivation ?? null,
      excluded: result.excluded && result.excluded.length > 0 ? result.excluded : null,
      input: result.input,
      target: result.target ?? null,
      mode: result.mode,
      restored: result.restored,
      dryRun: result.dryRun,
    },
    null,
    2,
  );
}

export interface ImportMissingJson {
  found: false;
  input: string;
  restored: false;
  agent: null;
}

export function formatImportMissingJson(input: string): string {
  return JSON.stringify(
    {
      found: false,
      input,
      restored: false,
      agent: null,
    },
    null,
    2,
  );
}

function optionalImportPayloadName(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const name = value.trim();
  return name.length > 0 ? name : undefined;
}

function optionalImportKeyDerivation(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const named = (value as { keyDerivation?: unknown }).keyDerivation;
  if (typeof named !== 'string') {
    return undefined;
  }
  const kdf = named.trim();
  return kdf.length > 0 ? kdf : undefined;
}

const IMPORT_METADATA_KEYS = new Set(['agentId', 'version', 'exportedAt']);

export function applyImportInclude(
  state: Record<string, unknown>,
  raw?: string,
): { state: Record<string, unknown>; components: string[] } | { error: string } {
  if (raw === undefined) {
    return {
      state,
      components: Object.keys(state).filter((key) => !IMPORT_METADATA_KEYS.has(key)),
    };
  }

  const parsed = parseIncludePaths(raw);
  if ('error' in parsed) {
    return parsed;
  }

  const selected = INCLUDE_PATHS.filter((path) => parsed.components[path]);
  const next: Record<string, unknown> = {};
  for (const key of IMPORT_METADATA_KEYS) {
    if (key in state) {
      next[key] = state[key];
    }
  }

  const components: string[] = [];
  for (const path of selected) {
    if (!(path in state)) {
      return { error: `Error: Include path not in archive: ${path}.` };
    }
    next[path] = state[path];
    components.push(path);
  }

  return { state: next, components };
}

export function applyImportExclude(
  state: Record<string, unknown>,
  raw?: string,
): { state: Record<string, unknown>; components: string[] } | { error: string } {
  if (raw === undefined) {
    return {
      state,
      components: Object.keys(state).filter((key) => !IMPORT_METADATA_KEYS.has(key)),
    };
  }

  const parsed = applyExcludePaths(
    {
      personality: true,
      memory: true,
      tools: true,
      preferences: true,
      conversation_history: true,
    },
    raw,
  );
  if ('error' in parsed) {
    return parsed;
  }

  const next: Record<string, unknown> = {};
  for (const key of IMPORT_METADATA_KEYS) {
    if (key in state) {
      next[key] = state[key];
    }
  }

  const components: string[] = [];
  for (const path of INCLUDE_PATHS) {
    if (!parsed.components[path] && !(path in state)) {
      return { error: `Error: Exclude path not in archive: ${path}.` };
    }
    if (parsed.components[path] && path in state) {
      next[path] = state[path];
      components.push(path);
    }
  }

  if (components.length === 0) {
    return { error: 'Error: --exclude matched no remaining components in this archive.' };
  }

  return { state: next, components };
}

// Placeholder for actual agent state loading
async function getAgentState(agentId: string, components: ComponentSelection, options?: { silent?: boolean }): Promise<string> {
  if (!options?.silent) {
    console.log(`Loading state for agent: ${agentId}`);
    const enabledComponents = Object.entries(components).filter(([,v]) => v).map(([k]) => k);
    console.log(`Components: ${enabledComponents.join(', ') || 'all'}`);
  }
  
  const state: Record<string, any> = {
    agentId,
    version: 1,
    exportedAt: new Date().toISOString(),
  };
  
  if (components.personality) {
    state.personality = {
      name: agentId,
      description: 'A helpful assistant.',
      traits: ['helpful', 'friendly', 'knowledgeable'],
    };
  }
  
  if (components.memory) {
    state.memory = {
      lastInteraction: new Date().toISOString(),
      facts: [],
      conversations: [],
    };
  }
  
  if (components.tools) {
    state.tools = {
      enabled: [],
      configurations: {},
    };
  }
  
  if (components.preferences) {
    state.preferences = {
      language: 'en',
      timezone: 'UTC',
      formatting: {},
    };
  }

  if (components.conversation_history) {
    state.conversation_history = {
      threads: [],
    };
  }
  
  return JSON.stringify(state, null, 2);
}

export type RestoreMode = 'replace' | 'merge';

// Placeholder for actual agent state restoration
async function restoreAgentState(
  agentId: string, 
  state: string, 
  mode: RestoreMode = 'replace',
  options?: { silent?: boolean },
): Promise<void> {
  const parsedState = JSON.parse(state);

  if (!options?.silent) {
    if (mode === 'merge') {
      console.log(`Merging state into existing agent: ${agentId}`);
      console.log('  - Keeping existing data, adding new entries');
    } else {
      console.log(`Replacing state for agent: ${agentId}`);
      console.log('  - Overwriting all existing data');
    }

    console.log(`Restored state version: ${parsedState.version}`);
    console.log(`Components restored: ${Object.keys(parsedState).filter(k => k !== 'agentId' && k !== 'version' && k !== 'exportedAt').join(', ')}`);
  }
}

export interface ExportOptions {
  agent: string;
  out: string;
  passphrase?: string;
  keyfile?: string;
  include?: string;
  exclude?: string;
  includePersonality?: boolean;
  includeMemory?: boolean;
  includeTools?: boolean;
  includePreferences?: boolean;
  includeConversationHistory?: boolean;
  force?: boolean;
  dryRun?: boolean;
  description?: string;
  json?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
}

export interface ExportResult {
  written: boolean;
  out: string;
  overwritten: boolean;
  dryRun?: boolean;
}

async function resolveKeySource(
  passphrase?: string,
  keyfile?: string,
  options?: { confirm?: boolean },
): Promise<KeySource> {
  if (passphrase && keyfile) {
    throw new Error('Cannot use both --passphrase and --keyfile. Choose one.');
  }
  if (keyfile) {
    return { keyfile };
  }
  if (passphrase) {
    return { passphrase };
  }
  return { passphrase: await getPassphrase({ confirm: options?.confirm }) };
}

export function reportContainerProgress(phase: string, bytes?: number): string {
  const message = bytes === undefined ? phase : `${phase} (${bytes} bytes)`;
  console.log(message);
  return message;
}

export async function exportState(options: ExportOptions): Promise<ExportResult> {
  try {
    const { passphrase, description } = options;
    let keyfile = options.keyfile;
    let out = options.out;
    let agent: string;
    try {
      agent = parseContainerAgent(options.agent);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    let limit: number | undefined;
    try {
      limit = parseExportLimit(resolveExportLimit(options.limit, options.pageSize));
      parseExportOffset(options.offset);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    let trimmedDescription: string | undefined;
    try {
      trimmedDescription = parseContainerDescription(description);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    if (typeof out !== 'string' || out.trim() === '') {
      console.error(`Error: Output path must not be empty: ${JSON.stringify(out)}.`);
      return { written: false, out, overwritten: false };
    }
    try {
      out = parseContainerOutput(out) ?? out;
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    try {
      parseContainerPassphrase(passphrase);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    try {
      keyfile = parseContainerKeyfile(keyfile);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    try {
      parseContainerExclude(options.exclude);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    try {
      parseContainerInclude(options.include);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return { written: false, out, overwritten: false };
    }

    if (keyfile !== undefined) {
      try {
        const keyfileStats = await fs.stat(keyfile);
        if (keyfileStats.isDirectory()) {
          console.error(`Error: Keyfile is a directory: ${keyfile}`);
          return { written: false, out, overwritten: false };
        }
      } catch {
        console.error(`Error: Keyfile not found: ${keyfile}`);
        return { written: false, out, overwritten: false };
      }
      const keyfileContents = await fs.readFile(keyfile);
      if (keyfileContents.length === 0 || keyfileContents.toString('utf8').trim() === '') {
        console.error(`Error: Keyfile has no contents: ${keyfile}`);
        return { written: false, out, overwritten: false };
      }
    }

    let existed = false;
    try {
      const outStats = await fs.stat(out);
      existed = true;
      if (outStats.isDirectory()) {
        console.error(`Error: Output path is a directory: ${out}`);
        return { written: false, out, overwritten: false };
      }
    } catch {
      existed = false;
      try {
        await fs.stat(dirname(out));
      } catch {
        if (options.json) {
          console.log(formatExportMissingJson(out));
          return { written: false, out, overwritten: false };
        }
        console.error(`Error: Output directory not found: ${dirname(out)}`);
        return { written: false, out, overwritten: false };
      }
    }
    try {
      const parentStats = await fs.stat(dirname(out));
      if (!parentStats.isDirectory()) {
        console.error(`Error: Output directory is a file: ${dirname(out)}`);
        return { written: false, out, overwritten: false };
      }
    } catch {
      // Missing parent is reported by writeFile as ENOENT.
    }
    if (existed && !options.force && !options.dryRun) {
      console.error(
        `Error: Output file already exists: ${out}. Use --force to overwrite.`,
      );
      return { written: false, out, overwritten: false };
    }

    const keySource = await resolveKeySource(passphrase, keyfile, { confirm: true });

    let components: ComponentSelection;
    if (options.include !== undefined) {
      const parsed = parseIncludePaths(options.include);
      if ('error' in parsed) {
        console.error(parsed.error);
        process.exit(1);
      }
      components = parsed.components;
    } else {
      components = resolveBooleanIncludeFlags(options);
    }

    const excluded = applyExcludePaths(components, options.exclude);
    if ('error' in excluded) {
      console.error(excluded.error);
      return { written: false, out, overwritten: false };
    }
    components = excluded.components;

    const includedComponents = INCLUDE_PATHS.filter((path) => components[path]);
    const validatedComponents = validateIncludedComponents(includedComponents);
    if ('error' in validatedComponents) {
      console.error(validatedComponents.error);
      return { written: false, out, overwritten: false };
    }
    if (!options.json && (options.include !== undefined || options.exclude !== undefined)) {
      console.log(`Including paths: ${validatedComponents.components.join(', ')}`);
    }
    const excludedPaths = listExcludedPaths(options.exclude);
    if (!options.json && excludedPaths.length > 0) {
      console.log(`Excluding paths: ${excludedPaths.join(', ')}`);
    }

    if (!options.json) {
      reportContainerProgress(`Loading state for agent ${agent}`);
    }
    const agentState = await getAgentState(agent, components, { silent: !!options.json });
    const plaintext = Buffer.from(agentState);

    const formatVersion = 1;
    const created = new Date().toISOString();
    const payloadName = 'agent_state';
    const payloadChecksum = createHash('sha256').update(plaintext).digest('hex');
    const encryptionAlgorithm = 'AES-256-GCM';
    const keyDerivation = 'Argon2id';
    const manifest = {
      formatVersion,
      created,
      agentId: agent,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
      encryption: {
        algorithm: encryptionAlgorithm,
        keyDerivation,
      },
      components: validatedComponents.components,
      ...(options.exclude !== undefined
        ? {
            excluded: options.exclude
              .split(',')
              .map((part) => part.trim().toLowerCase())
              .filter((part) => part.length > 0),
          }
        : {}),
      payloads: [
        {
          name: payloadName,
          contentType: 'application/json',
          byteLength: plaintext.length,
          sha256: payloadChecksum,
        },
      ],
    };
    const contentType = manifest.payloads[0].contentType;

    const manifestBuffer = Buffer.from(JSON.stringify(manifest));
    if (!options.json) {
      reportContainerProgress('Encrypting agent state', plaintext.length);
    }
    const encryptedState = await encrypt(plaintext, keySource);

    // Magic header: 8 bytes "SAVESTAT" + 1 byte version + 7 bytes reserved = 16 bytes
    const magicHeader = Buffer.alloc(16);
    magicHeader.write('SAVESTAT', 0, 'ascii');  // 8 bytes
    magicHeader.writeUInt8(1, 8);               // version at byte 8
    const manifestLength = Buffer.alloc(4);
    manifestLength.writeUInt32LE(manifestBuffer.length, 0);

    const finalBuffer = Buffer.concat([
      magicHeader,
      manifestLength,
      manifestBuffer,
      encryptedState,
    ]);

    if (options.dryRun) {
      if (!options.json) {
        console.log(`\nDRY RUN — no changes will be made`);
      }
    } else {
      if (!options.json) {
        reportContainerProgress(`Writing ${out}`, finalBuffer.length);
      }
      await fs.writeFile(out, finalBuffer);
      if (!options.json) {
        console.log(`Successfully exported agent '${agent}' to ${out}`);
      }
    }
    const shownComponents = selectContainerExportComponents(
      applyExportFilters(validatedComponents.components, options),
      limit,
    );
    if (options.json) {
      console.log(
        formatExportResultJson({
          agent,
          formatVersion,
          created,
          checksum: payloadChecksum,
          size: plaintext.length,
          payloadName,
          contentType,
          description: trimmedDescription ?? null,
          components: shownComponents,
          encryption: encryptionAlgorithm,
          keyDerivation,
          excluded: excludedPaths,
          output: out,
          written: !options.dryRun,
          overwritten: existed && !options.dryRun,
          dryRun: !!options.dryRun,
        }),
      );
    } else {
      console.log(formatExportAgent(agent));
      console.log(formatExportFormatVersion(formatVersion));
      console.log(formatExportCreated(created));
      console.log(formatExportChecksum(payloadChecksum));
      console.log(formatExportSize(plaintext.length));
      console.log(formatExportPayloadName(payloadName));
      console.log(formatExportContentType(contentType));
      if (trimmedDescription) {
        console.log(formatExportDescription(trimmedDescription));
      }
      console.log(formatExportComponents(shownComponents));
      console.log(formatExportEncryption(encryptionAlgorithm));
      console.log(formatExportKeyDerivation(keyDerivation));
      if (excludedPaths.length > 0) {
        console.log(formatExportExcluded(excludedPaths));
      }
      console.log(formatExportOutput(out));
    }
    if (options.dryRun) {
      return { written: false, out, overwritten: false, dryRun: true };
    }
    return { written: true, out, overwritten: existed };
  } catch (error: any) {
    console.error('Export failed:', error.message);
    process.exit(1);
    throw error;
  }
}

export interface RestoreOptions {
  in: string;
  passphrase?: string;
  keyfile?: string;
  merge?: boolean;
  replace?: boolean;
  dryRun?: boolean;
  target?: string;
  include?: string;
  exclude?: string;
  force?: boolean;
  json?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
}

export interface ImportResult {
  dryRun: boolean;
  restored: boolean;
  agentId: string;
  mode: RestoreMode;
  created: string;
  components: string[];
  excluded?: string[];
  description?: string;
  encryptionAlgorithm?: string;
  keyDerivation?: string;
  checksum?: string;
  payloadBytes?: number;
  contentType?: string;
  formatVersion?: number;
  payloadName?: string;
  target?: string;
}

export async function importState(options: RestoreOptions): Promise<ImportResult | undefined> {
  try {
    let { in: inFile, passphrase, keyfile } = options;
    let { target } = options;

    if (typeof inFile !== 'string' || inFile.trim() === '') {
      console.error(`Error: Input path must not be empty: ${JSON.stringify(inFile)}.`);
      return undefined;
    }
    try {
      inFile = parseContainerInput(inFile) ?? inFile;
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    try {
      parseContainerExclude(options.exclude);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    try {
      parseContainerInclude(options.include);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    let limit: number | undefined;
    try {
      limit = parseImportLimit(resolveImportLimit(options.limit, options.pageSize));
      parseImportOffset(options.offset);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    const included = parseIncludePaths(options.include);
    if ('error' in included) {
      console.error(included.error);
      return undefined;
    }

    let excluded = included.components;
    if (options.exclude !== undefined) {
      const parsed = applyExcludePaths(included.components, options.exclude);
      if ('error' in parsed) {
        console.error(parsed.error);
        return undefined;
      }
      excluded = parsed.components;
    }

    if (target !== undefined) {
      if (typeof target !== 'string' || target.trim() === '') {
        console.error(`Error: Target path must not be empty: ${JSON.stringify(target)}.`);
        return undefined;
      }
      try {
        target = parseContainerTarget(target) ?? target;
      } catch (error: any) {
        console.error(`Error: ${error.message}`);
        return undefined;
      }
      try {
        const targetStats = await fs.stat(target);
        if (targetStats.isFile()) {
          console.error(`Error: Target path is a file: ${target}`);
          return undefined;
        }
      } catch {
        try {
          const parentStats = await fs.stat(dirname(target));
          if (!parentStats.isDirectory()) {
            console.error(`Error: Target directory is a file: ${dirname(target)}`);
            return undefined;
          }
        } catch {
          console.error(`Error: Target directory not found: ${dirname(target)}`);
          return undefined;
        }
      }
      if (!options.dryRun) {
        const targetFile = join(resolve(target), TARGET_STATE_FILE);
        try {
          const destStats = await fs.stat(targetFile);
          if (destStats.isFile() && !options.force) {
            console.error(
              `Error: Target file already exists: ${targetFile}. Use --force to overwrite.`,
            );
            return undefined;
          }
        } catch {
        }
      }
    }

    try {
      parseContainerPassphrase(passphrase);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    try {
      keyfile = parseContainerKeyfile(keyfile);
    } catch (error: any) {
      console.error(`Error: ${error.message}`);
      return undefined;
    }

    if (keyfile !== undefined) {
      try {
        const keyfileStats = await fs.stat(keyfile);
        if (keyfileStats.isDirectory()) {
          console.error(`Error: Keyfile is a directory: ${keyfile}`);
          return undefined;
        }
      } catch {
        console.error(`Error: Keyfile not found: ${keyfile}`);
        return undefined;
      }
      const keyfileContents = await fs.readFile(keyfile);
      if (keyfileContents.length === 0 || keyfileContents.toString('utf8').trim() === '') {
        console.error(`Error: Keyfile has no contents: ${keyfile}`);
        return undefined;
      }
    }

    try {
      const inStats = await fs.stat(inFile);
      if (inStats.isDirectory()) {
        console.error(`Error: Input path is a directory: ${inFile}`);
        return undefined;
      }
    } catch {
      if (options.json) {
        console.log(formatImportMissingJson(inFile));
        return undefined;
      }
      console.error(`Error: Input path not found: ${inFile}`);
      return undefined;
    }

    const keySource = await resolveKeySource(passphrase, keyfile);

    // Determine restore mode
    const mode: RestoreMode = options.merge ? 'merge' : 'replace';

    // Check file exists
    try {
      await fs.access(inFile);
    } catch {
      if (options.json) {
        console.log(formatImportMissingJson(inFile));
        return undefined;
      }
      console.error(`Error: File not found: ${inFile}`);
      process.exit(1);
    }

    const fileBuffer = await fs.readFile(inFile);
    if (!options.json) {
      reportContainerProgress(`Reading ${inFile}`, fileBuffer.length);
    }

    // 1. Read header and manifest
    const magic = fileBuffer.subarray(0, 8).toString('ascii');
    const version = fileBuffer.readUInt8(8);
    if (magic !== 'SAVESTAT') {
      console.error('Error: Invalid file format. This does not appear to be a SaveState file.');
      process.exit(1);
    }
    if (version !== 1) {
      console.error(`Error: Unsupported container version (${version}). This version of SaveState supports version 1.`);
      process.exit(1);
    }

    const manifestLength = fileBuffer.readUInt32LE(16);
    const manifestEnd = 20 + manifestLength;
    const manifestBuffer = fileBuffer.subarray(20, manifestEnd);
    const manifest = JSON.parse(manifestBuffer.toString());

    let listedComponents: IncludePath[] | undefined;
    if (manifest && typeof manifest === 'object' && 'components' in manifest) {
      const validated = validateIncludedComponents(manifest.components);
      if ('error' in validated) {
        console.error(validated.error);
        return undefined;
      }
      listedComponents = validated.components;
      if (options.include !== undefined) {
        for (const path of INCLUDE_PATHS) {
          if (included.components[path] && !validated.components.includes(path)) {
            console.error(`Error: Include path not in archive: ${path}.`);
            return undefined;
          }
        }
      }
      if (options.exclude !== undefined) {
        for (const path of INCLUDE_PATHS) {
          if (!excluded[path] && !validated.components.includes(path)) {
            console.error(`Error: Exclude path not in archive: ${path}.`);
            return undefined;
          }
        }
      }
    }

    let excludedComponents: IncludePath[] | undefined;
    if (manifest && typeof manifest === 'object' && 'excluded' in manifest) {
      const validatedExcluded = validateExcludedComponents(manifest.excluded);
      if ('error' in validatedExcluded) {
        console.error(validatedExcluded.error);
        return undefined;
      }
      excludedComponents = validatedExcluded.excluded;
      if (listedComponents) {
        const listed = listedComponents;
        const overlap = validatedExcluded.excluded.find((path) => listed.includes(path));
        if (overlap) {
          console.error(`Error: excluded path is listed: ${overlap}`);
          return undefined;
        }
      }
    }

    // 2. Decrypt and verify
    const encryptedState = fileBuffer.subarray(manifestEnd);
    if (!options.json) {
      reportContainerProgress('Decrypting agent state', encryptedState.length);
    }
    let decryptedState: Buffer;
    try {
      decryptedState = await decrypt(encryptedState, keySource);
    } catch {
      console.error('Error: Decryption failed. The passphrase or keyfile may be incorrect.');
      const agentId = typeof manifest.agentId === 'string' ? manifest.agentId.trim() : '';
      if (agentId) {
        console.error(formatImportAgent(agentId));
      }
      console.error(formatImportMode(mode));
      const formatVersion =
        typeof manifest.formatVersion === 'number' && Number.isFinite(manifest.formatVersion)
          ? manifest.formatVersion
          : undefined;
      if (formatVersion !== undefined) {
        console.error(formatImportFormatVersion(formatVersion));
      }
      const created = typeof manifest.created === 'string' ? manifest.created.trim() : '';
      if (created) {
        console.error(formatImportCreated(created));
      }
      const description = optionalImportDescription(manifest.description);
      if (description) {
        console.error(formatImportDescription(description));
      }
      const encryptionAlgorithm = optionalImportEncryption(manifest.encryption);
      if (encryptionAlgorithm) {
        console.error(formatImportEncryption(encryptionAlgorithm));
      }
      const keyDerivation = optionalImportKeyDerivation(manifest.encryption);
      if (keyDerivation) {
        console.error(formatImportKeyDerivation(keyDerivation));
      }
      const typedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { contentType?: unknown }) =>
            typeof p?.contentType === 'string' && p.contentType.trim() !== '',
          )
        : undefined;
      const contentType =
        typedPayload && typeof typedPayload.contentType === 'string'
          ? typedPayload.contentType.trim()
          : undefined;
      if (contentType) {
        console.error(formatImportContentType(contentType));
      }
      const hashedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { sha256?: unknown }) =>
            typeof p?.sha256 === 'string' && p.sha256.trim() !== '',
          )
        : undefined;
      const checksum =
        hashedPayload && typeof hashedPayload.sha256 === 'string'
          ? hashedPayload.sha256.trim()
          : undefined;
      if (checksum) {
        console.error(formatImportChecksum(checksum));
      }
      const sizedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { byteLength?: unknown }) =>
            typeof p?.byteLength === 'number' && Number.isInteger(p.byteLength) && p.byteLength >= 0,
          )
        : undefined;
      const payloadBytes =
        sizedPayload && typeof sizedPayload.byteLength === 'number'
          ? sizedPayload.byteLength
          : undefined;
      if (payloadBytes !== undefined) {
        console.error(formatImportSize(payloadBytes));
      }
      const namedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { name?: unknown }) => optionalImportPayloadName(p?.name))
        : undefined;
      const payloadName = namedPayload ? optionalImportPayloadName(namedPayload.name) : undefined;
      if (payloadName) {
        console.error(formatImportPayloadName(payloadName));
      }
      if (listedComponents) {
        console.error(formatImportComponents(listedComponents));
      }
      if (excludedComponents) {
        console.error(formatImportExcluded(excludedComponents));
      }
      console.error(formatImportInput(inFile));
      if (target) {
        console.error(formatImportTarget(join(resolve(target), TARGET_STATE_FILE)));
      }
      return undefined;
    }
    
    const payload = manifest.payloads.find((p: any) => p.name === 'agent_state');
    if (!payload) {
      console.error('Error: Invalid container - no agent state found.');
      const agentId = typeof manifest.agentId === 'string' ? manifest.agentId.trim() : '';
      if (agentId) {
        console.error(formatImportAgent(agentId));
      }
      console.error(formatImportMode(mode));
      const formatVersion =
        typeof manifest.formatVersion === 'number' && Number.isFinite(manifest.formatVersion)
          ? manifest.formatVersion
          : undefined;
      if (formatVersion !== undefined) {
        console.error(formatImportFormatVersion(formatVersion));
      }
      const created = typeof manifest.created === 'string' ? manifest.created.trim() : '';
      if (created) {
        console.error(formatImportCreated(created));
      }
      const description = optionalImportDescription(manifest.description);
      if (description) {
        console.error(formatImportDescription(description));
      }
      const encryptionAlgorithm = optionalImportEncryption(manifest.encryption);
      if (encryptionAlgorithm) {
        console.error(formatImportEncryption(encryptionAlgorithm));
      }
      const keyDerivation = optionalImportKeyDerivation(manifest.encryption);
      if (keyDerivation) {
        console.error(formatImportKeyDerivation(keyDerivation));
      }
      const typedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { contentType?: unknown }) =>
            typeof p?.contentType === 'string' && p.contentType.trim() !== '',
          )
        : undefined;
      const typedContentType =
        typedPayload && typeof typedPayload.contentType === 'string'
          ? typedPayload.contentType.trim()
          : undefined;
      if (typedContentType) {
        console.error(formatImportContentType(typedContentType));
      }
      const hashedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { sha256?: unknown }) =>
            typeof p?.sha256 === 'string' && p.sha256.trim() !== '',
          )
        : undefined;
      const checksum =
        hashedPayload && typeof hashedPayload.sha256 === 'string'
          ? hashedPayload.sha256.trim()
          : undefined;
      if (checksum) {
        console.error(formatImportChecksum(checksum));
      }
      const sizedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { byteLength?: unknown }) =>
            typeof p?.byteLength === 'number' && Number.isInteger(p.byteLength) && p.byteLength >= 0,
          )
        : undefined;
      const payloadBytes =
        sizedPayload && typeof sizedPayload.byteLength === 'number'
          ? sizedPayload.byteLength
          : undefined;
      if (payloadBytes !== undefined) {
        console.error(formatImportSize(payloadBytes));
      }
      const namedPayload = Array.isArray(manifest.payloads)
        ? manifest.payloads.find((p: { name?: unknown }) => optionalImportPayloadName(p?.name))
        : undefined;
      const payloadName = namedPayload ? optionalImportPayloadName(namedPayload.name) : undefined;
      if (payloadName) {
        console.error(formatImportPayloadName(payloadName));
      }
      if (listedComponents) {
        console.error(formatImportComponents(listedComponents));
      }
      if (excludedComponents) {
        console.error(formatImportExcluded(excludedComponents));
      }
      console.error(formatImportInput(inFile));
      if (target) {
        console.error(formatImportTarget(join(resolve(target), TARGET_STATE_FILE)));
      }
      process.exit(1);
    }
    const contentType =
      typeof payload.contentType === 'string' && payload.contentType.trim() !== ''
        ? payload.contentType.trim()
        : undefined;

    if (!options.json) {
      reportContainerProgress('Verifying integrity', decryptedState.length);
    }
    const calculatedHash = createHash('sha256').update(decryptedState).digest('hex');
    if (calculatedHash !== payload.sha256) {
      console.error('Error: Integrity check failed. The file may be corrupted or tampered with.');
      const agentId = typeof manifest.agentId === 'string' ? manifest.agentId.trim() : '';
      if (agentId) {
        console.error(formatImportAgent(agentId));
      }
      console.error(formatImportMode(mode));
      const formatVersion =
        typeof manifest.formatVersion === 'number' && Number.isFinite(manifest.formatVersion)
          ? manifest.formatVersion
          : undefined;
      if (formatVersion !== undefined) {
        console.error(formatImportFormatVersion(formatVersion));
      }
      const created = typeof manifest.created === 'string' ? manifest.created.trim() : '';
      if (created) {
        console.error(formatImportCreated(created));
      }
      const description = optionalImportDescription(manifest.description);
      if (description) {
        console.error(formatImportDescription(description));
      }
      const encryptionAlgorithm = optionalImportEncryption(manifest.encryption);
      if (encryptionAlgorithm) {
        console.error(formatImportEncryption(encryptionAlgorithm));
      }
      const keyDerivation = optionalImportKeyDerivation(manifest.encryption);
      if (keyDerivation) {
        console.error(formatImportKeyDerivation(keyDerivation));
      }
      if (contentType) {
        console.error(formatImportContentType(contentType));
      }
      const checksum =
        typeof payload.sha256 === 'string' && payload.sha256.trim() !== ''
          ? payload.sha256.trim()
          : undefined;
      if (checksum) {
        console.error(formatImportChecksum(checksum));
      }
      const payloadBytes =
        typeof payload.byteLength === 'number' && Number.isInteger(payload.byteLength) && payload.byteLength >= 0
          ? payload.byteLength
          : undefined;
      if (payloadBytes !== undefined) {
        console.error(formatImportSize(payloadBytes));
      }
      const payloadName = optionalImportPayloadName(payload.name);
      if (payloadName) {
        console.error(formatImportPayloadName(payloadName));
      }
      if (listedComponents) {
        console.error(formatImportComponents(listedComponents));
      }
      if (excludedComponents) {
        console.error(formatImportExcluded(excludedComponents));
      }
      console.error(formatImportInput(inFile));
      if (target) {
        console.error(formatImportTarget(join(resolve(target), TARGET_STATE_FILE)));
      }
      process.exit(1);
    }
    
    let stateText = decryptedState.toString();
    let parsedState = JSON.parse(stateText) as Record<string, unknown>;
    if (listedComponents) {
      const packed = Object.keys(parsedState).filter((key) => !IMPORT_METADATA_KEYS.has(key));
      const missing = missingPackedComponent(listedComponents, packed);
      if (missing) {
        console.error(`Error: component not packed: ${missing}`);
        return undefined;
      }
      const extra = packed.find((path) => !listedComponents.includes(path as IncludePath));
      if (extra) {
        console.error(`Error: packed path not listed: ${extra}`);
        return undefined;
      }
    }
    if (excludedComponents) {
      const packedExclusion = excludedComponents.find((path) =>
        Object.prototype.hasOwnProperty.call(parsedState, path),
      );
      if (packedExclusion) {
        console.error(`Error: excluded path is packed: ${packedExclusion}`);
        return undefined;
      }
    }
    const imported = applyImportInclude(parsedState, options.include);
    if ('error' in imported) {
      console.error(imported.error);
      return undefined;
    }
    const selected = applyImportExclude(imported.state, options.exclude);
    if ('error' in selected) {
      console.error(selected.error);
      return undefined;
    }
    if (options.include !== undefined || options.exclude !== undefined) {
      parsedState = selected.state;
      stateText = JSON.stringify(parsedState, null, 2);
      if (!options.json) {
        console.log(`Including paths: ${selected.components.join(', ')}`);
      }
    }
    const excludedPaths = listExcludedPaths(options.exclude);
    if (!options.json && excludedPaths.length > 0) {
      console.log(`Excluding paths: ${excludedPaths.join(', ')}`);
    }
    const components = selected.components;
    const shownComponents = selectContainerImportComponents(
      applyImportFilters(components, options),
      limit,
    );
    const description = optionalImportDescription(manifest.description);
    const encryptionAlgorithm = optionalImportEncryption(manifest.encryption);
    const keyDerivation = optionalImportKeyDerivation(manifest.encryption);
    const formatVersion =
      typeof manifest.formatVersion === 'number' && Number.isFinite(manifest.formatVersion)
        ? manifest.formatVersion
        : undefined;
    const payloadName = optionalImportPayloadName(payload.name);
    const result: ImportResult = {
      dryRun: !!options.dryRun,
      restored: !options.dryRun,
      agentId: manifest.agentId,
      mode,
      created: manifest.created,
      components,
      ...(excludedComponents ? { excluded: excludedComponents } : {}),
      ...(description ? { description } : {}),
      ...(encryptionAlgorithm ? { encryptionAlgorithm } : {}),
      ...(keyDerivation ? { keyDerivation } : {}),
      checksum: calculatedHash,
      payloadBytes: decryptedState.length,
      ...(contentType ? { contentType } : {}),
      ...(formatVersion !== undefined ? { formatVersion } : {}),
      ...(payloadName ? { payloadName } : {}),
    };

    const emitImportResult = () => {
      if (options.json) {
        console.log(
          formatImportResultJson({
            agent: manifest.agentId,
            formatVersion,
            created: manifest.created,
            checksum: calculatedHash,
            size: decryptedState.length,
            payloadName,
            contentType,
              description,
              components: shownComponents,
              encryption: encryptionAlgorithm,
            keyDerivation,
            excluded: excludedComponents,
            input: inFile,
            target: result.target,
            mode,
            restored: result.restored,
            dryRun: result.dryRun,
          }),
        );
        return true;
      }
      return false;
    };

    if (options.dryRun) {
      if (target) {
        result.target = join(resolve(target), TARGET_STATE_FILE);
      }
      if (emitImportResult()) {
        return result;
      }
      console.log(`\nDRY RUN — no changes will be made`);
      console.log(formatImportAgent(manifest.agentId));
      console.log(formatImportMode(mode));
      console.log(formatImportCreated(manifest.created));
      if (formatVersion !== undefined) {
        console.log(formatImportFormatVersion(formatVersion));
      }
      if (description) {
        console.log(formatImportDescription(description));
      }
      console.log(formatImportComponents(shownComponents));
      if (encryptionAlgorithm) {
        console.log(formatImportEncryption(encryptionAlgorithm));
      }
      if (keyDerivation) {
        console.log(formatImportKeyDerivation(keyDerivation));
      }
      if (excludedComponents && excludedComponents.length > 0) {
        console.log(formatImportExcluded(excludedComponents));
      }
      if (contentType) {
        console.log(formatImportContentType(contentType));
      }
      console.log(formatImportChecksum(calculatedHash));
      console.log(formatImportSize(decryptedState.length));
      if (payloadName) {
        console.log(formatImportPayloadName(payloadName));
      }
      console.log(formatImportInput(inFile));
      if (result.target) {
        console.log(formatImportTarget(result.target));
      }
      console.log(`  This was a dry run. No agent state was restored.`);
      return result;
    }

    let targetPath: string | undefined;
    if (target) {
      targetPath = await writeTargetState(target, stateText);
      result.target = targetPath;
      if (!options.json) {
        console.log(`Wrote agent state to ${targetPath}`);
      }
    }

    if (!options.json) {
      reportContainerProgress(`Restoring agent ${manifest.agentId}`);
    }
    await restoreAgentState(manifest.agentId, stateText, mode, { silent: !!options.json });

    if (emitImportResult()) {
      return result;
    }

    console.log(`\n✓ Successfully restored agent '${manifest.agentId}' from ${inFile}`);
    console.log(formatImportAgent(manifest.agentId));
    console.log(formatImportMode(mode));
    console.log(formatImportCreated(manifest.created));
    if (formatVersion !== undefined) {
      console.log(formatImportFormatVersion(formatVersion));
    }
    if (description) {
      console.log(formatImportDescription(description));
    }
    console.log(formatImportComponents(shownComponents));
    if (encryptionAlgorithm) {
      console.log(formatImportEncryption(encryptionAlgorithm));
    }
    if (keyDerivation) {
      console.log(formatImportKeyDerivation(keyDerivation));
    }
    if (excludedComponents && excludedComponents.length > 0) {
      console.log(formatImportExcluded(excludedComponents));
    }
    if (contentType) {
      console.log(formatImportContentType(contentType));
    }
    console.log(formatImportChecksum(calculatedHash));
    console.log(formatImportSize(decryptedState.length));
    if (payloadName) {
      console.log(formatImportPayloadName(payloadName));
    }
    console.log(formatImportInput(inFile));
    if (targetPath) {
      console.log(formatImportTarget(targetPath));
    }
    return result;
  } catch (error: any) {
    console.error('Restore failed:', error.message);
    process.exit(1);
  }
}

export function registerContainerCommands(program: Command) {
  // Top-level export command (Issue #152)
  program
    .command('export')
    .description('Export agent state to an encrypted .savestate file with optional path selection. Prints byte-size progress.')
    .requiredOption('-a, --agent <id>', 'ID of the agent to export (single non-empty id)')
    .option('-o, --output <file>', 'Output file path (single non-empty path, default: agent.savestate)', 'agent.savestate')
    .option('-p, --passphrase <pass>', 'Passphrase for encryption (or SAVESTATE_PASSPHRASE / prompt; non-empty)')
    .option('-k, --keyfile <path>', 'Keyfile for encryption (alternative to passphrase; single non-empty path)')
    .option('--include <paths>', 'Comma-separated state paths to include (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--exclude <paths>', 'Comma-separated state paths to exclude (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--include-personality', 'Include personality data')
    .option('--include-memory', 'Include memory data')
    .option('--include-tools', 'Include tool configurations')
    .option('--include-preferences', 'Include user preferences')
    .option('--include-conversation-history', 'Include conversation history')
    .option('--force', 'Overwrite an existing output file')
    .option('--dry-run', 'Show what would be exported without writing')
    .option('--description <text>', 'Optional human-readable description for the export (non-empty)')
    .option('--limit <n>', 'Maximum number of packed components to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--offset <n>', 'Skip the first N packed components (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const result = await exportState({
        agent: opts.agent,
        out: opts.output,
        passphrase: opts.passphrase,
        keyfile: opts.keyfile,
        include: opts.include,
        exclude: opts.exclude,
        includePersonality: opts.includePersonality,
        includeMemory: opts.includeMemory,
        includeTools: opts.includeTools,
        includePreferences: opts.includePreferences,
        includeConversationHistory: opts.includeConversationHistory,
        force: opts.force,
        dryRun: opts.dryRun,
        description: opts.description,
        json: opts.json,
        limit: opts.limit,
        pageSize: opts.pageSize,
        offset: opts.offset,
      });
      if (!result.written && !result.dryRun) {
        process.exit(1);
      }
    });

  // Top-level import command (Issue #153)
  // Note: 'restore' is already used for snapshot restoration in cli.ts
  program
    .command('import <file>')
    .description('Import agent state from an encrypted .savestate file. Prints byte-size progress.')
    .option('-p, --passphrase <pass>', 'Passphrase for decryption (or SAVESTATE_PASSPHRASE / prompt; non-empty)')
    .option('-k, --keyfile <path>', 'Keyfile for decryption (alternative to passphrase; single non-empty path)')
    .option('--include <paths>', 'Comma-separated state paths to restore (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--exclude <paths>', 'Comma-separated state paths to skip (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--merge', 'Merge with existing state (default: replace)')
    .option('--replace', 'Replace existing state completely')
    .option('--dry-run', 'Show what would be imported without restoring')
    .option('--target <dir>', 'Write restored agent state to this directory (single non-empty path)')
    .option('--force', 'Overwrite an existing target file')
    .option('--limit <n>', 'Maximum number of packed components to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--offset <n>', 'Skip the first N packed components (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (file, opts) => {
      const result = await importState({
        in: file,
        passphrase: opts.passphrase,
        keyfile: opts.keyfile,
        merge: opts.merge,
        replace: opts.replace,
        dryRun: opts.dryRun,
        target: opts.target,
        include: opts.include,
        exclude: opts.exclude,
        force: opts.force,
        json: opts.json,
        limit: opts.limit,
        pageSize: opts.pageSize,
        offset: opts.offset,
      });
      if (!result) {
        process.exit(1);
      }
    });

  const container = program
    .command('container')
    .description('Manage encrypted agent state containers.');

  container
    .command('export')
    .description('Export agent state to an encrypted file with optional path selection. Prints byte-size progress.')
    .requiredOption('-a, --agent <id>', 'ID of the agent to export (single non-empty id)')
    .requiredOption('-o, --out <file>', 'Output file path (.savestate, single non-empty path)')
    .option('-p, --passphrase <pass>', 'Passphrase for encryption (or SAVESTATE_PASSPHRASE / prompt; non-empty)')
    .option('-k, --keyfile <path>', 'Keyfile for encryption (single non-empty path)')
    .option('--include <paths>', 'Comma-separated state paths to include (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--exclude <paths>', 'Comma-separated state paths to exclude (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--include-personality', 'Include personality data')
    .option('--include-memory', 'Include memory data')
    .option('--include-tools', 'Include tool configurations')
    .option('--include-preferences', 'Include user preferences')
    .option('--include-conversation-history', 'Include conversation history')
    .option('--force', 'Overwrite an existing output file')
    .option('--dry-run', 'Show what would be exported without writing')
    .option('--description <text>', 'Optional human-readable description for the export (non-empty)')
    .option('--limit <n>', 'Maximum number of packed components to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--offset <n>', 'Skip the first N packed components (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      try {
        opts.out = parseContainerOut(opts.out) ?? opts.out;
        parseContainerExportLimit(resolveContainerExportLimit(opts.limit, opts.pageSize));
        parseContainerExportOffset(opts.offset);
      } catch (error: any) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
      }
      const result = await exportState({
        agent: opts.agent,
        out: opts.out,
        passphrase: opts.passphrase,
        keyfile: opts.keyfile,
        include: opts.include,
        exclude: opts.exclude,
        includePersonality: opts.includePersonality,
        includeMemory: opts.includeMemory,
        includeTools: opts.includeTools,
        includePreferences: opts.includePreferences,
        includeConversationHistory: opts.includeConversationHistory,
        force: opts.force,
        dryRun: opts.dryRun,
        description: opts.description,
        json: opts.json,
        limit: opts.limit,
        pageSize: opts.pageSize,
        offset: opts.offset,
      });
      if (!result.written && !result.dryRun) {
        process.exit(1);
      }
    });

  container
    .command('import')
    .description('Import agent state from an encrypted file. Prints byte-size progress.')
    .option('-i, --in <file>', 'Input file path (.savestate, single non-empty path)')
    .option('--input <file>', 'Alias for --in')
    .option('-p, --passphrase <pass>', 'Passphrase for decryption (or SAVESTATE_PASSPHRASE / prompt; non-empty)')
    .option('-k, --keyfile <path>', 'Keyfile for decryption (single non-empty path)')
    .option('--include <paths>', 'Comma-separated state paths to restore (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--exclude <paths>', 'Comma-separated state paths to skip (one or more of: personality, memory, tools, preferences, conversation_history)')
    .option('--merge', 'Merge with existing state')
    .option('--replace', 'Replace existing state (default)')
    .option('--dry-run', 'Show what would be imported without restoring')
    .option('--target <dir>', 'Write restored agent state to this directory (single non-empty path)')
    .option('--force', 'Overwrite an existing target file')
    .option('--limit <n>', 'Maximum number of packed components to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--offset <n>', 'Skip the first N packed components (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      try {
        parseContainerImportLimit(resolveContainerImportLimit(opts.limit, opts.pageSize));
        parseImportOffset(opts.offset);
      } catch (error: any) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
      }
      let input: string | undefined;
      try {
        input = resolveContainerImportInput(opts.in, opts.input);
      } catch (error: any) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
      }
      if (typeof input !== 'string' || input.trim() === '') {
        console.error('Error: Import requires an input file path via --in (or its --input alias).');
        process.exit(1);
      }
      const result = await importState({
        in: input,
        passphrase: opts.passphrase,
        keyfile: opts.keyfile,
        merge: opts.merge,
        replace: opts.replace,
        dryRun: opts.dryRun,
        target: opts.target,
        include: opts.include,
        exclude: opts.exclude,
        force: opts.force,
        json: opts.json,
        limit: opts.limit,
        pageSize: opts.pageSize,
        offset: opts.offset,
      });
      if (!result) {
        process.exit(1);
      }
    });
}
