/**
 * savestate eval — Memory quality evaluation commands
 */

import chalk from 'chalk';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isInitialized, localConfigDir } from '../config.js';
import { QualityBenchmark, type BenchmarkResult, type QualityMetrics } from '../eval/index.js';

interface EvalOptions {
  json?: boolean;
  threshold?: string;
  suite?: string;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  verbose?: boolean;
}

const RESULTS_FILE = 'eval-results.json';

export interface EvalJson {
  suites: Array<{
    name: string;
    timestamp: string;
    durationMs: number;
    passed: number;
    total: number;
    passRate: number;
    precision: number;
    recall: number;
    f1Score: number;
    staleHitRate: number;
    constraintRetention: number;
    confidence: number;
  }>;
  suiteCount: number;
  passed: number;
  total: number;
  passRate: number;
  pagination?: EvalPagination;
}

export interface EvalPagination {
  offset: number;
  limit: number | null;
  page: number | null;
  pageSize: number | null;
  totalPages: number | null;
  total: number;
  shown: number;
  emptyReason: 'collection' | 'page' | null;
  suggestedOffset: number | null;
  hasMore: boolean;
  nextOffset: number | null;
  nextPage: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  previousPage: number | null;
}

export function formatEvalJson(results: BenchmarkResult[], pagination?: EvalPagination): string {
  const passed = results.reduce((sum, r) => sum + r.passed, 0);
  const total = results.reduce((sum, r) => sum + r.total, 0);
  const payload: EvalJson = {
    suites: results.map((r) => ({
      name: r.suiteName,
      timestamp: r.timestamp,
      durationMs: r.durationMs,
      passed: r.passed,
      total: r.total,
      passRate: r.passRate,
      precision: r.aggregateMetrics.precision,
      recall: r.aggregateMetrics.recall,
      f1Score: r.aggregateMetrics.f1Score,
      staleHitRate: r.aggregateMetrics.staleHitRate,
      constraintRetention: r.aggregateMetrics.constraintRetention,
      confidence: r.aggregateMetrics.confidence,
    })),
    suiteCount: results.length,
    passed,
    total,
    passRate: total > 0 ? passed / total : 0,
    ...(pagination ? { pagination } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export interface EvalReportMissingJson {
  found: false;
  suiteCount: 0;
  passed: 0;
  total: 0;
  passRate: 0;
  pagination?: EvalPagination;
}

export function formatEvalReportMissingJson(pagination?: EvalPagination): string {
  return JSON.stringify(
    {
      found: false,
      suiteCount: 0,
      passed: 0,
      total: 0,
      passRate: 0,
      ...(pagination ? { pagination } : {}),
    },
    null,
    2,
  );
}

export interface EvalQualityMissingJson {
  found: false;
  suite: string;
  suiteCount: 0;
  passed: 0;
  total: 0;
  passRate: 0;
  pagination?: EvalPagination;
}

export function formatEvalQualityMissingJson(suite: string, pagination?: EvalPagination): string {
  return JSON.stringify(
    {
      found: false,
      suite,
      suiteCount: 0,
      passed: 0,
      total: 0,
      passRate: 0,
      ...(pagination ? { pagination } : {}),
    },
    null,
    2,
  );
}

export async function evalCommand(rawSubcommand: string, options: EvalOptions): Promise<void> {
  const subcommand = parseEvalSubcommand(rawSubcommand);
  const suite = parseEvalSuite(options.suite);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json && subcommand === 'quality') {
      console.log(
        formatEvalQualityMissingJson(
          suite ?? '',
          createOptionalEvalQualityPagination(options, 0, 0),
        ),
      );
      return;
    }
    if (options.json && subcommand === 'report') {
      console.log(formatEvalReportMissingJson(createOptionalEvalPagination(options, 0, 0)));
      return;
    }
    console.log(chalk.red('SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  switch (subcommand) {
    case 'quality':
      await runQualityBenchmarks(options);
      return;
    case 'report':
      await showReport(options);
      return;
  }
}

async function runQualityBenchmarks(options: EvalOptions): Promise<void> {
  const threshold = parseEvalThreshold(options.threshold);
  const benchmark = new QualityBenchmark({ confidenceThreshold: threshold });

  if (!options.json) {
    console.log(chalk.bold('Memory Quality Evaluation'));
    console.log(chalk.dim(`  Confidence threshold: ${(threshold * 100).toFixed(0)}%`));
    console.log();
  }

  // Load benchmark suites
  const suites = await benchmark.loadDefaultSuites();

  if (suites.length === 0) {
    if (options.json) {
      console.log(
        formatEvalJson(
          [],
          createOptionalEvalQualityPagination(options, 0, 0),
        ),
      );
      return;
    }
    console.log(chalk.yellow('  No benchmark suites found.'));
    console.log(chalk.dim('  Add benchmark JSON files to .savestate/benchmarks/'));
    console.log();
    return;
  }

  // Filter by suite name if specified
  const suite = parseEvalSuite(options.suite);
  const suitesToRun = applyEvalQualityFilters(
    suite ? suites.filter((s) => s.name === suite) : suites,
    options,
  );
  const paginationTotal = suite ? suites.filter((s) => s.name === suite).length : suites.length;
  const pagination = createOptionalEvalQualityPagination(options, paginationTotal, suitesToRun.length);

  if (suitesToRun.length === 0) {
    if (options.json) {
      console.log(
        formatEvalQualityMissingJson(
          suite ?? '',
          createOptionalEvalQualityPagination(options, paginationTotal, 0),
        ),
      );
      return;
    }
    if (pagination?.emptyReason === 'page') {
      console.log(chalk.yellow(`  ${formatEvalQualityPageSummary(
        pagination,
        options.pageSize === undefined ? '--limit' : '--page-size',
        options.page !== undefined,
      )}`));
      console.log();
      return;
    }
    console.log(chalk.red(`  Suite not found: ${suite}`));
    console.log(chalk.dim(`  Available: ${suites.map((s) => s.name).join(', ')}`));
    console.log();
    return;
  }

  if (!options.json) {
    console.log(chalk.dim(`  Running ${suitesToRun.length} suite(s)...`));
    console.log();
  }

  // Mock retrieval function for demo/testing
  // In production, this would connect to the actual memory retrieval system
  const mockRetrievalFn = createMockRetrievalFn();

  const results: BenchmarkResult[] = [];
  for (const suite of suitesToRun) {
    const result = await benchmark.runSuite(suite, mockRetrievalFn);
    results.push(result);
    if (!options.json) {
      printSuiteResult(result, options.verbose);
    }
  }

  // Save results
  const resultsPath = join(localConfigDir(), RESULTS_FILE);
  await benchmark.saveResults(resultsPath);

  if (options.json) {
    console.log(
      formatEvalJson(
        results,
        pagination,
      ),
    );
    return;
  }

  // Print summary
  printSummary(results, threshold);

  if (pagination) {
    console.log(chalk.dim(`  ${formatEvalQualityPageSummary(
      pagination,
      options.pageSize === undefined ? '--limit' : '--page-size',
      options.page !== undefined,
    )}`));
    console.log();
  }
}

async function showReport(options: EvalOptions): Promise<void> {
  const resultsPath = join(localConfigDir(), RESULTS_FILE);

  if (!existsSync(resultsPath)) {
    if (options.json) {
      console.log(formatEvalReportMissingJson(createOptionalEvalPagination(options, 0, 0)));
      return;
    }
    console.log(chalk.yellow('  No evaluation results found.'));
    console.log(chalk.dim('  Run `savestate eval quality` first.'));
    console.log();
    return;
  }

  const benchmark = new QualityBenchmark();
  const allResults = await benchmark.loadResults(resultsPath);
  const results = applyEvalReportFilters(allResults, options);
  const pagination = createOptionalEvalPagination(options, allResults.length, results.length);

  if (options.json) {
    console.log(formatEvalJson(results, pagination));
    return;
  }

  console.log(chalk.bold('Last Evaluation Report'));
  console.log();

  for (const result of results) {
    printSuiteResult(result, options.verbose);
  }

  // Overall summary
  const totalPassed = results.reduce((sum, r) => sum + r.passed, 0);
  const totalTests = results.reduce((sum, r) => sum + r.total, 0);
  const overallPassRate = totalTests > 0 ? totalPassed / totalTests : 0;

  console.log(chalk.bold('Overall Summary'));
  console.log(`  Total tests:  ${totalTests}`);
  console.log(`  Passed:       ${totalPassed}`);
  console.log(`  Pass rate:    ${formatPercent(overallPassRate)}`);
  console.log();

  if (pagination) {
    console.log(chalk.dim(`  ${formatEvalReportPageSummary(
      pagination,
      options.pageSize === undefined ? '--limit' : '--page-size',
      options.page !== undefined,
    )}`));
    console.log();
  }
}

export function createEvalPagination(
  total: number,
  shown: number,
  options: Pick<EvalOptions, 'offset' | 'limit' | 'pageSize' | 'page'>,
): EvalPagination {
  const limit = resolveEvalReportPageSize(options.limit, options.pageSize) ?? null;
  const offset = resolveEvalOffset(options.offset, options.page, limit, parseEvalReportOffset) ?? 0;
  const emptyReason = total === 0 ? 'collection' : shown === 0 ? 'page' : null;
  const hasMore = limit !== null && offset + shown < total;
  const hasPrevious = limit !== null && offset > 0;
  const previousOffset = hasPrevious ? Math.max(0, offset - limit) : null;
  const nextOffset = hasMore ? offset + shown : null;
  const suggestedOffset = emptyReason === 'page' && limit !== null
    ? Math.floor((total - 1) / limit) * limit
    : null;
  const page = limit === null ? null : Math.floor(offset / limit) + 1;

  return {
    offset,
    limit,
    page,
    pageSize: limit,
    totalPages: limit === null ? null : Math.ceil(total / limit),
    total,
    shown,
    emptyReason,
    suggestedOffset,
    hasMore,
    nextOffset,
    nextPage: nextOffset === null || limit === null ? null : Math.floor(nextOffset / limit) + 1,
    hasPrevious,
    previousOffset,
    previousPage: previousOffset === null || limit === null ? null : Math.floor(previousOffset / limit) + 1,
  };
}

function createOptionalEvalPagination(
  options: Pick<EvalOptions, 'offset' | 'limit' | 'pageSize' | 'page'>,
  total: number,
  shown: number,
): EvalPagination | undefined {
  return options.offset !== undefined || options.limit !== undefined || options.pageSize !== undefined || options.page !== undefined
    ? createEvalPagination(total, shown, options)
    : undefined;
}

export function createEvalQualityPagination(
  total: number,
  shown: number,
  options: Pick<EvalOptions, 'offset' | 'limit' | 'pageSize' | 'page'>,
): EvalPagination {
  const limit = resolveEvalQualityPageSize(options.limit, options.pageSize) ?? null;
  const offset = resolveEvalOffset(options.offset, options.page, limit, parseEvalQualityOffset) ?? 0;
  const hasMore = limit !== null && offset + shown < total;
  const hasPrevious = limit !== null && offset > 0;
  const page = limit === null ? null : Math.floor(offset / limit) + 1;
  const nextOffset = hasMore ? offset + shown : null;
  const previousOffset = hasPrevious ? Math.max(0, offset - limit!) : null;

  return {
    offset,
    limit,
    page,
    pageSize: limit,
    totalPages: limit === null ? null : Math.ceil(total / limit),
    total,
    shown,
    emptyReason: total === 0 ? 'collection' : shown === 0 ? 'page' : null,
    suggestedOffset: shown === 0 && limit !== null && total > 0
      ? Math.floor((total - 1) / limit) * limit
      : null,
    hasMore,
    nextOffset,
    nextPage: nextOffset === null || limit === null ? null : Math.floor(nextOffset / limit) + 1,
    hasPrevious,
    previousOffset,
    previousPage: previousOffset === null || limit === null ? null : Math.floor(previousOffset / limit) + 1,
  };
}

function createOptionalEvalQualityPagination(
  options: Pick<EvalOptions, 'offset' | 'limit' | 'pageSize' | 'page'>,
  total: number,
  shown: number,
): EvalPagination | undefined {
  if (options.offset === undefined && options.limit === undefined && options.pageSize === undefined && options.page === undefined) return undefined;
  return createEvalQualityPagination(total, shown, options);
}

export function formatEvalReportPageSummary(
  pagination: EvalPagination,
  pageSizeOption: '--limit' | '--page-size' = '--limit',
  usePageNavigation = false,
): string {
  const pageArgs = pagination.limit === null
    ? ''
    : ` ${pageSizeOption} ${pagination.limit}`;
  const page = pagination.limit === null ? null : Math.floor(pagination.offset / pagination.limit) + 1;
  if (pagination.emptyReason === 'page' && pagination.suggestedOffset !== null) {
    const suggestedPage = pagination.limit === null
      ? null
      : Math.floor(pagination.suggestedOffset / pagination.limit) + 1;
    return usePageNavigation && suggestedPage !== null
      ? `No evaluation suites found at page ${page}; rerun with --page ${suggestedPage}${pageArgs}.`
      : `No evaluation suites found at offset ${pagination.offset}; rerun with --offset ${pagination.suggestedOffset}${pageArgs}.`;
  }

  const navigation: string[] = [];
  if (pagination.hasMore && pagination.nextOffset !== null) {
    navigation.push(usePageNavigation && page !== null
      ? `next: --page ${page + 1}${pageArgs}`
      : `next: --offset ${pagination.nextOffset}${pageArgs}`);
  }
  if (pagination.hasPrevious && pagination.previousOffset !== null) {
    navigation.push(usePageNavigation && page !== null
      ? `previous: --page ${Math.max(1, page - 1)}${pageArgs}`
      : `previous: --offset ${pagination.previousOffset}${pageArgs}`);
  }

  const summary = `Showing ${pagination.shown} of ${pagination.total} evaluation suites (${usePageNavigation && page !== null ? `page ${page}` : `offset ${pagination.offset}`}${pagination.limit === null ? '' : `, limit ${pagination.limit}`})`;
  return navigation.length > 0 ? `${summary}; ${navigation.join('; ')}.` : `${summary}.`;
}

export function formatEvalQualityPageSummary(
  pagination: EvalPagination,
  pageSizeOption: '--limit' | '--page-size' = '--limit',
  usePageNavigation = false,
): string {
  const pageArgs = pagination.limit === null
    ? ''
    : ` ${pageSizeOption} ${pagination.limit}`;
  const page = pagination.limit === null ? null : Math.floor(pagination.offset / pagination.limit) + 1;
  if (pagination.emptyReason === 'page' && pagination.suggestedOffset !== null) {
    const suggestedPage = pagination.limit === null
      ? null
      : Math.floor(pagination.suggestedOffset / pagination.limit) + 1;
    return usePageNavigation && suggestedPage !== null
      ? `No benchmark suites found at page ${page}; rerun with --page ${suggestedPage}${pageArgs}.`
      : `No benchmark suites found at offset ${pagination.offset}; rerun with --offset ${pagination.suggestedOffset}${pageArgs}.`;
  }

  const navigation: string[] = [];
  if (pagination.hasMore && pagination.nextOffset !== null) {
    navigation.push(usePageNavigation && page !== null
      ? `next: --page ${page + 1}${pageArgs}`
      : `next: --offset ${pagination.nextOffset}${pageArgs}`);
  }
  if (pagination.hasPrevious && pagination.previousOffset !== null) {
    navigation.push(usePageNavigation && page !== null
      ? `previous: --page ${Math.max(1, page - 1)}${pageArgs}`
      : `previous: --offset ${pagination.previousOffset}${pageArgs}`);
  }

  const summary = `Showing ${pagination.shown} of ${pagination.total} benchmark suites (${usePageNavigation && page !== null ? `page ${page}` : `offset ${pagination.offset}`}${pagination.limit === null ? '' : `, limit ${pagination.limit}`})`;
  return navigation.length > 0 ? `${summary}; ${navigation.join('; ')}.` : `${summary}.`;
}

function printSuiteResult(result: BenchmarkResult, verbose?: boolean): void {
  const passIcon = result.passRate >= 0.8 ? chalk.green('PASS') : chalk.red('FAIL');

  console.log(`${chalk.cyan(result.suiteName)} ${passIcon}`);
  console.log(chalk.dim(`  ${result.timestamp} (${result.durationMs}ms)`));
  console.log();

  // Aggregate metrics
  printMetrics(result.aggregateMetrics, '  ');

  console.log(`  Tests: ${result.passed}/${result.total} passed (${formatPercent(result.passRate)})`);
  console.log();

  if (verbose) {
    for (const test of result.testResults) {
      const icon = test.passed ? chalk.green('  [PASS]') : chalk.red('  [FAIL]');
      console.log(`${icon} ${test.testId}`);
      console.log(chalk.dim(`         precision=${formatPercent(test.metrics.precision)} recall=${formatPercent(test.metrics.recall)} confidence=${formatPercent(test.metrics.confidence)}`));

      if (!test.passed) {
        if (test.falseNegatives.length > 0) {
          console.log(chalk.yellow(`         missing: ${test.falseNegatives.join(', ')}`));
        }
        if (test.falsePositives.length > 0) {
          console.log(chalk.yellow(`         extra: ${test.falsePositives.join(', ')}`));
        }
        if (test.staleHits.length > 0) {
          console.log(chalk.yellow(`         stale hits: ${test.staleHits.join(', ')}`));
        }
        if (test.constraintsDropped.length > 0) {
          console.log(chalk.red(`         constraints dropped: ${test.constraintsDropped.join(', ')}`));
        }
      }
    }
    console.log();
  }
}

function printMetrics(metrics: QualityMetrics, indent = ''): void {
  console.log(`${indent}Precision:           ${formatPercent(metrics.precision)}`);
  console.log(`${indent}Recall:              ${formatPercent(metrics.recall)}`);
  console.log(`${indent}F1 Score:            ${formatPercent(metrics.f1Score)}`);
  console.log(`${indent}Stale Hit Rate:      ${formatPercent(metrics.staleHitRate)} ${metrics.staleHitRate <= 0.1 ? chalk.green('(good)') : chalk.yellow('(high)')}`);
  console.log(`${indent}Constraint Retention: ${formatPercent(metrics.constraintRetention)}`);
  console.log(`${indent}Confidence:          ${formatPercent(metrics.confidence)}`);
}

function printSummary(results: BenchmarkResult[], threshold: number): void {
  const totalPassed = results.reduce((sum, r) => sum + r.passed, 0);
  const totalTests = results.reduce((sum, r) => sum + r.total, 0);
  const overallPassRate = totalTests > 0 ? totalPassed / totalTests : 0;

  console.log(chalk.bold('Summary'));
  console.log(`  Suites run:   ${results.length}`);
  console.log(`  Total tests:  ${totalTests}`);
  console.log(`  Passed:       ${totalPassed}`);
  console.log(`  Pass rate:    ${formatPercent(overallPassRate)}`);
  console.log(`  Threshold:    ${formatPercent(threshold)}`);
  console.log();

  if (overallPassRate >= 0.8) {
    console.log(chalk.green('  Memory quality benchmarks passed.'));
  } else {
    console.log(chalk.red('  Memory quality benchmarks failed.'));
    console.log(chalk.dim('  Review failing tests and adjust retrieval logic.'));
  }
  console.log();
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

const DEFAULT_EVAL_THRESHOLD = 0.7;

/** Parse eval --threshold without silently turning bad input into 0 or NaN. */
export function parseEvalThreshold(value: string | undefined): number {
  if (value === undefined) return DEFAULT_EVAL_THRESHOLD;

  const threshold = Number(value);
  if (value.trim() === '' || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new Error(
      `Invalid --threshold value "${value}". Expected a number between 0 and 1.`,
    );
  }
  return threshold;
}

/** Parse eval --suite without treating blank names as a missing benchmark. */
export function parseEvalSuite(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const suite = value.trim();
  if (suite.length === 0 || suite.includes(',') || /\s/.test(suite)) {
    throw new Error(
      `Invalid --suite value "${value}". Expected a single non-empty benchmark suite name.`,
    );
  }

  return suite;
}

const MAX_EVAL_LIMIT = 1000;

/** Parse eval --limit without turning user input errors into an empty suite list. */
export function parseEvalLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EVAL_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_EVAL_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N suites when --limit is set. */
export function selectEvalSuites<T>(suites: T[], limit?: number): T[] {
  if (limit === undefined) return suites;
  return suites.slice(0, limit);
}

const MAX_EVAL_REPORT_LIMIT = 1000;

/** Parse eval report --limit without turning user input errors into an empty suite list. */
export function parseEvalReportLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value.trim());
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EVAL_REPORT_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_EVAL_REPORT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve eval report's readable page-size alias without accepting two limits. */
export function resolveEvalReportPageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseEvalReportLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Keep the first N report suites when --limit is set. */
export function selectEvalReportSuites<T>(suites: T[], limit?: number): T[] {
  if (limit === undefined) return suites;
  return suites.slice(0, limit);
}

const MAX_EVAL_REPORT_OFFSET = 1000;

/** Parse eval report --offset without turning user input errors into an empty suite list. */
export function parseEvalReportOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value.trim());
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_EVAL_REPORT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_EVAL_REPORT_OFFSET}.`,
    );
  }
  return offset;
}

const MAX_EVAL_PAGE = 1000;

/** Parse eval --page as a bounded one-based page number. */
export function parseEvalPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const page = Number(normalized);
  if (!/^\d+$/.test(normalized) || !Number.isInteger(page) || page < 1 || page > MAX_EVAL_PAGE) {
    throw new Error(
      `Invalid --page value "${value}". Expected a positive integer up to ${MAX_EVAL_PAGE}.`,
    );
  }
  return page;
}

/** Resolve one-based eval pages to the existing bounded offset contract. */
function resolveEvalOffset(
  offsetValue: string | undefined,
  pageValue: string | undefined,
  limit: number | null,
  parseOffset: (value: string | undefined) => number | undefined,
): number | undefined {
  if (offsetValue !== undefined && pageValue !== undefined) {
    throw new Error('Cannot use --page and --offset together; choose one navigation option.');
  }
  if (pageValue === undefined) return parseOffset(offsetValue);
  const page = parseEvalPage(pageValue)!;
  if (limit === null) {
    throw new Error('Cannot use --page without --limit or --page-size.');
  }
  const resolvedOffset = (page - 1) * limit;
  if (resolvedOffset > MAX_EVAL_REPORT_OFFSET) {
    throw new Error(`Invalid --page value "${pageValue}". The page resolves beyond offset ${MAX_EVAL_REPORT_OFFSET}.`);
  }
  return resolvedOffset;
}

/** Skip the first N report suites when --offset is set. */
export function selectEvalReportOffsetEntries<T>(suites: T[], offset?: number): T[] {
  if (offset === undefined) return suites;
  return suites.slice(offset);
}

/** Apply eval report --offset then --limit. */
export function applyEvalReportFilters<T>(
  suites: T[],
  options: { offset?: string; limit?: string; pageSize?: string; page?: string },
): T[] {
  const limit = resolveEvalReportPageSize(options.limit, options.pageSize) ?? null;
  return selectEvalReportSuites(
    selectEvalReportOffsetEntries(suites, resolveEvalOffset(options.offset, options.page, limit, parseEvalReportOffset)),
    limit ?? undefined,
  );
}

const MAX_EVAL_QUALITY_LIMIT = 1000;

/** Parse eval quality --limit without turning user input errors into an empty suite list. */
export function parseEvalQualityLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const limit = Number(normalized);
  if (
    !/^\d+$/.test(normalized) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_EVAL_QUALITY_LIMIT
  ) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_EVAL_QUALITY_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve eval quality's readable page-size alias without accepting two limits. */
export function resolveEvalQualityPageSize(
  limit: string | undefined,
  pageSize: string | undefined,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  try {
    return parseEvalQualityLimit(pageSize ?? limit);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

/** Keep the first N quality suites when --limit is set. */
export function selectEvalQualitySuites<T>(suites: T[], limit?: number): T[] {
  if (limit === undefined) return suites;
  return suites.slice(0, limit);
}

const MAX_EVAL_QUALITY_OFFSET = 1000;

/** Parse eval quality --offset without turning user input errors into an empty suite list. */
export function parseEvalQualityOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  const offset = Number(normalized);
  if (
    !/^\d+$/.test(normalized) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > MAX_EVAL_QUALITY_OFFSET
  ) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_EVAL_QUALITY_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N quality suites when --offset is set. */
export function selectEvalQualityOffsetEntries<T>(suites: T[], offset?: number): T[] {
  if (offset === undefined) return suites;
  return suites.slice(offset);
}

/** Apply eval quality --offset then --limit. */
export function applyEvalQualityFilters<T>(
  suites: T[],
  options: { offset?: string; limit?: string; pageSize?: string; page?: string },
): T[] {
  const limit = resolveEvalQualityPageSize(options.limit, options.pageSize) ?? null;
  return selectEvalQualitySuites(
    selectEvalQualityOffsetEntries(suites, resolveEvalOffset(options.offset, options.page, limit, parseEvalQualityOffset)),
    limit ?? undefined,
  );
}

const EVAL_SUBCOMMANDS = ['quality', 'report'] as const;
export type EvalSubcommand = (typeof EVAL_SUBCOMMANDS)[number];
const EVAL_SUBCOMMAND_LIST = EVAL_SUBCOMMANDS.join(', ');

/** Parse eval subcommand without treating blank or comma-separated values as an action. */
export function parseEvalSubcommand(value: string | undefined): EvalSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty eval subcommand (${EVAL_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty eval subcommand (${EVAL_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((EVAL_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as EvalSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty eval subcommand (${EVAL_SUBCOMMAND_LIST}).`,
  );
}

/**
 * Create a mock retrieval function for testing.
 * In production, this would be replaced with actual memory retrieval.
 */
function createMockRetrievalFn(): (query: string) => Promise<string[]> {
  // Mock implementation that returns some expected IDs
  // This simulates a retrieval system with ~70% accuracy
  return async (query: string): Promise<string[]> => {
    // For empty queries, return nothing
    if (!query) return [];

    // Simulate retrieval based on query keywords
    const retrieved: string[] = [];

    if (query.includes('dark mode') || query.includes('preferences')) {
      retrieved.push('mem_pref_dark_mode', 'mem_pref_theme');
    }
    if (query.includes('project') || query.includes('architecture')) {
      retrieved.push('mem_proj_arch', 'mem_proj_tech_stack');
    }
    if (query.includes('name') || query.includes('contact')) {
      retrieved.push('mem_user_name', 'mem_user_email');
    }
    if (query.includes('code') || query.includes('style')) {
      retrieved.push('mem_code_style', 'mem_lint_config');
    }
    if (query.includes('database') || query.includes('connection')) {
      retrieved.push('mem_db_config', 'mem_db_pool_settings');
    }
    if (query.includes('API') || query.includes('endpoint')) {
      retrieved.push('mem_api_endpoints', 'mem_current_api_config');
    }
    if (query.includes('auth')) {
      retrieved.push('mem_auth_flow', 'mem_jwt_config');
    }
    if (query.includes('error') || query.includes('handling')) {
      retrieved.push('mem_error_handling_discussion', 'mem_try_catch_patterns');
    }
    if (query.includes('pinned') || query.includes('important')) {
      retrieved.push('mem_pinned_pref_1', 'mem_pinned_pref_2');
    }
    if (query.includes('session') || query.includes('recent')) {
      retrieved.push('mem_l1_session_1', 'mem_l1_session_2');
    }
    if (query.includes('security') || query.includes('permission')) {
      retrieved.push('mem_security_policy', 'mem_access_control');
    }
    if (query.includes('deadline') || query.includes('milestone')) {
      retrieved.push('mem_current_deadline', 'mem_active_milestone');
    }
    if (query.includes('version') || query.includes('framework')) {
      retrieved.push('mem_framework_v3', 'mem_deps_current');
    }
    if (query.includes('workspace') || query.includes('environment')) {
      retrieved.push('mem_workspace_current', 'mem_env_vars_active', 'mem_ide_settings');
    }
    if (query.includes('setting')) {
      retrieved.push('mem_critical_setting_1', 'mem_critical_setting_2');
    }

    return [...new Set(retrieved)];
  };
}

function showUsage(): void {
  console.log(chalk.bold('Memory Quality Evaluation commands:'));
  console.log();
  console.log('  savestate eval quality [--threshold <0..1>] [--suite <name>] [--limit <n>] [--page-size <n>] [--page <n>] [--offset <n>] [--verbose] [--json]');
  console.log('  savestate eval report [--limit <n>] [--page-size <n>] [--page <n>] [--offset <n>] [--verbose] [--json]');
  console.log();
  console.log('Options:');
  console.log('  --threshold   Confidence threshold for pass/fail (default: 0.7)');
  console.log('  --suite       Run only a specific benchmark suite');
  console.log('  --limit       Maximum number of benchmark suites to run on quality or show on report');
  console.log('  --page-size   Readable alias for --limit (use one page-size option at a time)');
  console.log('  --page        Show a 1-based page (requires --limit or --page-size; use instead of --offset)');
  console.log('  --offset      Skip the first N benchmark suites on quality or report (use instead of --page)');
  console.log('  --verbose     Show detailed test results');
  console.log('  --json        Output as JSON');
  console.log();
}
