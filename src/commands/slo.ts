/**
 * SLO CLI Commands
 *
 * CLI commands for monitoring memory freshness SLOs.
 * Implements Issue #108.
 */

import chalk from 'chalk';
import { loadConfig } from '../config.js';
import {
  loadSLOConfig,
  saveSLOConfig,
  validateSLOConfig,
  formatDuration,
  parseDuration,
  getSLOConfigValue,
  setSLOConfigValue,
  DEFAULT_SLO_CONFIG,
  formatSLOReport,
  generateSLOReport,
  evaluateNamespaceCompliance,
  type SLOConfig,
  type SLOComplianceStatus,
  type SLOViolation,
  type SLOReport,
} from '../slo/index.js';
import { KnowledgeLane } from '../checkpoint/memory.js';
import { InMemoryCheckpointStorage } from '../checkpoint/storage/memory.js';
import type { Namespace } from '../checkpoint/types.js';

/**
 * Parse namespace string into Namespace object.
 */
function parseNamespace(ns: string): Namespace {
  const parts = ns.split(':');
  return {
    org_id: parts[0] ?? 'default',
    app_id: parts[1] ?? 'default',
    agent_id: parts[2] ?? 'default',
    user_id: parts[3],
  };
}

const DEFAULT_SLO_PERIOD_DAYS = 7;
const MAX_SLO_PERIOD_DAYS = 365;

/** Parse slo report --period without silently falling back to a 7-day window. */
export function parseSloPeriod(value: string | undefined): number {
  if (value === undefined) return DEFAULT_SLO_PERIOD_DAYS;

  const hours = parseDuration(value);
  const days = hours === null ? Number.NaN : hours / 24;
  if (!Number.isFinite(days) || days <= 0 || days > MAX_SLO_PERIOD_DAYS) {
    throw new Error(
      `Invalid --period value "${value}". Expected a duration like 24h, 7d, or 1w up to ${MAX_SLO_PERIOD_DAYS} days.`,
    );
  }
  return days;
}

const MAX_SLO_REPORT_LIMIT = 1000;
const MAX_SLO_OFFSET = 1000;

/** Parse slo --offset without turning user input errors into an unbounded skip. */
export function parseSloOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SLO_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_SLO_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SLO_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse slo --page as a 1-based page number. */
export function parseSloPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const page = Number(normalized);
  if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(page) || page < 1) {
    throw new Error('Invalid --page value. Expected a positive 1-based page number.');
  }
  return page;
}

/** Resolve page navigation while keeping --offset and --page unambiguous. */
export function resolveSloOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseSloOffset(offsetValue);
  const page = parseSloPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_SLO_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_SLO_OFFSET}.`,
    );
  }
  return resolved;
}

/** Parse slo report --limit without turning user input errors into an empty namespace list. */
export function parseSloReportLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_REPORT_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SLO_REPORT_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_REPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N namespace compliance rows when --limit is set. */
export function selectSloReportNamespaces<T>(rows: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  return rows.slice(start, limit === undefined ? undefined : start + limit);
}

/** Explain how to continue a human-readable SLO report page. */
export function formatSloReportPaginationHint(
  total: number,
  shown: number,
  limit?: number,
  offset = 0,
): string | undefined {
  if (limit === undefined) return undefined;
  if (shown === 0) {
    if (total === 0) return 'No namespace compliance rows found.';
    const suggestedOffset = Math.floor((total - 1) / limit) * limit;
    return `No namespace compliance rows found at offset ${offset}; rerun with --offset ${suggestedOffset} --limit ${limit}.`;
  }

  const lastShown = offset + shown;
  const range = `Showing namespace compliance rows ${offset + 1}-${lastShown} of ${total}.`;
  const next = lastShown < total
    ? ` Next page: --offset ${lastShown} --limit ${limit}.`
    : '';
  const previous = offset > 0
    ? ` Previous page: --offset ${Math.max(0, offset - limit)} --limit ${limit}.`
    : '';
  return `${range}${next}${previous}`;
}

/** Explain how to continue a human-readable SLO status page. */
export function formatSloStatusPaginationHint(
  total: number,
  shown: number,
  limit?: number,
  offset = 0,
): string | undefined {
  if (limit === undefined) return undefined;
  if (shown === 0) {
    if (total === 0) return 'No SLO violations found.';
    const suggestedOffset = Math.floor((total - 1) / limit) * limit;
    return `No SLO violations found at offset ${offset}; rerun with --offset ${suggestedOffset} --limit ${limit}.`;
  }

  const lastShown = offset + shown;
  const range = `Showing SLO violations ${offset + 1}-${lastShown} of ${total}.`;
  const next = lastShown < total
    ? ` Next page: --offset ${lastShown} --limit ${limit}.`
    : '';
  const previous = offset > 0
    ? ` Previous page: --offset ${Math.max(0, offset - limit)} --limit ${limit}.`
    : '';
  return `${range}${next}${previous}`;
}

const MAX_SLO_STATUS_LIMIT = 1000;

/** Parse slo status --limit without turning user input errors into an empty violation list. */
export function parseSloStatusLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_STATUS_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SLO_STATUS_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_STATUS_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N status violations when --limit is set. */
export function selectSloStatusViolations<T>(violations: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  return violations.slice(start, limit === undefined ? undefined : start + limit);
}

const MAX_SLO_CONFIG_LIMIT = 1000;

/** Parse slo config --limit without turning user input errors into an empty config. */
export function parseSloConfigLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_CONFIG_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SLO_CONFIG_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_SLO_CONFIG_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N SLO config setting rows when --limit is set. */
export function selectSloConfigEntries<T>(entries: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  return entries.slice(start, limit === undefined ? undefined : start + limit);
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveSloLimit(
  limit: string | undefined,
  pageSize: string | undefined,
  parse: (value: string | undefined, flag?: string) => number | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return pageSize === undefined ? parse(limit) : parse(pageSize, '--page-size');
}

/** Parse slo --namespace without treating blank or comma-separated values as a namespace. */
export function parseSloNamespace(value: string | undefined): string | undefined {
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

export interface SloSetAssignment {
  path: string;
  value: string;
}

const SLO_SUBCOMMANDS = ['status', 'report', 'config'] as const;
export type SloSubcommand = (typeof SLO_SUBCOMMANDS)[number];
const SLO_SUBCOMMAND_LIST = SLO_SUBCOMMANDS.join(', ');

/** Parse slo subcommand without treating blank or comma-separated values as an action. */
export function parseSloSubcommand(value: string | undefined): SloSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty slo subcommand (${SLO_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty slo subcommand (${SLO_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((SLO_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as SloSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty slo subcommand (${SLO_SUBCOMMAND_LIST}).`,
  );
}

/** Parse slo config --set without treating blank or malformed pairs as updates. */
export function parseSloSet(value: string | undefined): SloSetAssignment | undefined {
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

  return { path, value: parsedValue };
}

export interface SloStatusJson {
  enabled: boolean;
  namespace: string;
  compliant: boolean;
  evaluatedAt: string;
  freshness: number;
  relevance: number;
  recall: number;
  crossSession: number;
  failures: number;
  violations: number;
  violationDetails: SloViolationJson[];
  shownViolations: number;
  offset: number;
  limit: number | null;
  page: number | null;
  pageSize: number | null;
  totalPages: number;
  remaining: number;
  hasPrevious: boolean;
  previousOffset: number | null;
  hasMore: boolean;
  nextOffset: number | null;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  guidance: SloStatusPaginationGuidance;
}

export interface SloStatusPaginationGuidance {
  action: 'none' | 'next' | 'previous' | 'retry';
  offset: number | null;
  page: number | null;
}

export interface SloViolationJson {
  sloType: SLOViolation['slo_type'];
  actual: number;
  required: number;
  severity: SLOViolation['severity'];
  description: string;
}

export interface SloConfigJson {
  enabled: boolean;
  alertThresholdPercent: number;
  evaluationIntervalMinutes: number;
  freshness: {
    maxAgeHours: number;
    relevanceThreshold: number;
    recallTargetPercent: number;
  };
  entries: Array<{ key: string; value: boolean | number }>;
  total: number;
  shown: number;
  offset: number;
  limit: number | null;
  page: number | null;
  pageSize: number | null;
  totalPages: number;
  remaining: number;
  hasPrevious: boolean;
  previousOffset: number | null;
  hasMore: boolean;
  nextOffset: number | null;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  guidance: SloConfigPaginationGuidance;
}

export interface SloConfigPaginationGuidance {
  action: 'none' | 'next' | 'previous' | 'retry';
  offset: number | null;
  page: number | null;
}

export interface SloReportJson {
  reportId: string;
  periodStart: string;
  periodEnd: string;
  totalQueries: number;
  freshQueries: number;
  relevantQueries: number;
  successfulRecalls: number;
  totalFailures: number;
  avgStalenessScore: number;
  namespaces: number;
  shownNamespaces: number;
  offset: number;
  limit: number | null;
  page: number | null;
  pageSize: number | null;
  totalPages: number;
  remaining: number;
  hasPrevious: boolean;
  previousOffset: number | null;
  hasMore: boolean;
  nextOffset: number | null;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  guidance: SloReportPaginationGuidance;
}

export interface SloReportPaginationGuidance {
  action: 'none' | 'next' | 'previous' | 'retry';
  offset: number | null;
  page: number | null;
}

export function formatSloStatusJson(
  compliance: SLOComplianceStatus,
  limit?: number,
  offset = 0,
): string {
  const shownViolations = selectSloStatusViolations(compliance.violations, limit, offset);
  const totalViolations = compliance.violations.length;
  const remaining = Math.max(0, totalViolations - offset - shownViolations.length);
  const nextOffset = offset + shownViolations.length < compliance.violations.length
    ? offset + shownViolations.length
    : null;
  const emptyReason = shownViolations.length === 0
    ? totalViolations === 0 ? 'collection' : 'page'
    : null;
  const pageSize = limit ?? null;
  const page = pageSize === null ? null : Math.floor(offset / pageSize) + 1;
  const totalPages = pageSize === null
    ? totalViolations > 0 ? 1 : 0
    : Math.ceil(totalViolations / pageSize);
  const hasPrevious = pageSize !== null && offset > 0 && totalViolations > 0;
  const previousOffset = hasPrevious ? Math.max(0, offset - pageSize) : null;
  const suggestedOffset = emptyReason === 'page'
    ? limit === undefined
      ? 0
      : Math.floor((totalViolations - 1) / limit) * limit
    : null;
  const guidanceOffset = suggestedOffset ?? nextOffset ?? previousOffset;
  const guidance: SloStatusPaginationGuidance = {
    action: suggestedOffset !== null
      ? 'retry'
      : nextOffset !== null
        ? 'next'
        : previousOffset !== null
          ? 'previous'
          : 'none',
    offset: guidanceOffset,
    page: guidanceOffset === null || pageSize === null
      ? null
      : Math.floor(guidanceOffset / pageSize) + 1,
  };
  const record: SloStatusJson = {
    enabled: compliance.slo_config.enabled,
    namespace: compliance.namespace_key,
    compliant: compliance.is_compliant,
    evaluatedAt: compliance.evaluated_at,
    freshness: compliance.freshness_compliance_percent,
    relevance: compliance.relevance_compliance_percent,
    recall: compliance.recall_compliance_percent,
    crossSession: compliance.cross_session_success_percent,
    failures: compliance.failure_count,
    violations: totalViolations,
    violationDetails: shownViolations.map((violation): SloViolationJson => ({
      sloType: violation.slo_type,
      actual: violation.actual_value,
      required: violation.required_value,
      severity: violation.severity,
      description: violation.description,
    })),
    shownViolations: shownViolations.length,
    offset,
    limit: limit ?? null,
    page,
    pageSize,
    totalPages,
    remaining,
    hasPrevious,
    previousOffset,
    hasMore: nextOffset !== null,
    nextOffset,
    emptyReason,
    suggestedOffset,
    guidance,
  };
  return JSON.stringify(record, null, 2);
}

export interface SloStatusMissingJson {
  found: false;
  enabled: false;
  namespace: string;
  compliant: false;
  violations: 0;
}

export function formatSloStatusMissingJson(namespace: string): string {
  return JSON.stringify(
    {
      found: false,
      enabled: false,
      namespace,
      compliant: false,
      violations: 0,
    },
    null,
    2,
  );
}

export function formatSloConfigJson(
  config: SLOConfig,
  limit?: number,
  offset = 0,
): string {
  const entries: Array<{ key: string; value: boolean | number }> = [
    { key: 'enabled', value: config.enabled },
    { key: 'alertThresholdPercent', value: config.alert_threshold_percent },
    { key: 'evaluationIntervalMinutes', value: config.evaluation_interval_minutes },
    { key: 'freshness.maxAgeHours', value: config.freshness.max_age_hours },
    { key: 'freshness.relevanceThreshold', value: config.freshness.relevance_threshold },
    { key: 'freshness.recallTargetPercent', value: config.freshness.recall_target_percent },
  ];
  const visibleEntries = selectSloConfigEntries(entries, limit, offset);
  const total = entries.length;
  const shown = visibleEntries.length;
  const remaining = Math.max(0, total - offset - shown);
  const nextOffset = offset + shown < total ? offset + shown : null;
  const emptyReason = shown === 0 ? (total === 0 ? 'collection' : 'page') : null;
  const pageSize = limit ?? null;
  const page = pageSize === null ? null : Math.floor(offset / pageSize) + 1;
  const totalPages = pageSize === null ? (total > 0 ? 1 : 0) : Math.ceil(total / pageSize);
  const hasPrevious = pageSize !== null && offset > 0;
  const previousOffset = hasPrevious ? Math.max(0, offset - pageSize) : null;
  const suggestedOffset = emptyReason === 'page' && limit !== undefined
    ? Math.floor((total - 1) / limit) * limit
    : null;
  const guidanceOffset = suggestedOffset ?? nextOffset ?? previousOffset;
  const guidance: SloConfigPaginationGuidance = {
    action: suggestedOffset !== null
      ? 'retry'
      : nextOffset !== null
        ? 'next'
        : previousOffset !== null
          ? 'previous'
          : 'none',
    offset: guidanceOffset,
    page: guidanceOffset === null || pageSize === null
      ? null
      : Math.floor(guidanceOffset / pageSize) + 1,
  };

  const record: SloConfigJson = {
    enabled: config.enabled,
    alertThresholdPercent: config.alert_threshold_percent,
    evaluationIntervalMinutes: config.evaluation_interval_minutes,
    freshness: {
      maxAgeHours: config.freshness.max_age_hours,
      relevanceThreshold: config.freshness.relevance_threshold,
      recallTargetPercent: config.freshness.recall_target_percent,
    },
    entries: visibleEntries,
    total,
    shown,
    offset,
    limit: limit ?? null,
    page,
    pageSize,
    totalPages,
    remaining,
    hasPrevious,
    previousOffset,
    hasMore: nextOffset !== null,
    nextOffset,
    emptyReason,
    suggestedOffset,
    guidance,
  };
  return JSON.stringify(record, null, 2);
}

export function formatSloReportJson(
  report: SLOReport,
  totalNamespaces = report.namespace_compliance.length,
  limit?: number,
  offset = 0,
): string {
  const shownNamespaces = report.namespace_compliance.length;
  const remaining = Math.max(0, totalNamespaces - offset - shownNamespaces);
  const nextOffset = offset + shownNamespaces < totalNamespaces
    ? offset + shownNamespaces
    : null;
  const emptyReason = shownNamespaces === 0
    ? totalNamespaces === 0 ? 'collection' : 'page'
    : null;
  const pageSize = limit ?? null;
  const page = pageSize === null ? null : Math.floor(offset / pageSize) + 1;
  const totalPages = pageSize === null
    ? totalNamespaces > 0 ? 1 : 0
    : Math.ceil(totalNamespaces / pageSize);
  const hasPrevious = pageSize !== null && offset > 0;
  const previousOffset = hasPrevious ? Math.max(0, offset - pageSize) : null;
  const suggestedOffset = emptyReason === 'page' && limit !== undefined
    ? Math.floor((totalNamespaces - 1) / limit) * limit
    : null;
  const guidanceOffset = suggestedOffset ?? nextOffset ?? previousOffset;
  const guidance: SloReportPaginationGuidance = {
    action: suggestedOffset !== null
      ? 'retry'
      : nextOffset !== null
        ? 'next'
        : previousOffset !== null
          ? 'previous'
          : 'none',
    offset: guidanceOffset,
    page: guidanceOffset === null || pageSize === null
      ? null
      : Math.floor(guidanceOffset / pageSize) + 1,
  };
  const record: SloReportJson = {
    reportId: report.report_id,
    periodStart: report.period_start,
    periodEnd: report.period_end,
    totalQueries: report.total_queries,
    freshQueries: report.fresh_queries,
    relevantQueries: report.relevant_queries,
    successfulRecalls: report.successful_recalls,
    totalFailures: report.total_failures,
    avgStalenessScore: report.avg_staleness_score,
    namespaces: totalNamespaces,
    shownNamespaces,
    offset,
    limit: limit ?? null,
    page,
    pageSize,
    totalPages,
    remaining,
    hasPrevious,
    previousOffset,
    hasMore: nextOffset !== null,
    nextOffset,
    emptyReason,
    suggestedOffset,
    guidance,
  };
  return JSON.stringify(record, null, 2);
}

export interface SloReportMissingJson {
  found: false;
  enabled: false;
  reportId: null;
  totalQueries: 0;
  namespaces: 0;
}

export function formatSloReportMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      enabled: false,
      reportId: null,
      totalQueries: 0,
      namespaces: 0,
    },
    null,
    2,
  );
}

/**
 * SLO command handler.
 */
export async function sloCommand(
  rawSubcommand: string,
  options: {
    namespace?: string;
    json?: boolean;
    set?: string;
    period?: string;
    limit?: string;
    pageSize?: string;
    page?: string;
    offset?: string;
  },
): Promise<void> {
  const subcommand = parseSloSubcommand(rawSubcommand);
  switch (subcommand) {
    case 'status':
      await sloStatus(options);
      break;
    case 'report':
      await sloReport(options);
      break;
    case 'config':
      await sloConfig(options);
      break;
  }
}

/**
 * Show SLO compliance status for a namespace.
 */
async function sloStatus(options: { namespace?: string; json?: boolean; limit?: string; pageSize?: string; page?: string; offset?: string }): Promise<void> {
  const limit = resolveSloLimit(options.limit, options.pageSize, parseSloStatusLimit);
  const offset = resolveSloOffset(options.offset, options.page, limit);
  const nsString = parseSloNamespace(options.namespace) ?? 'default:default:default';
  const sloConfig = await loadSLOConfig();

  if (!sloConfig.enabled) {
    if (options.json) {
      console.log(formatSloStatusMissingJson(nsString));
      return;
    }
    console.log(chalk.yellow('SLO monitoring is disabled.'));
    console.log('Enable with: savestate slo config --set enabled=true');
    return;
  }

  const namespace = parseNamespace(nsString);

  // Create storage and service (in production, this would use configured backend)
  const storage = new InMemoryCheckpointStorage();
  const lane = new KnowledgeLane(storage);

  // Get memories and evaluate compliance
  const memories = await lane.listMemories(namespace);
  const results = await storage.searchMemories({
    namespace,
    include_content: false,
    limit: 1000,
  });

  const compliance = evaluateNamespaceCompliance(
    namespace,
    results,
    [], // No failures in demo mode
    0,  // Cross-session attempts
    0,  // Cross-session successes
    sloConfig,
  );

  if (options.json) {
    console.log(formatSloStatusJson(compliance, limit, offset ?? 0));
    return;
  }

  // Display status
  console.log(chalk.bold('\n📊 SLO Compliance Status\n'));
  console.log(`Namespace: ${chalk.cyan(compliance.namespace_key)}`);
  console.log(`Evaluated: ${new Date(compliance.evaluated_at).toLocaleString()}`);
  console.log('');

  const statusIcon = compliance.is_compliant ? chalk.green('✓') : chalk.red('✗');
  const statusText = compliance.is_compliant
    ? chalk.green('COMPLIANT')
    : chalk.red('NOT COMPLIANT');
  console.log(`Status: ${statusIcon} ${statusText}`);
  console.log('');

  // Metrics
  console.log(chalk.bold('Metrics:'));
  console.log(`  Freshness:      ${formatPercent(compliance.freshness_compliance_percent)}`);
  console.log(`  Relevance:      ${formatPercent(compliance.relevance_compliance_percent)}`);
  console.log(`  Recall:         ${formatPercent(compliance.recall_compliance_percent)}`);
  console.log(`  Cross-Session:  ${formatPercent(compliance.cross_session_success_percent)}`);
  console.log(`  Failures:       ${compliance.failure_count}`);
  console.log('');

  // SLO Thresholds
  console.log(chalk.bold('SLO Thresholds:'));
  console.log(`  Max Age:         ${formatDuration(sloConfig.freshness.max_age_hours)}`);
  console.log(`  Relevance:       ${(sloConfig.freshness.relevance_threshold * 100).toFixed(0)}%`);
  console.log(`  Recall Target:   ${sloConfig.freshness.recall_target_percent}%`);
  console.log('');

  // Violations
  const violations = selectSloStatusViolations(compliance.violations, limit, offset);
  if (violations.length > 0) {
    console.log(chalk.bold.red('Violations:'));
    for (const violation of violations) {
      const icon = violation.severity === 'critical' ? '🚨' : '⚠️';
      console.log(`  ${icon} ${violation.description}`);
    }
    console.log('');
  }
  const paginationHint = formatSloStatusPaginationHint(
    compliance.violations.length,
    violations.length,
    limit,
    offset ?? 0,
  );
  if (paginationHint) console.log(`\n${paginationHint}`);
}

/**
 * Generate and display SLO report.
 */
async function sloReport(options: { period?: string; json?: boolean; limit?: string; pageSize?: string; page?: string; offset?: string }): Promise<void> {
  const periodDays = parseSloPeriod(options.period);
  const limit = resolveSloLimit(options.limit, options.pageSize, parseSloReportLimit);
  const offset = resolveSloOffset(options.offset, options.page, limit);
  const sloConfig = await loadSLOConfig();

  if (!sloConfig.enabled && options.json) {
    console.log(formatSloReportMissingJson());
    return;
  }
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - periodDays * 24 * 60 * 60 * 1000);

  // In production, this would aggregate real metrics
  const report = generateSLOReport(
    periodStart.toISOString(),
    periodEnd.toISOString(),
    [], // Query results
    [], // Failures
    0,  // Cross-session attempts
    0,  // Cross-session successes
    [], // Namespace compliance
    0,  // Avg drift score
  );
  const totalNamespaces = report.namespace_compliance.length;
  report.namespace_compliance = selectSloReportNamespaces(report.namespace_compliance, limit, offset);

  if (options.json) {
    console.log(formatSloReportJson(report, totalNamespaces, limit, offset ?? 0));
    return;
  }

  console.log(formatSLOReport(report));
  const paginationHint = formatSloReportPaginationHint(
    totalNamespaces,
    report.namespace_compliance.length,
    limit,
    offset ?? 0,
  );
  if (paginationHint) console.log(`\n${paginationHint}`);
}

/**
 * View or modify SLO configuration.
 */
async function sloConfig(options: { set?: string; json?: boolean; limit?: string; pageSize?: string; page?: string; offset?: string }): Promise<void> {
  const limit = resolveSloLimit(options.limit, options.pageSize, parseSloConfigLimit);
  const offset = resolveSloOffset(options.offset, options.page, limit);
  let config = await loadSLOConfig();

  const assignment = parseSloSet(options.set);
  if (assignment) {
    const { path, value } = assignment;

    // Parse value
    let parsedValue: unknown = value;
    if (value === 'true') parsedValue = true;
    else if (value === 'false') parsedValue = false;
    else if (!isNaN(Number(value))) parsedValue = Number(value);

    // Handle duration values
    if (path.includes('hours') || path.includes('minutes')) {
      const parsed = parseDuration(value);
      if (parsed !== null) {
        parsedValue = path.includes('minutes') ? parsed * 60 : parsed;
      }
    }

    config = setSLOConfigValue(config, path, parsedValue);

    // Validate
    const validation = validateSLOConfig(config);
    if (!validation.valid) {
      console.log(chalk.red('Invalid configuration:'));
      for (const error of validation.errors) {
        console.log(chalk.red(`  - ${error}`));
      }
      process.exit(1);
    }

    await saveSLOConfig(config);
    console.log(chalk.green(`Set ${path} = ${JSON.stringify(parsedValue)}`));
    return;
  }

  if (options.json) {
    console.log(formatSloConfigJson(config, limit, offset ?? 0));
    return;
  }

  // Display config
  console.log(chalk.bold('\n⚙️  SLO Configuration\n'));
  const rows = [
    `Enabled: ${config.enabled ? chalk.green('yes') : chalk.yellow('no')}`,
    `Alert Threshold: ${config.alert_threshold_percent}%`,
    `Evaluation Interval: ${config.evaluation_interval_minutes} minutes`,
    `Max Age: ${formatDuration(config.freshness.max_age_hours)}`,
    `Relevance Threshold: ${(config.freshness.relevance_threshold * 100).toFixed(0)}%`,
    `Recall Target: ${config.freshness.recall_target_percent}%`,
  ];
  for (const row of selectSloConfigEntries(rows, limit, offset)) {
    console.log(row);
  }
  console.log('');

  console.log(chalk.dim('Modify with: savestate slo config --set <key>=<value>'));
  console.log(chalk.dim('Example: savestate slo config --set freshness.max_age_hours=720'));
}

/**
 * Format percentage with color.
 */
function formatPercent(value: number): string {
  const formatted = `${value.toFixed(1)}%`;
  if (value >= 95) return chalk.green(formatted);
  if (value >= 80) return chalk.yellow(formatted);
  return chalk.red(formatted);
}

/**
 * Register SLO commands with CLI.
 */
export function registerSLOCommands(program: import('commander').Command): void {
  program
    .command('slo <subcommand>')
    .description('Memory freshness SLO monitoring (status, report, config; single non-empty subcommand: status, report, or config)')
    .option('-n, --namespace <ns>', 'Namespace (single non-empty org:app:agent[:user])')
    .option('--json', 'Output as JSON')
    .option('--set <key=value>', 'Set a config value (non-empty key=value)')
    .option('-p, --period <duration>', 'Report period (e.g., 7d, 30d)')
    .option('--limit <n>', 'Maximum number of namespace compliance rows to show on report, or status violations, or configuration setting rows on config')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip namespace rows, status violations, or configuration setting rows before applying --limit or --page-size')
    .action(sloCommand);
}
