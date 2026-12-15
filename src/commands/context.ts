/**
 * CLI Commands for Preflight Context Compiler
 * Issue #54: compile, explain, validate commands
 */

import { existsSync, readFileSync } from 'node:fs';
import { Command } from 'commander';
import {
  ContextCompiler,
  CompileRequest,
  DEFAULT_BUDGET_ALLOCATION,
  DEFAULT_SCORING_WEIGHTS,
  type BudgetAllocation,
  type ExplanationTrace,
  type RunBrief,
  type ScoringWeights,
  type ValidationResult,
} from '../context/index.js';
import { Candidate } from '../context/scorer.js';

export interface ContextCompileJson {
  runId: string;
  compiledAt: string;
  tokenCount: number;
  budgetRemaining: number;
  mustKnowFacts: number;
  activeState: number;
  openLoops: number;
  constraints: number;
  recentDecisions: number;
  conflicts: number;
  unknowns: number;
  citations: number;
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  sections: Array<{ id: string; count: number }>;
  pagination: {
    offset: number;
    limit: number | null;
    page: number | null;
    totalPages: number | null;
    pageSize: number;
    totalSections: number;
    hasMore: boolean;
    nextOffset: number | null;
    previousOffset: number | null;
    suggestedOffset: number | null;
  };
  guidance: ContextPaginationGuidance;
}

export interface ContextPaginationGuidance {
  action: 'next' | 'previous' | 'retry' | 'none';
  offset: number | null;
}

export interface ContextConfigJson {
  weights: ScoringWeights;
  budget: BudgetAllocation;
  guidance: {
    action: 'next' | 'previous' | 'retry' | 'none';
    offset: number | null;
  };
  emptyReason: 'collection' | 'page' | null;
  pagination: {
    offset: number;
    limit: number | null;
    page: number | null;
    totalPages: number | null;
    pageSize: number;
    shownWeights: number;
    shownBudget: number;
    totalWeights: number;
    totalBudget: number;
    hasMoreWeights: boolean;
    hasMoreBudget: boolean;
    nextOffset: number | null;
    previousOffset: number | null;
    suggestedOffset: number | null;
  };
}

export interface ContextExplainCandidateJson {
  id: string;
  /** Stable 1-based candidate rank across paginated explain results. */
  rank: number;
  included: boolean;
  score: number;
  reason: string;
}

export interface ContextExplainJson {
  runId: string;
  compiledAt: string;
  totalCandidates: number;
  included: number;
  excluded: number;
  budget: {
    mustKnowFacts: number;
    constraints: number;
    openLoops: number;
    activeState: number;
    recentDecisions: number;
    conflicts: number;
    unknowns: number;
    citations: number;
  };
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  pagination: {
    offset: number;
    limit: number | null;
    page: number | null;
    totalPages: number | null;
    total: number;
    pageSize: number;
    hasMore: boolean;
    nextOffset: number | null;
    previousOffset: number | null;
    suggestedOffset: number | null;
  };
  guidance: ContextPaginationGuidance;
  candidates: ContextExplainCandidateJson[];
}

export interface ContextExplainMissingJson {
  found: false;
  runId: string;
  compiledAt: null;
  totalCandidates: 0;
  included: 0;
  excluded: 0;
  emptyReason: 'missing';
}

export interface ContextValidateJson {
  file: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  pagination: {
    offset: number;
    limit: number | null;
    page: number | null;
    totalPages: number | null;
    totalErrors: number;
    totalWarnings: number;
    hasMore: boolean;
    nextOffset: number | null;
    previousOffset: number | null;
    suggestedOffset: number | null;
  };
  guidance: ContextPaginationGuidance;
  coverage: {
    constraintsCovered: number;
    constraintsTotal: number;
    requiredFactsPresent: boolean;
  };
}

export type ContextValidatePagination = ContextValidateJson['pagination'];

export interface ContextValidateMissingJson {
  found: false;
  file: string;
  valid: false;
  errors: [];
  warnings: [];
  emptyReason: 'missing';
}

const DEFAULT_CONTEXT_EXPLAIN_LIMIT = 10;
const MAX_CONTEXT_EXPLAIN_LIMIT = 1000;
const MAX_CONTEXT_EXPLAIN_OFFSET = 1000;
const MAX_CONTEXT_COMPILE_OFFSET = 1000;

function getContextPaginationGuidance(
  hasMore: boolean,
  nextOffset: number | null,
  previousOffset: number | null,
  suggestedOffset: number | null,
): ContextPaginationGuidance {
  if (hasMore && nextOffset !== null) return { action: 'next', offset: nextOffset };
  if (suggestedOffset !== null) return { action: 'retry', offset: suggestedOffset };
  if (previousOffset !== null) return { action: 'previous', offset: previousOffset };
  return { action: 'none', offset: null };
}

/** Parse context explain --limit without turning user input errors into an empty candidate list. */
export function parseContextLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_EXPLAIN_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTEXT_EXPLAIN_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_EXPLAIN_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveContextPageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseContextLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Parse context explain --offset without turning user input errors into an unbounded skip. */
export function parseContextOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_EXPLAIN_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CONTEXT_EXPLAIN_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_EXPLAIN_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse context explain --page as a one-based page number. */
export function parseContextPage(value: string | undefined): number | undefined {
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

/** Resolve a one-based explain page into the bounded offset contract. */
export function resolveContextExplainOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseContextOffset(offsetValue);
  const page = parseContextPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_CONTEXT_EXPLAIN_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_CONTEXT_EXPLAIN_OFFSET}.`,
    );
  }
  return resolved;
}

/** Page explain candidates with --offset and --limit. Defaults to the first 10 when omitted. */
export function selectContextCandidates<T>(candidates: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  const end = start + (limit ?? DEFAULT_CONTEXT_EXPLAIN_LIMIT);
  return candidates.slice(start, end);
}

/** Parse context compile --offset without turning user input into an empty section list. */
export function parseContextCompileOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_COMPILE_OFFSET}.`,
    );
  }
  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CONTEXT_COMPILE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_COMPILE_OFFSET}.`,
    );
  }
  return offset;
}

/** Resolve a one-based compile page into the bounded offset contract. */
export function resolveContextCompileOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseContextCompileOffset(offsetValue);
  const page = parseContextPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_CONTEXT_COMPILE_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_CONTEXT_COMPILE_OFFSET}.`,
    );
  }
  return resolved;
}

/** Page RunBrief section rows with --offset and --limit. */
export function selectContextCompileEntries<T>(
  entries: T[],
  limit?: number,
  offset?: number,
): T[] {
  const start = offset ?? 0;
  return entries.slice(start, start + (limit ?? entries.length));
}

const MAX_CONTEXT_CONFIG_LIMIT = 1000;
const MAX_CONTEXT_CONFIG_OFFSET = 1000;

/** Parse context config --limit without turning user input errors into an empty config. */
export function parseContextConfigLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_CONFIG_LIMIT}.`,
    );
  }
  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTEXT_CONFIG_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_CONFIG_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve context config's readable page-size alias without silently choosing between two limits. */
export function resolveContextConfigPageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseContextConfigLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

const MAX_CONTEXT_VALIDATE_LIMIT = 1000;
const MAX_CONTEXT_VALIDATE_OFFSET = 1000;

/** Parse context validate --limit without turning user input errors into an empty issue list. */
export function parseContextValidateLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_VALIDATE_LIMIT}.`,
    );
  }
  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTEXT_VALIDATE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_VALIDATE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve context validate's readable page-size alias without silently choosing between two limits. */
export function resolveContextValidatePageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseContextValidateLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Keep the first N scoring weight or budget allocation rows when --limit is set. */
export function selectContextConfigEntries<T>(entries: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  return entries.slice(start, start + (limit ?? entries.length));
}

/** Parse context config --offset without turning user input into an unbounded skip. */
export function parseContextConfigOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_CONFIG_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CONTEXT_CONFIG_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_CONFIG_OFFSET}.`,
    );
  }
  return offset;
}

/** Resolve a one-based config page into the bounded offset contract. */
export function resolveContextConfigOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseContextConfigOffset(offsetValue);
  const page = parseContextPage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_CONTEXT_CONFIG_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_CONTEXT_CONFIG_OFFSET}.`,
    );
  }
  return resolved;
}

const MAX_CONTEXT_COMPILE_LIMIT = 1000;

/** Parse context compile --limit without turning user input errors into an empty RunBrief. */
export function parseContextCompileLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_COMPILE_LIMIT}.`,
    );
  }
  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONTEXT_COMPILE_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_CONTEXT_COMPILE_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve context compile's readable page-size alias without silently choosing between two limits. */
export function resolveContextCompilePageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseContextCompileLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Parse context validate --offset without turning user input into an unbounded skip. */
export function parseContextValidateOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_VALIDATE_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_CONTEXT_VALIDATE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_CONTEXT_VALIDATE_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse context validate --page as a one-based page number. */
export function parseContextValidatePage(value: string | undefined): number | undefined {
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

/** Resolve a one-based validation page into the bounded offset contract. */
export function resolveContextValidateOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const offset = parseContextValidateOffset(offsetValue);
  const page = parseContextValidatePage(pageValue);
  if (offset !== undefined && page !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return offset;
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }

  const resolved = (page - 1) * limit;
  if (!Number.isSafeInteger(resolved) || resolved > MAX_CONTEXT_VALIDATE_OFFSET) {
    throw new Error(
      `Invalid --page value "${pageValue}". The requested page exceeds the maximum supported offset of ${MAX_CONTEXT_VALIDATE_OFFSET}.`,
    );
  }
  return resolved;
}

/** Page validation errors or warnings with --offset and --limit. */
export function selectContextValidateIssues<T>(
  issues: T[],
  limit?: number,
  offset?: number,
): T[] {
  const start = offset ?? 0;
  return issues.slice(start, start + (limit ?? issues.length));
}

export function formatContextCompileJson(
  brief: RunBrief,
  limit?: number,
  offset?: number,
): string {
  const sectionRows = [
    { id: 'must_know_facts', count: brief.must_know_facts.length },
    { id: 'active_state', count: Object.keys(brief.active_state).length },
    { id: 'open_loops', count: brief.open_loops.length },
    { id: 'constraints', count: brief.constraints.length },
    { id: 'recent_decisions', count: brief.recent_decisions.length },
    { id: 'unknowns', count: brief.unknowns.length },
    { id: 'conflicts', count: brief.conflicts.length },
    { id: 'citations', count: brief.citations.length },
  ];
  const pageOffset = offset ?? 0;
  const sections = selectContextCompileEntries(sectionRows, limit, offset);
  const pageSize = limit ?? sectionRows.length;
  const hasMore = pageOffset + sections.length < sectionRows.length;
  const emptyReason: ContextCompileJson['emptyReason'] = sections.length > 0
    ? null
    : sectionRows.length === 0
      ? 'collection'
      : 'page';
  const previousOffset = limit !== undefined && pageOffset > 0
    ? Math.max(0, pageOffset - pageSize)
    : null;
  const suggestedOffset = pageOffset >= sectionRows.length && sectionRows.length > 0
    ? limit === undefined
      ? 0
      : Math.floor((sectionRows.length - 1) / pageSize) * pageSize
    : null;
  const record: ContextCompileJson = {
    runId: brief.run_id,
    compiledAt: brief.compiled_at,
    tokenCount: brief.token_count,
    budgetRemaining: brief.budget_remaining,
    mustKnowFacts: brief.must_know_facts.length,
    activeState: Object.keys(brief.active_state).length,
    openLoops: brief.open_loops.length,
    constraints: brief.constraints.length,
    recentDecisions: brief.recent_decisions.length,
    conflicts: brief.conflicts.length,
    unknowns: brief.unknowns.length,
    citations: brief.citations.length,
    shown: sections.length,
    emptyReason,
    sections,
    pagination: {
      offset: pageOffset,
      limit: limit ?? null,
      page: limit === undefined ? null : Math.floor(pageOffset / limit) + 1,
      totalPages: limit === undefined ? null : Math.ceil(sectionRows.length / limit),
      pageSize,
      totalSections: sectionRows.length,
      hasMore,
      nextOffset: hasMore ? pageOffset + sections.length : null,
      previousOffset,
      suggestedOffset,
    },
    guidance: getContextPaginationGuidance(
      hasMore,
      hasMore ? pageOffset + sections.length : null,
      previousOffset,
      suggestedOffset,
    ),
  };
  return JSON.stringify(record, null, 2);
}

export function formatContextCompilePaginationMessages(
  totalSections: number,
  limit?: number,
  offset?: number,
  navigation: 'offset' | 'page' = 'offset',
): string[] {
  const pageOffset = offset ?? 0;
  const pageSize = limit ?? totalSections;
  const shown = selectContextCompileEntries(Array.from({ length: totalSections }), limit, offset).length;
  const rerunHint = (targetOffset: number): string => navigation === 'page' && limit !== undefined
    ? `--page ${Math.floor(targetOffset / limit) + 1} --page-size ${limit}`
    : `--offset ${targetOffset}`;
  const messages: string[] = [];

  if (pageOffset + shown < totalSections) {
    const nextOffset = navigation === 'page' && limit !== undefined ? pageOffset + limit : pageOffset + shown;
    messages.push(`More RunBrief sections available; rerun with ${rerunHint(nextOffset)}.`);
  }
  if (limit !== undefined && pageOffset > 0) {
    messages.push(`Earlier RunBrief sections available; rerun with ${rerunHint(Math.max(0, pageOffset - pageSize))}.`);
  }
  if (shown === 0 && totalSections > 0) {
    const suggestedOffset = limit === undefined
      ? 0
      : Math.floor((totalSections - 1) / pageSize) * pageSize;
    messages.push(`No RunBrief sections found at this offset; rerun with ${rerunHint(suggestedOffset)}.`);
  }
  if (shown === 0 && totalSections === 0) {
    messages.push('No RunBrief sections are available for this compilation.');
  }
  return messages;
}

export function formatContextConfigJson(
  limit?: number,
  offset?: number,
  showWeights = true,
  showBudget = true,
): string {
  const weightEntries = showWeights
    ? selectContextConfigEntries(Object.entries(DEFAULT_SCORING_WEIGHTS), limit, offset)
    : [];
  const budgetEntries = showBudget
    ? selectContextConfigEntries(Object.entries(DEFAULT_BUDGET_ALLOCATION), limit, offset)
    : [];
  const totalWeights = showWeights ? Object.keys(DEFAULT_SCORING_WEIGHTS).length : 0;
  const totalBudget = showBudget ? Object.keys(DEFAULT_BUDGET_ALLOCATION).length : 0;
  const pageOffset = offset ?? 0;
  const pageSize = limit ?? Math.max(totalWeights, totalBudget);
  const hasMoreWeights = pageOffset + weightEntries.length < totalWeights;
  const hasMoreBudget = pageOffset + budgetEntries.length < totalBudget;
  const hasMore = hasMoreWeights || hasMoreBudget;
  const previousOffset = limit !== undefined && pageOffset > 0
    ? Math.max(0, pageOffset - limit)
    : null;
  const totalEntries = Math.max(totalWeights, totalBudget);
  const suggestedOffset = !hasMore && totalEntries > 0
    && weightEntries.length === 0 && budgetEntries.length === 0
    ? Math.floor((Math.max(totalWeights, totalBudget) - 1) / pageSize) * pageSize
    : null;
  const weights = Object.fromEntries(
    weightEntries,
  ) as ScoringWeights;
  const budget = Object.fromEntries(
    budgetEntries,
  ) as BudgetAllocation;
  const guidance = hasMore
    ? { action: 'next' as const, offset: pageOffset + pageSize }
    : suggestedOffset !== null
      ? { action: 'retry' as const, offset: suggestedOffset }
      : previousOffset !== null
        ? { action: 'previous' as const, offset: previousOffset }
        : { action: 'none' as const, offset: null };
  const shown = weightEntries.length + budgetEntries.length;
  const emptyReason = shown > 0 ? null : totalEntries === 0 ? 'collection' : 'page';
  const record: ContextConfigJson = {
    weights,
    budget,
    guidance,
    emptyReason,
    pagination: {
      offset: pageOffset,
      limit: limit ?? null,
      page: limit === undefined ? null : Math.floor(pageOffset / limit) + 1,
      totalPages: limit === undefined
        ? null
        : totalEntries === 0
          ? 0
          : Math.ceil(totalEntries / limit),
      pageSize,
      shownWeights: weightEntries.length,
      shownBudget: budgetEntries.length,
      totalWeights,
      totalBudget,
      hasMoreWeights,
      hasMoreBudget,
      nextOffset: hasMore ? pageOffset + pageSize : null,
      previousOffset,
      suggestedOffset,
    },
  };
  return JSON.stringify(record, null, 2);
}

/** Explain how to navigate a bounded context config page in human output. */
export function formatContextConfigPaginationMessages(
  limit?: number,
  offset?: number,
  showWeights = true,
  showBudget = true,
  navigation: 'offset' | 'page' = 'offset',
): string[] {
  const total = Math.max(
    showWeights ? Object.keys(DEFAULT_SCORING_WEIGHTS).length : 0,
    showBudget ? Object.keys(DEFAULT_BUDGET_ALLOCATION).length : 0,
  );
  const pageOffset = offset ?? 0;
  const pageSize = limit ?? total;
  const shown = Math.min(Math.max(total - pageOffset, 0), pageSize);
  const rerunHint = (targetOffset: number): string => navigation === 'page' && limit !== undefined
    ? `--page ${Math.floor(targetOffset / limit) + 1} --page-size ${limit}`
    : `--offset ${targetOffset}`;
  const messages: string[] = [];

  if (pageOffset + shown < total) {
    const nextOffset = navigation === 'page' && limit !== undefined ? pageOffset + limit : pageOffset + shown;
    messages.push(`More context config rows available; rerun with ${rerunHint(nextOffset)}.`);
  }
  if (limit !== undefined && pageOffset > 0) {
    messages.push(`Earlier context config rows available; rerun with ${rerunHint(Math.max(0, pageOffset - pageSize))}.`);
  }
  if (shown === 0 && total > 0) {
    const suggestedOffset = limit === undefined
      ? 0
      : Math.floor((total - 1) / pageSize) * pageSize;
    messages.push(`No context config rows found at this offset; rerun with ${rerunHint(suggestedOffset)}.`);
  }
  return messages;
}

export function formatContextValidateJson(
  file: string,
  result: ValidationResult,
  limit?: number,
  offset?: number,
): string {
  const pagination = getContextValidatePagination(result, limit, offset);
  const record: ContextValidateJson = {
    file,
    valid: result.valid,
    errors: selectContextValidateIssues(result.errors, limit, offset),
    warnings: selectContextValidateIssues(result.warnings, limit, offset),
    pagination,
    guidance: getContextPaginationGuidance(
      pagination.hasMore,
      pagination.nextOffset,
      pagination.previousOffset,
      pagination.suggestedOffset,
    ),
    coverage: {
      constraintsCovered: result.coverage.constraints_covered,
      constraintsTotal: result.coverage.constraints_total,
      requiredFactsPresent: result.coverage.required_facts_present,
    },
  };
  return JSON.stringify(record, null, 2);
}

export function getContextValidatePagination(
  result: ValidationResult,
  limit?: number,
  offset?: number,
): ContextValidatePagination {
  const pageOffset = offset ?? 0;
  const totalIssues = Math.max(result.errors.length, result.warnings.length);
  const hasMore = limit !== undefined && pageOffset + limit < totalIssues;
  const previousOffset =
    limit !== undefined && pageOffset > 0 ? Math.max(0, pageOffset - limit) : null;
  const suggestedOffset =
    pageOffset >= totalIssues && totalIssues > 0
      ? limit === undefined
        ? 0
        : Math.floor((totalIssues - 1) / limit) * limit
      : null;
  return {
    offset: pageOffset,
    limit: limit ?? null,
    page: limit === undefined ? null : Math.floor(pageOffset / limit) + 1,
    totalPages: limit === undefined
      ? null
      : totalIssues === 0
        ? 0
        : Math.ceil(totalIssues / limit),
    totalErrors: result.errors.length,
    totalWarnings: result.warnings.length,
    hasMore,
    nextOffset: hasMore ? pageOffset + limit : null,
    previousOffset,
    suggestedOffset,
  };
}

export function formatContextValidatePaginationMessages(
  pagination: ContextValidatePagination,
  navigation: 'offset' | 'page' = 'offset',
): string[] {
  const rerunHint = (offset: number): string => {
    if (navigation === 'offset' || pagination.limit === null) return `--offset ${offset}`;
    const page = Math.floor(offset / pagination.limit) + 1;
    return `--page ${page} --page-size ${pagination.limit}`;
  };
  const messages: string[] = [];
  if (pagination.hasMore && pagination.nextOffset !== null) {
    messages.push(`More validation issues available; rerun with ${rerunHint(pagination.nextOffset)}.`);
  }
  if (pagination.previousOffset !== null) {
    messages.push(
      `Earlier validation issues available; rerun with ${rerunHint(pagination.previousOffset)}.`,
    );
  }
  if (pagination.suggestedOffset !== null) {
    messages.push(
      `No validation issues found at this offset; rerun with ${rerunHint(pagination.suggestedOffset)}.`,
    );
  }
  return messages;
}

export function formatContextValidateMissingJson(file: string): string {
  return JSON.stringify(
    {
      found: false,
      file,
      valid: false,
      errors: [],
      warnings: [],
      emptyReason: 'missing',
    },
    null,
    2,
  );
}

export function formatContextExplainJson(
  explanation: ExplanationTrace,
  limit?: number,
  offset?: number,
): string {
  const pageOffset = offset ?? 0;
  const candidates = selectContextCandidates(explanation.candidates, limit, offset).map((candidate, index) => ({
    id: candidate.candidate_id,
    rank: pageOffset + index + 1,
    included: candidate.included,
    score: candidate.score,
    reason: candidate.reason,
  }));
  const hasMore = pageOffset + candidates.length < explanation.total_candidates;
  // Preserve the implicit explain page size on empty pages so clients can
  // calculate the suggested recovery offset from the request they made.
  const pageSize = limit ?? (explanation.total_candidates === 0
    ? 0
    : DEFAULT_CONTEXT_EXPLAIN_LIMIT);
  const navigationPageSize = limit ?? DEFAULT_CONTEXT_EXPLAIN_LIMIT;
  const previousOffset = pageOffset > 0
    ? Math.max(0, pageOffset - navigationPageSize)
    : null;
  const suggestedOffset =
    candidates.length === 0 && explanation.total_candidates > 0
      ? Math.floor((explanation.total_candidates - 1) / navigationPageSize) * navigationPageSize
      : null;
  const page = limit === undefined
    ? pageSize === 0
      ? null
      : Math.floor(pageOffset / pageSize) + 1
    : Math.floor(pageOffset / limit) + 1;
  const totalPages = limit === undefined
    ? pageSize === 0
      ? null
      : Math.ceil(explanation.total_candidates / pageSize)
    : explanation.total_candidates === 0
      ? 0
      : Math.ceil(explanation.total_candidates / limit);
  const record: ContextExplainJson = {
    runId: explanation.run_id,
    compiledAt: explanation.compiled_at,
    totalCandidates: explanation.total_candidates,
    included: explanation.included_count,
    excluded: explanation.excluded_count,
    budget: {
      mustKnowFacts: explanation.budget_allocation.must_know_facts,
      constraints: explanation.budget_allocation.constraints,
      openLoops: explanation.budget_allocation.open_loops,
      activeState: explanation.budget_allocation.active_state,
      recentDecisions: explanation.budget_allocation.recent_decisions,
      conflicts: explanation.budget_allocation.conflicts,
      unknowns: explanation.budget_allocation.unknowns,
      citations: explanation.budget_allocation.citations,
    },
    shown: candidates.length,
    emptyReason:
      candidates.length === 0
        ? explanation.total_candidates === 0
          ? 'collection'
          : 'page'
        : null,
    pagination: {
      offset: pageOffset,
      limit: limit ?? null,
      page,
      totalPages,
      total: explanation.total_candidates,
      pageSize,
      hasMore,
      nextOffset: hasMore ? pageOffset + candidates.length : null,
      previousOffset,
      suggestedOffset,
    },
    guidance: getContextPaginationGuidance(
      hasMore,
      hasMore ? pageOffset + candidates.length : null,
      previousOffset,
      suggestedOffset,
    ),
    candidates,
  };
  return JSON.stringify(record, null, 2);
}

export function formatContextExplainPaginationMessages(
  explanation: ExplanationTrace,
  limit?: number,
  offset?: number,
  navigation: 'offset' | 'page' = 'offset',
): string[] {
  const pageOffset = offset ?? 0;
  const pageSize = limit ?? DEFAULT_CONTEXT_EXPLAIN_LIMIT;
  const rerunHint = (targetOffset: number): string => navigation === 'page'
    ? `--page ${Math.floor(targetOffset / pageSize) + 1} --page-size ${pageSize}`
    : `--offset ${targetOffset}`;
  const shown = selectContextCandidates(explanation.candidates, limit, offset).length;
  const hasMore = pageOffset + shown < explanation.total_candidates;
  const messages: string[] = [];

  if (hasMore) {
    const nextOffset = navigation === 'page' ? pageOffset + pageSize : pageOffset + shown;
    messages.push(`More explanation candidates available; rerun with ${rerunHint(nextOffset)}.`);
  }
  if (pageOffset > 0) {
    messages.push(`Earlier explanation candidates available; rerun with ${rerunHint(Math.max(0, pageOffset - pageSize))}.`);
  }
  if (shown === 0 && explanation.total_candidates > 0) {
    const suggestedOffset = Math.floor((explanation.total_candidates - 1) / pageSize) * pageSize;
    messages.push(
      `No explanation candidates found at this offset; rerun with ${rerunHint(suggestedOffset)}.`,
    );
  }
  return messages;
}

export function formatContextExplainMissingJson(runId: string): string {
  return JSON.stringify(
    {
      found: false,
      runId,
      compiledAt: null,
      totalCandidates: 0,
      included: 0,
      excluded: 0,
      emptyReason: 'missing',
    },
    null,
    2,
  );
}

const MAX_CONTEXT_BUDGET = 1_000_000;
const DEFAULT_CONTEXT_BUDGET = 4000;

/** Parse a compile token budget without turning user input errors into NaN. */
export function parseContextBudget(value: string | undefined): number {
  if (value === undefined) return DEFAULT_CONTEXT_BUDGET;

  const budget = Number(value);
  if (!Number.isInteger(budget) || budget < 1 || budget > MAX_CONTEXT_BUDGET) {
    throw new Error(
      `Invalid --budget value "${value}". Expected a positive integer up to ${MAX_CONTEXT_BUDGET}.`,
    );
  }
  return budget;
}

/** Parse context --agent without treating blank or comma-separated ids as an agent. */
export function parseContextAgent(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const agent = value.trim();
  if (agent.length === 0 || agent.includes(',') || /\s/.test(agent)) {
    throw new Error(
      `Invalid --agent value "${value}". Expected a single non-empty agent id.`,
    );
  }

  return agent;
}

/** Parse context --task without compiling a blank intent. */
export function parseContextTask(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid --task value. Expected a non-empty task intent.',
    );
  }

  const task = value.trim();
  if (task.length === 0) {
    throw new Error(
      `Invalid --task value "${value}". Expected a non-empty task intent.`,
    );
  }

  return task;
}

/** Parse context validate --file without treating blank or comma-separated values as a path. */
export function parseContextFile(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const file = value.trim();
  if (file.length === 0 || file.includes(',') || /\s/.test(file)) {
    throw new Error(
      `Invalid --file value "${value}". Expected a single non-empty path.`,
    );
  }

  return file;
}

/** Parse context explain run-id without looking up blank or comma-separated ids. */
export function parseContextRunId(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid run id. Expected a single non-empty run id.',
    );
  }

  const runId = value.trim();
  if (runId.length === 0 || runId.includes(',') || /\s/.test(runId)) {
    throw new Error(
      `Invalid run id "${value}". Expected a single non-empty run id.`,
    );
  }

  return runId;
}

export function registerContextCommands(program: Command): void {
  const context = program
    .command('context')
    .description('Preflight context compilation for agent runs');

  // Compile command
  context
    .command('compile')
    .description('Compile context for an agent run')
    .requiredOption('-a, --agent <id>', 'Agent ID (single non-empty id)')
    .requiredOption('-t, --task <intent>', 'Task intent/description (non-empty)')
    .option('-b, --budget <tokens>', 'Token budget', '4000')
    .option('--limit <n>', 'Maximum number of RunBrief section rows to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based RunBrief section page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip the first N RunBrief section rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      const compiler = new ContextCompiler();
      const agentId = parseContextAgent(options.agent);
      const task = parseContextTask(options.task);
      const limit = resolveContextCompilePageSize(options.limit, options.pageSize);
      const offset = resolveContextCompileOffset(options.offset, options.page, limit);

      const request: CompileRequest = {
        agent_id: agentId ?? options.agent,
        task: { intent: task },
        token_budget: parseContextBudget(options.budget),
      };
      
      // TODO: Load actual candidates from memory store
      // For now, use empty candidates
      const candidates: Candidate[] = [];

      if (!options.json) {
        console.log(`Compiling context for agent "${agentId}"...`);
        console.log(`Task: ${task}`);
        console.log(`Budget: ${options.budget} tokens`);
        console.log('');
      }

      const result = await compiler.compile(request, candidates);

      if (options.json) {
        console.log(formatContextCompileJson(result.brief, limit, offset));
        return;
      }

      console.log('📋 RunBrief Compiled');
      console.log(`   Run ID: ${result.brief.run_id}`);
      console.log(`   Compiled: ${result.brief.compiled_at}`);
      console.log(`   Token Count: ${result.brief.token_count}`);
      console.log(`   Budget Remaining: ${result.brief.budget_remaining}`);
      console.log('');
      console.log('📊 Sections:');
      const sectionRows = [
        `   Must-Know Facts: ${result.brief.must_know_facts.length}`,
        `   Active State: ${Object.keys(result.brief.active_state).length} entities`,
        `   Open Loops: ${result.brief.open_loops.length}`,
        `   Constraints: ${result.brief.constraints.length}`,
        `   Recent Decisions: ${result.brief.recent_decisions.length}`,
        `   Unknowns: ${result.brief.unknowns.length}`,
        `   Conflicts: ${result.brief.conflicts.length}`,
        `   Citations: ${result.brief.citations.length}`,
      ];
      for (const row of selectContextCompileEntries(sectionRows, limit, offset)) {
        console.log(row);
      }
      for (const message of formatContextCompilePaginationMessages(
        sectionRows.length,
        limit,
        offset,
        options.page === undefined ? 'offset' : 'page',
      )) {
        console.log(message);
      }
    });

  // Explain command
  context
    .command('explain <run-id>')
    .description('Get explanation trace for a compiled context (single non-empty run id)')
    .addHelpText(
      'after',
      '\nExamples:\n' +
        '  $ savestate context explain run_abc123 --page 2 --page-size 5\n',
    )
    .option('--limit <n>', 'Maximum number of explain candidates to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based candidate page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip the first N explain candidates (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action((rawRunId: string, options) => {
      const runId = parseContextRunId(rawRunId);
      const limit = resolveContextPageSize(options.limit, options.pageSize);
      const offset = resolveContextExplainOffset(options.offset, options.page, limit);
      const compiler = new ContextCompiler();
      const explanation = compiler.getExplanation(runId);
      
      if (!explanation) {
        if (options.json) {
          console.log(formatContextExplainMissingJson(runId));
          return;
        }
        console.error(`❌ No explanation found for run ID: ${runId}`);
        process.exit(1);
      }
      
      if (options.json) {
        console.log(formatContextExplainJson(explanation, limit, offset));
        return;
      }

      console.log('📝 Explanation Trace');
      console.log(`   Run ID: ${explanation.run_id}`);
      console.log(`   Compiled: ${explanation.compiled_at}`);
      console.log(`   Total Candidates: ${explanation.total_candidates}`);
      console.log(`   Included: ${explanation.included_count}`);
      console.log(`   Excluded: ${explanation.excluded_count}`);
      console.log('');
      console.log('📊 Budget Allocation:');
      for (const [section, tokens] of Object.entries(explanation.budget_allocation)) {
        console.log(`   ${section}: ${tokens} tokens`);
      }
      console.log('');
      console.log('🔍 Top Candidates:');
      for (const c of selectContextCandidates(explanation.candidates, limit, offset)) {
        const status = c.included ? '✅' : '❌';
        console.log(`   ${status} ${c.candidate_id} (score: ${c.score.toFixed(3)})`);
        console.log(`      ${c.reason}`);
      }
      for (const message of formatContextExplainPaginationMessages(
        explanation,
        limit,
        offset,
        options.page === undefined ? 'offset' : 'page',
      )) {
        console.log(message);
      }
    });

  // Validate command
  context
    .command('validate')
    .description('Validate a RunBrief')
    .option('-f, --file <path>', 'Path to RunBrief JSON file (single non-empty path)')
    .option('--limit <n>', 'Maximum number of validation errors and warnings to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based validation page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip the first N validation errors and warnings (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action((options) => {
      const filePath = parseContextFile(options.file);
      const limit = resolveContextValidatePageSize(options.limit, options.pageSize);
      const offset = resolveContextValidateOffset(options.offset, options.page, limit);
      if (!filePath) {
        console.error('Validation requires a RunBrief file (--file)');
        console.error('Usage: savestate context validate --file brief.json');
        process.exit(1);
      }

      if (!existsSync(filePath)) {
        if (options.json) {
          console.log(formatContextValidateMissingJson(filePath));
          return;
        }
        console.error(`File not found: ${filePath}`);
        process.exit(1);
      }

      let brief: RunBrief;
      try {
        brief = JSON.parse(readFileSync(filePath, 'utf-8')) as RunBrief;
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exit(1);
      }

      const compiler = new ContextCompiler();
      const result = compiler.validate(brief);

      if (options.json) {
        console.log(formatContextValidateJson(filePath, result, limit, offset));
        if (!result.valid) process.exit(1);
        return;
      }

      console.log(result.valid ? 'Valid RunBrief' : 'Invalid RunBrief');
      console.log(`File: ${filePath}`);
      const errors = selectContextValidateIssues(result.errors, limit, offset);
      const warnings = selectContextValidateIssues(result.warnings, limit, offset);
      if (errors.length > 0) {
        console.log('Errors:');
        for (const error of errors) {
          console.log(`  ${error}`);
        }
      }
      if (warnings.length > 0) {
        console.log('Warnings:');
        for (const warning of warnings) {
          console.log(`  ${warning}`);
        }
      }
      const pagination = getContextValidatePagination(result, limit, offset);
      for (const message of formatContextValidatePaginationMessages(
        pagination,
        options.page === undefined ? 'offset' : 'page',
      )) {
        console.log(message);
      }
      console.log(
        `Coverage: constraints ${result.coverage.constraints_covered}/${result.coverage.constraints_total}, required facts ${result.coverage.required_facts_present ? 'present' : 'missing'}`,
      );
      if (!result.valid) process.exit(1);
    });

  // Config command
  context
    .command('config')
    .description('View/edit compiler configuration')
    .option('--weights', 'Show scoring weights')
    .option('--budget', 'Show budget allocation')
    .option('--limit <n>', 'Maximum number of scoring weight or budget allocation rows to show')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based config page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip the first N scoring weight or budget allocation rows (non-negative integer up to 1000)')
    .option('--json', 'Output as JSON')
    .action((options) => {
      const limit = resolveContextConfigPageSize(options.limit, options.pageSize);
      const offset = resolveContextConfigOffset(options.offset, options.page, limit);
      if (options.json) {
        const showWeights = options.weights || (!options.weights && !options.budget);
        const showBudget = options.budget || (!options.weights && !options.budget);
        console.log(formatContextConfigJson(limit, offset, showWeights, showBudget));
        return;
      }
      
      if (options.weights || (!options.weights && !options.budget)) {
        console.log('⚖️ Scoring Weights:');
        for (const [key, value] of selectContextConfigEntries(Object.entries(DEFAULT_SCORING_WEIGHTS), limit, offset)) {
          console.log(`   ${key}: ${value}`);
        }
        console.log('');
      }
      
      if (options.budget || (!options.weights && !options.budget)) {
        console.log('💰 Budget Allocation:');
        for (const [key, value] of selectContextConfigEntries(Object.entries(DEFAULT_BUDGET_ALLOCATION), limit, offset)) {
          const percent = ((value as number) * 100).toFixed(0);
          console.log(`   ${key}: ${percent}%`);
        }
      }

      const showWeights = options.weights || (!options.weights && !options.budget);
      const showBudget = options.budget || (!options.weights && !options.budget);
      for (const message of formatContextConfigPaginationMessages(
        limit,
        offset,
        showWeights,
        showBudget,
        options.page === undefined ? 'offset' : 'page',
      )) {
        console.log(message);
      }
    });
}
