/**
 * savestate antibodies — Failure antibody commands
 */

import chalk from 'chalk';
import { isInitialized } from '../config.js';
import { AntibodyEngine, AntibodyStore, deriveRuleId } from '../antibodies/index.js';
import type {
  AntibodyRule,
  Intervention,
  PreflightContext,
  RiskLevel,
  SafeActionType,
} from '../antibodies/index.js';

interface AntibodiesOptions {
  id?: string;
  all?: boolean;
  json?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
  tool?: string;
  errorCode?: string;
  path?: string;
  pathPrefix?: string;
  tags?: string;
  risk?: string;
  safeAction?: string;
  confidence?: string;
  semantic?: boolean;
}

const RISK_LEVELS: RiskLevel[] = ['low', 'medium', 'high', 'critical'];
const SAFE_ACTION_TYPES: SafeActionType[] = [
  'retry_with_backoff',
  'check_permissions',
  'validate_inputs',
  'run_read_only_probe',
  'confirm_with_user',
];

export type AntibodiesPreflightReasonJson = 'tool' | 'error_code' | 'path_prefix' | 'tag' | 'semantic';

export interface AntibodiesPreflightWarningJson {
  ruleId: string;
  risk: RiskLevel;
  intervention: Intervention;
  confidence: number;
  safeAction: SafeActionType;
  reasons: AntibodiesPreflightReasonJson[];
}

export interface AntibodiesPreflightJson {
  blocked: boolean;
  elapsedMs: number;
  semanticUsed: boolean;
  matchedRuleIds: string[];
  warnings: AntibodiesPreflightWarningJson[];
}

export function formatAntibodiesPreflightJson(result: AntibodiesPreflightJson): string {
  return JSON.stringify(
    {
      blocked: result.blocked,
      elapsedMs: result.elapsedMs,
      semanticUsed: result.semanticUsed,
      matchedRuleIds: [...result.matchedRuleIds],
      warnings: result.warnings.map((warning) => ({
        ruleId: warning.ruleId,
        risk: warning.risk,
        intervention: warning.intervention,
        confidence: warning.confidence,
        safeAction: warning.safeAction,
        reasons: [...warning.reasons],
      })),
    },
    null,
    2,
  );
}

export interface AntibodiesPreflightMissingJson {
  found: false;
  blocked: false;
  elapsedMs: 0;
  semanticUsed: false;
}

export function formatAntibodiesPreflightMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      blocked: false,
      elapsedMs: 0,
      semanticUsed: false,
    },
    null,
    2,
  );
}

export interface AntibodiesListRuleJson {
  id: string;
  risk: RiskLevel;
  intervention: Intervention;
  active: boolean;
  confidence: number;
  hits: number;
  overrides: number;
  safeAction: SafeActionType;
}

export interface AntibodiesListJson {
  rules: AntibodiesListRuleJson[];
}

export function formatAntibodiesListJson(result: AntibodiesListJson): string {
  return JSON.stringify(
    {
      rules: result.rules.map((rule) => ({
        id: rule.id,
        risk: rule.risk,
        intervention: rule.intervention,
        active: rule.active,
        confidence: rule.confidence,
        hits: rule.hits,
        overrides: rule.overrides,
        safeAction: rule.safeAction,
      })),
    },
    null,
    2,
  );
}

export interface AntibodiesListMissingJson {
  found: false;
  total: 0;
  shown: 0;
}

export function formatAntibodiesListMissingJson(): string {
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

export interface AntibodiesStatsRuleJson {
  id: string;
  risk: RiskLevel;
  intervention: Intervention;
  active: boolean;
  confidence: number;
  hits: number;
  overrides: number;
}

export interface AntibodiesStatsJson {
  totalRules: number;
  activeRules: number;
  retiredRules: number;
  totalHits: number;
  totalOverrides: number;
  rules: AntibodiesStatsRuleJson[];
}

export function formatAntibodiesStatsJson(stats: AntibodiesStatsJson): string {
  return JSON.stringify(
    {
      totalRules: stats.totalRules,
      activeRules: stats.activeRules,
      retiredRules: stats.retiredRules,
      totalHits: stats.totalHits,
      totalOverrides: stats.totalOverrides,
      rules: stats.rules.map((rule) => ({
        id: rule.id,
        risk: rule.risk,
        intervention: rule.intervention,
        active: rule.active,
        confidence: rule.confidence,
        hits: rule.hits,
        overrides: rule.overrides,
      })),
    },
    null,
    2,
  );
}

export interface AntibodiesStatsMissingJson {
  found: false;
  totalRules: 0;
  activeRules: 0;
  retiredRules: 0;
  totalHits: 0;
  totalOverrides: 0;
}

export function formatAntibodiesStatsMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      totalRules: 0,
      activeRules: 0,
      retiredRules: 0,
      totalHits: 0,
      totalOverrides: 0,
    },
    null,
    2,
  );
}

export interface AntibodiesAddJson {
  id: string;
  risk: RiskLevel;
  safeAction: SafeActionType;
  confidence: number;
}

export function formatAntibodiesAddJson(result: AntibodiesAddJson): string {
  return JSON.stringify(
    {
      id: result.id,
      risk: result.risk,
      safeAction: result.safeAction,
      confidence: result.confidence,
    },
    null,
    2,
  );
}

export interface AntibodiesAddMissingJson {
  found: false;
  added: false;
  id: null;
}

export function formatAntibodiesAddMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      added: false,
      id: null,
    },
    null,
    2,
  );
}

export async function antibodiesCommand(rawSubcommand: string, options: AntibodiesOptions): Promise<void> {
  const subcommand = parseAntibodiesSubcommand(rawSubcommand);

  if (!isInitialized()) {
    if (options.json && subcommand === 'list') {
      console.log(formatAntibodiesListMissingJson());
      return;
    }
    if (options.json && subcommand === 'add') {
      console.log(formatAntibodiesAddMissingJson());
      return;
    }
    if (options.json && subcommand === 'stats') {
      console.log(formatAntibodiesStatsMissingJson());
      return;
    }
    if (options.json && subcommand === 'preflight') {
      console.log(formatAntibodiesPreflightMissingJson());
      return;
    }
    console.log();
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  console.log();

  const store = new AntibodyStore();

  switch (subcommand) {
    case 'list':
      await listRules(store, options);
      return;
    case 'add':
      await addRule(store, options);
      return;
    case 'preflight':
      await runPreflight(store, options);
      return;
    case 'stats':
      await showStats(store, options);
      return;
  }
}

async function listRules(store: AntibodyStore, options: AntibodiesOptions): Promise<void> {
  const rules = applyAntibodiesFilters(await store.list({ activeOnly: !options.all }), options);

  if (options.json) {
    console.log(
      formatAntibodiesListJson({
        rules: rules.map((rule) => ({
          id: rule.id,
          risk: rule.risk,
          intervention: rule.intervention,
          active: !rule.retired_at,
          confidence: rule.confidence,
          hits: rule.hits,
          overrides: rule.overrides,
          safeAction: rule.safe_action.type,
        })),
      }),
    );
    return;
  }

  console.log(chalk.bold('🧬 Failure Antibodies'));
  console.log(chalk.dim(`   ${store.path()}`));
  console.log();

  if (rules.length === 0) {
    console.log(chalk.dim('  No antibody rules found.'));
    console.log(chalk.dim('  Create one: savestate antibodies add --tool <name> --error-code <code>'));
    console.log();
    return;
  }

  for (const rule of rules) {
    const state = rule.retired_at ? chalk.dim('retired') : chalk.green('active');
    const confidence = `${Math.round(rule.confidence * 100)}%`;
    console.log(
      `  ${chalk.cyan(rule.id)}  ${rule.risk.padEnd(8)} ${rule.intervention.padEnd(7)} ${confidence.padEnd(4)} ${state}`,
    );
    console.log(`    trigger: ${formatTrigger(rule)}`);
    console.log(`    safe_action: ${rule.safe_action.type}  hits: ${rule.hits}  overrides: ${rule.overrides}`);
  }

  console.log();
}

async function addRule(store: AntibodyStore, options: AntibodiesOptions): Promise<void> {
  const limit = resolveAntibodiesLimit(options.limit, options.pageSize);
  const tags = parseAntibodiesTags(options.tags) ?? [];
  const tool = parseAntibodiesTool(options.tool);
  const risk = parseAntibodiesRisk(options.risk);
  const safeAction = parseAntibodiesSafeAction(options.safeAction);
  const confidence = parseAntibodiesConfidence(options.confidence);
  const pathPrefix = parseAntibodiesPathPrefix(options.pathPrefix);
  const errorCode = parseAntibodiesErrorCode(options.errorCode);

  if (!tool && !errorCode && !pathPrefix && tags.length === 0) {
    console.log(chalk.red('✗ Provide at least one trigger: --tool, --error-code, --path-prefix, or --tags'));
    process.exit(1);
  }

  const partialRule = {
    trigger: {
      tool,
      error_codes: errorCode ? [errorCode] : undefined,
      path_prefixes: pathPrefix ? [pathPrefix] : undefined,
      tags: tags.length > 0 ? tags : undefined,
    },
    risk,
    safe_action: { type: safeAction },
    scope: {
      project: 'local',
    },
    confidence,
    intervention: 'warn' as const,
  };

  const rule: AntibodyRule = {
    ...partialRule,
    id: parseAntibodiesId(options.id) ?? deriveRuleId(partialRule),
    created_at: new Date().toISOString(),
    source_event_ids: [],
    hits: 0,
    overrides: 0,
  };

  const created = await store.add(rule);

  if (options.json) {
    console.log(
      formatAntibodiesAddJson({
        id: created.id,
        risk: created.risk,
        safeAction: created.safe_action.type,
        confidence: created.confidence,
      }),
    );
    return;
  }

  const rows = [
    chalk.green(`✓ Antibody rule saved: ${created.id}`),
    chalk.dim(`  safe_action=${created.safe_action.type} confidence=${created.confidence}`),
  ];
  for (const row of selectAntibodiesAddEntries(rows, limit)) {
    console.log(row);
  }
  console.log();
}

async function runPreflight(store: AntibodyStore, options: AntibodiesOptions): Promise<void> {
  const limit = resolveAntibodiesLimit(options.limit, options.pageSize);
  const offset = parseAntibodiesPreflightOffset(options.offset);
  const context: PreflightContext = {
    tool: parseAntibodiesTool(options.tool),
    error_code: parseAntibodiesErrorCode(options.errorCode),
    path: parseAntibodiesPath(options.path),
    tags: parseAntibodiesTags(options.tags),
  };

  const engine = new AntibodyEngine(store, {
    enableSemanticMatching: options.semantic,
  });

  const result = await engine.preflight(context);
  const warnings = selectAntibodiesPreflightWarnings(
    selectAntibodiesPreflightOffset(result.warnings, offset),
    limit,
  );

  if (options.json) {
    console.log(
      formatAntibodiesPreflightJson({
        blocked: result.blocked,
        elapsedMs: result.elapsed_ms,
        semanticUsed: result.semantic_used,
        matchedRuleIds: [...result.matched_rule_ids],
        warnings: warnings.map((warning) => ({
          ruleId: warning.rule_id,
          risk: warning.risk,
          intervention: warning.intervention,
          confidence: warning.confidence,
          safeAction: warning.safe_action.type,
          reasons: [...warning.reason_codes],
        })),
      }),
    );
    return;
  }

  console.log(chalk.bold('🔎 Antibody Preflight'));
  console.log(chalk.dim(`   elapsed=${result.elapsed_ms}ms semantic=${result.semantic_used ? 'on' : 'off'}`));
  console.log();

  if (warnings.length === 0) {
    console.log(chalk.green('  No warnings.'));
    console.log();
    return;
  }

  for (const warning of warnings) {
    console.log(
      `  ${chalk.yellow('warn')} ${chalk.cyan(warning.rule_id)} ${warning.risk} ${warning.safe_action.type} confidence=${warning.confidence.toFixed(2)}`,
    );
    console.log(`    reasons: ${warning.reason_codes.join(', ')}`);
  }

  console.log();
}

async function showStats(store: AntibodyStore, options: AntibodiesOptions): Promise<void> {
  const stats = await store.stats();
  const rules = applyAntibodiesStatsFilters(stats.rules, options);

  if (options.json) {
    console.log(
      formatAntibodiesStatsJson({
        totalRules: stats.total_rules,
        activeRules: stats.active_rules,
        retiredRules: stats.retired_rules,
        totalHits: stats.total_hits,
        totalOverrides: stats.total_overrides,
        rules: rules.map((rule) => ({
          id: rule.id,
          risk: rule.risk,
          intervention: rule.intervention,
          active: rule.active,
          confidence: rule.confidence,
          hits: rule.hits,
          overrides: rule.overrides,
        })),
      }),
    );
    return;
  }

  console.log(chalk.bold('📈 Antibody Stats'));
  console.log(chalk.dim(`   ${store.path()}`));
  console.log();
  console.log(`  total rules:     ${stats.total_rules}`);
  console.log(`  active rules:    ${stats.active_rules}`);
  console.log(`  retired rules:   ${stats.retired_rules}`);
  console.log(`  total hits:      ${stats.total_hits}`);
  console.log(`  total overrides: ${stats.total_overrides}`);
  console.log();

  if (rules.length > 0) {
    const top = [...rules]
      .sort((a, b) => b.hits - a.hits || a.id.localeCompare(b.id));
    console.log(chalk.dim('  Top rules by hits:'));
    for (const rule of top) {
      console.log(`    ${rule.id}  hits=${rule.hits} overrides=${rule.overrides} active=${rule.active}`);
    }
    console.log();
  }
}

const MAX_ANTIBODIES_LIMIT = 1000;

/** Parse antibodies list --limit without turning user input errors into an empty rule list. */
export function parseAntibodiesLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ANTIBODIES_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ANTIBODIES_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveAntibodiesLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return parseAntibodiesLimit(pageSizeValue ?? limitValue);
}

/** Keep the first N antibody rules when --limit is set. ANDs with --all. */
export function applyAntibodiesLimit<T>(rules: T[], limit: number | undefined): T[] {
  if (limit === undefined) return rules;
  return rules.slice(0, limit);
}

const MAX_ANTIBODIES_OFFSET = 1000;

/** Parse antibodies list --offset without turning user input errors into an empty rule list. */
export function parseAntibodiesOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_ANTIBODIES_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ANTIBODIES_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N antibody rules when --offset is set. */
export function selectAntibodiesOffsetEntries<T>(rules: T[], offset?: number): T[] {
  if (offset === undefined) return rules;
  return rules.slice(offset);
}

/** Apply antibodies list --offset then --limit. */
export function applyAntibodiesFilters<T>(
  rules: T[],
  options: { offset?: string; limit?: string; pageSize?: string },
): T[] {
  return applyAntibodiesLimit(
    selectAntibodiesOffsetEntries(rules, parseAntibodiesOffset(options.offset)),
    resolveAntibodiesLimit(options.limit, options.pageSize),
  );
}

const MAX_ANTIBODIES_STATS_LIMIT = 1000;

/** Parse antibodies stats --limit without turning user input errors into an empty stats view. */
export function parseAntibodiesStatsLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ANTIBODIES_STATS_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ANTIBODIES_STATS_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N antibody stats rules when --limit is set. */
export function selectAntibodiesStatsRules<T>(rules: T[], limit?: number): T[] {
  if (limit === undefined) return rules;
  return rules.slice(0, limit);
}

const MAX_ANTIBODIES_STATS_OFFSET = 1000;

/** Parse antibodies stats --offset without turning user input errors into an empty stats view. */
export function parseAntibodiesStatsOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_ANTIBODIES_STATS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ANTIBODIES_STATS_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N antibody stats rules when --offset is set. */
export function selectAntibodiesStatsOffsetEntries<T>(rules: T[], offset?: number): T[] {
  if (offset === undefined) return rules;
  return rules.slice(offset);
}

/** Apply antibodies stats --offset then --limit. */
export function applyAntibodiesStatsFilters<T>(
  rules: T[],
  options: { offset?: string; limit?: string; pageSize?: string },
): T[] {
  const limit = resolveAntibodiesLimit(options.limit, options.pageSize);
  return selectAntibodiesStatsRules(
    selectAntibodiesStatsOffsetEntries(rules, parseAntibodiesStatsOffset(options.offset)),
    limit,
  );
}

const MAX_ANTIBODIES_PREFLIGHT_LIMIT = 1000;

/** Parse antibodies preflight --limit without turning user input errors into an empty warning list. */
export function parseAntibodiesPreflightLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ANTIBODIES_PREFLIGHT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ANTIBODIES_PREFLIGHT_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N preflight warnings when --limit is set. */
export function selectAntibodiesPreflightWarnings<T>(warnings: T[], limit?: number): T[] {
  if (limit === undefined) return warnings;
  return warnings.slice(0, limit);
}

const MAX_ANTIBODIES_PREFLIGHT_OFFSET = 1000;

/** Parse antibodies preflight --offset without turning user input into an unbounded skip. */
export function parseAntibodiesPreflightOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ANTIBODIES_PREFLIGHT_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_ANTIBODIES_PREFLIGHT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_ANTIBODIES_PREFLIGHT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N preflight warnings before applying --limit. */
export function selectAntibodiesPreflightOffset<T>(warnings: T[], offset?: number): T[] {
  if (offset === undefined) return warnings;
  return warnings.slice(offset);
}

const MAX_ANTIBODIES_ADD_LIMIT = 1000;

/** Parse antibodies add --limit without turning user input errors into an empty add. */
export function parseAntibodiesAddLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_ANTIBODIES_ADD_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_ANTIBODIES_ADD_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N add status field rows when --limit is set. */
export function selectAntibodiesAddEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

const ANTIBODIES_SUBCOMMANDS = ['list', 'add', 'preflight', 'stats'] as const;
export type AntibodiesSubcommand = (typeof ANTIBODIES_SUBCOMMANDS)[number];
const ANTIBODIES_SUBCOMMAND_LIST = ANTIBODIES_SUBCOMMANDS.join(', ');

/** Parse antibodies subcommand without treating blank or comma-separated values as an action. */
export function parseAntibodiesSubcommand(value: string | undefined): AntibodiesSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty antibodies subcommand (${ANTIBODIES_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty antibodies subcommand (${ANTIBODIES_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((ANTIBODIES_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as AntibodiesSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty antibodies subcommand (${ANTIBODIES_SUBCOMMAND_LIST}).`,
  );
}

/** Parse antibodies --tags without treating blank or empty comma-separated tags as a trigger. */
export function parseAntibodiesTags(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;

  const tags = value.split(',').map((token) => token.trim());
  if (tags.length === 0 || tags.some((token) => token.length === 0)) {
    throw new Error(
      `Invalid --tags value "${value}". Expected one or more non-empty antibody tags (comma-separated).`,
    );
  }

  return [...new Set(tags.map((tag) => tag.toLowerCase()))];
}

/** Parse antibodies --tool without treating blank or comma-separated names as a trigger. */
export function parseAntibodiesTool(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const tool = value.trim();
  if (tool.length === 0 || tool.includes(',') || /\s/.test(tool)) {
    throw new Error(
      `Invalid --tool value "${value}". Expected a single non-empty tool name.`,
    );
  }

  return tool;
}

/** Parse antibodies --error-code without treating blank or comma-separated codes as a trigger. */
export function parseAntibodiesErrorCode(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const code = value.trim();
  if (code.length === 0 || code.includes(',') || /\s/.test(code)) {
    throw new Error(
      `Invalid --error-code value "${value}". Expected a single non-empty error code.`,
    );
  }

  return code.toUpperCase();
}

/** Parse antibodies --id without treating blank or comma-separated ids as a rule id. */
export function parseAntibodiesId(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const id = value.trim();
  if (id.length === 0 || id.includes(',') || /\s/.test(id)) {
    throw new Error(
      `Invalid --id value "${value}". Expected a single non-empty rule id.`,
    );
  }

  return id;
}

/** Parse antibodies --path without treating blank or comma-separated paths as context. */
export function parseAntibodiesPath(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const path = value.trim();
  if (path.length === 0 || path.includes(',') || /\s/.test(path)) {
    throw new Error(
      `Invalid --path value "${value}". Expected a single non-empty path.`,
    );
  }

  return path;
}

/** Parse antibodies add --risk without exiting the CLI process on bad input. */
export function parseAntibodiesRisk(value: string | undefined): RiskLevel {
  if (value === undefined) return 'medium';

  const normalized = value.trim().toLowerCase();
  if ((RISK_LEVELS as string[]).includes(normalized)) {
    return normalized as RiskLevel;
  }

  throw new Error(
    `Invalid --risk value "${value}". Expected one of: ${RISK_LEVELS.join(', ')}.`,
  );
}

/** Parse antibodies add --safe-action without exiting the CLI process on bad input. */
export function parseAntibodiesSafeAction(value: string | undefined): SafeActionType {
  if (value === undefined) return 'validate_inputs';

  const normalized = value.trim().toLowerCase();
  if ((SAFE_ACTION_TYPES as string[]).includes(normalized)) {
    return normalized as SafeActionType;
  }

  throw new Error(
    `Invalid --safe-action value "${value}". Expected one of: ${SAFE_ACTION_TYPES.join(', ')}.`,
  );
}

const DEFAULT_ANTIBODIES_CONFIDENCE = 0.7;

/** Parse antibodies add --confidence without silently turning bad input into 0 or NaN. */
export function parseAntibodiesConfidence(value: string | undefined): number {
  if (value === undefined) return DEFAULT_ANTIBODIES_CONFIDENCE;

  const confidence = Number(value);
  if (value.trim() === '' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new Error(
      `Invalid --confidence value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return Number(confidence.toFixed(3));
}

/** Parse antibodies --path-prefix without treating blank or comma-separated prefixes as a trigger. */
export function parseAntibodiesPathPrefix(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const prefix = value.trim();
  if (prefix.length === 0 || prefix.includes(',') || /\s/.test(prefix)) {
    throw new Error(
      `Invalid --path-prefix value "${value}". Expected a single non-empty path prefix.`,
    );
  }

  return prefix.startsWith('/') ? prefix : `/${prefix}`;
}

function formatTrigger(rule: AntibodyRule): string {
  const parts: string[] = [];
  if (rule.trigger.tool) {
    parts.push(`tool=${rule.trigger.tool}`);
  }
  if (rule.trigger.error_codes?.length) {
    parts.push(`error=${rule.trigger.error_codes.join('|')}`);
  }
  if (rule.trigger.path_prefixes?.length) {
    parts.push(`path=${rule.trigger.path_prefixes.join('|')}`);
  }
  if (rule.trigger.tags?.length) {
    parts.push(`tags=${rule.trigger.tags.join('|')}`);
  }
  return parts.join(' ');
}

function showUsage(): void {
  console.log(chalk.bold('Failure Antibody commands:'));
  console.log();
  console.log('  savestate antibodies list [--all] [--limit <n>|--page-size <n>] [--json]');
  console.log('  savestate antibodies add --tool <name> [--error-code <code>] [--path-prefix <prefix>]');
  console.log('                             [--tags <a,b>] [--risk <level>] [--safe-action <type>]');
  console.log('                             [--confidence <0..1>] [--id <rule-id>] [--limit <n>|--page-size <n>] [--json]');
  console.log('  savestate antibodies preflight [--tool <name>] [--error-code <code>] [--path <path>]');
  console.log('                                  [--tags <a,b>] [--semantic] [--offset <n>] [--limit <n>|--page-size <n>] [--json]');
  console.log('  savestate antibodies stats [--limit <n>|--page-size <n>] [--offset <n>] [--json]');
  console.log();
}
