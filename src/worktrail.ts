import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { basename, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const WORKTRAIL_KINDS = ['next', 'verify', 'why', 'depends'] as const;
export type WorktrailKind = (typeof WORKTRAIL_KINDS)[number];

export interface WorktrailTag {
  kind: WorktrailKind;
  text: string;
  file: string;
  line: number;
}

const TAG_PATTERN = /^\s*(?:\/\/[\/!]?|#|;|--|REM\b|::|<!--|\/\*[*!]?|\*)\s*@(why|next|depends|verify)\b\s+(.+?)\s*(?:-->|\*\/)?\s*$/i;
const KIND_PRIORITY: Record<WorktrailKind, number> = {
  next: 0,
  verify: 1,
  why: 2,
  depends: 3,
};
// Generated trees can contain copied source comments and make handoff output noisy.
const GENERATED_DIRECTORIES = new Set([
  '.cache',
  '.gradle',
  '.next',
  '.nuxt',
  '.parcel-cache',
  '.svelte-kit',
  '.turbo',
  '.venv',
  '.yarn',
  '__pycache__',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'out',
  'target',
  'venv',
]);
// Dependencies and repository metadata are never useful handoff sources.
const ALWAYS_IGNORED_DIRECTORIES = new Set([
  '.git',
  'vendor',
  'node_modules',
]);
const MAX_WORKTRAIL_LIMIT = 1000;
const MAX_WORKTRAIL_OFFSET = 1000;

/** Parse one comment line without treating prose or string literals as tags. */
export function parseWorktrailLine(line: string): { kind: WorktrailKind; text: string } | null {
  const match = TAG_PATTERN.exec(line);
  if (!match) return null;

  const kind = match[1].toLowerCase() as WorktrailKind;
  const text = match[2].replace(/\s*(?:-->|\*\/)\s*$/, '').trim();
  return text.length > 0 ? { kind, text } : null;
}

/** Keep handoff output stable: changed files first, then actionable tags by location. */
export function sortWorktrailTags(
  tags: readonly WorktrailTag[],
  changedFiles?: ReadonlySet<string>,
): WorktrailTag[] {
  return [...tags].sort((left, right) =>
    Number(Boolean(changedFiles?.has(right.file))) - Number(Boolean(changedFiles?.has(left.file)))
    || KIND_PRIORITY[left.kind] - KIND_PRIORITY[right.kind]
    || left.file.localeCompare(right.file)
    || left.line - right.line,
  );
}

/** Return repository-relative files changed from a git ref through HEAD. */
export async function getChangedWorktrailFiles(
  rootPath: string,
  gitRef: string,
): Promise<Set<string>> {
  const root = resolve(rootPath);
  const { stdout } = await execFileAsync(
    'git',
    ['-C', root, 'diff', '--name-only', '--diff-filter=ACMRTUXB', `${gitRef}...HEAD`],
    { encoding: 'utf8' },
  );
  return new Set(
    stdout
      .split(/\r?\n/)
      .map((file) => file.trim().split(sep).join('/'))
      .filter(Boolean),
  );
}

async function collectFiles(
  directory: string,
  files: string[],
  includeGenerated: boolean,
): Promise<void> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ALWAYS_IGNORED_DIRECTORIES.has(entry.name)
        && (includeGenerated || !GENERATED_DIRECTORIES.has(entry.name))) {
        await collectFiles(resolve(directory, entry.name), files, includeGenerated);
      }
      continue;
    }
    if (entry.isFile()) files.push(resolve(directory, entry.name));
  }
}

/** Harvest worktrail tags from text files below a repository path. */
export async function harvestWorktrailTags(
  rootPath: string,
  options: { includeGenerated?: boolean } = {},
): Promise<WorktrailTag[]> {
  const root = resolve(rootPath);
  const files: string[] = [];
  await collectFiles(root, files, options.includeGenerated ?? false);

  const tags: WorktrailTag[] = [];
  for (const file of files) {
    const contents = await fs.readFile(file);
    if (contents.includes(0)) continue;

    const relativeFile = relative(root, file).split(sep).join('/');
    const lines = contents.toString('utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      const parsed = parseWorktrailLine(line);
      if (parsed) tags.push({ ...parsed, file: relativeFile, line: index + 1 });
    });
  }

  return sortWorktrailTags(tags);
}

export function formatWorktrailMarkdown(
  tags: readonly WorktrailTag[],
  emptyMessage = 'No worktrail tags found.',
): string {
  const lines = ['# SaveState worktrail', ''];
  if (tags.length === 0) {
    lines.push(emptyMessage, '');
    return lines.join('\n');
  }

  for (const kind of WORKTRAIL_KINDS) {
    const matching = tags.filter((tag) => tag.kind === kind);
    if (matching.length === 0) continue;

    lines.push(`## @${kind}`, '');
    for (const tag of matching) {
      const checkbox = kind === 'next' || kind === 'verify' ? '[ ] ' : '';
      lines.push('- ' + checkbox + tag.text + ' — `' + tag.file + ':' + tag.line + '`');
    }
    lines.push('');
  }

  return lines.join('\n');
}

/** Keep human-readable handoffs explicit about the filters that shaped them. */
export function formatWorktrailFilterHint(
  kind: WorktrailKind | null = null,
  changedSince: string | null = null,
): string | null {
  const filters: string[] = [];
  if (kind !== null) filters.push(`kind=@${kind}`);
  if (changedSince !== null) filters.push(`changed since ${changedSince}`);
  return filters.length === 0 ? null : `Scope: ${filters.join('; ')}.\n\n`;
}

/** Explain how to continue when human-readable output is paginated. */
export function formatWorktrailPaginationHint(
  pagination: { limit: number | undefined; offset: number },
  shown: number,
  total: number,
): string | null {
  const limit = pagination.limit;
  if (limit === undefined) {
    if (total === 0) return null;
    if (pagination.offset === 0 && shown === total) return null;

    if (shown === 0) {
      const suggestedOffset = Math.min(Math.max(0, total - 1), MAX_WORKTRAIL_OFFSET);
      return `No tags at offset ${pagination.offset}. Try --offset ${suggestedOffset} to view the last available tag.`;
    }

    const first = pagination.offset + 1;
    const last = pagination.offset + shown;
    const hints: string[] = [];
    if (pagination.offset > 0) hints.push('Previous offset: --offset 0.');
    if (last < total && pagination.offset < MAX_WORKTRAIL_OFFSET) {
      hints.push(`Next offset: --offset ${Math.min(last, MAX_WORKTRAIL_OFFSET)}.`);
    }
    return hints.length === 0
      ? `Showing tags ${first}-${last} of ${total}. No more tags.`
      : `Showing tags ${first}-${last} of ${total}. ${hints.join(' ')}`;
  }

  const page = pagination.offset % limit === 0
    ? Math.floor(pagination.offset / limit) + 1
    : null;
  const pageHint = (targetOffset: number): string =>
    targetOffset % limit === 0
      ? ` (or --page ${Math.floor(targetOffset / limit) + 1})`
      : '';
  if (shown === 0) {
    if (total === 0) return null;
    const suggestedOffset = Math.min(
      Math.floor((total - 1) / limit) * limit,
      MAX_WORKTRAIL_OFFSET,
    );
    const location = page === null ? `at offset ${pagination.offset}` : `on page ${page}`;
    return `No tags ${location}. Try --offset ${suggestedOffset}${pageHint(suggestedOffset)} to view the last available page.`;
  }

  const first = pagination.offset + 1;
  const last = pagination.offset + shown;
  const nextOffset = pagination.offset < MAX_WORKTRAIL_OFFSET && last < total
    ? Math.min(last, MAX_WORKTRAIL_OFFSET)
    : null;
  const capped = pagination.offset >= MAX_WORKTRAIL_OFFSET && last < total;
  const previousOffset = pagination.offset > 0
    ? Math.max(0, pagination.offset - limit)
    : null;
  const navigationHints: string[] = [];
  if (previousOffset !== null) {
    navigationHints.push(`Previous page: --offset ${previousOffset}${pageHint(previousOffset)}.`);
  }
  if (nextOffset !== null) {
    navigationHints.push(`Next page: --offset ${nextOffset}${pageHint(nextOffset)}.`);
  }
  const boundaryHint = capped
    ? `Maximum supported offset reached; ${total - last} tag${total - last === 1 ? '' : 's'} remain${total - last === 1 ? 's' : ''} beyond it.`
    : null;
  const navigation = navigationHints.length === 0
    ? boundaryHint ?? 'No more pages.'
    : [...navigationHints, boundaryHint].filter((hint): hint is string => hint !== null).join(' ');

  return `Showing tags ${first}-${last} of ${total}. ${navigation}`;
}

export interface WorktrailOutputOptions {
  format?: string;
  json?: boolean;
  jsonSummary?: boolean;
  kind?: string;
  output?: string;
  changedSince?: string;
  includeGenerated?: boolean;
  limit?: string | number;
  pageSize?: string | number;
  page?: string | number;
  offset?: string | number;
}

const WORKTRAIL_FORMATS = ['table', 'json', 'json-summary'] as const;
export type WorktrailFormat = (typeof WORKTRAIL_FORMATS)[number];

/** Parse explicit output formats while preserving the existing JSON flags. */
export function parseWorktrailFormat(value: string | undefined): WorktrailFormat | undefined {
  if (value === undefined) return undefined;

  const format = value.trim().toLowerCase();
  if (format === 'markdown' || format === 'pretty' || format === 'text' || format === 'human') {
    return 'table';
  }
  if (format === 'summary') return 'json-summary';
  if ((WORKTRAIL_FORMATS as readonly string[]).includes(format)) {
    return format as WorktrailFormat;
  }

  throw new Error(
    `Invalid --format value "${value}". Expected one of table, markdown, pretty, text, human, json, json-summary, or summary.`,
  );
}

/** Resolve explicit format and legacy JSON flags without silently choosing one. */
export function resolveWorktrailFormat(
  formatValue: string | undefined,
  json = false,
  jsonSummary = false,
): WorktrailFormat {
  const format = parseWorktrailFormat(formatValue);
  if (json && jsonSummary) {
    throw new Error('Cannot combine --json with --json-summary; choose one output mode.');
  }
  const legacyFormat = jsonSummary ? 'json-summary' : json ? 'json' : undefined;
  if (format !== undefined && legacyFormat !== undefined && format !== legacyFormat) {
    throw new Error(`Cannot combine --format ${format} with legacy JSON output flags.`);
  }
  return format ?? legacyFormat ?? 'table';
}

export interface WorktrailJsonSummary {
  /** Summary responses intentionally omit tag content. */
  contentIncluded: false;
  filters: {
    kind: WorktrailKind | null;
    changedSince: string | null;
  };
  /** Counts for the full matching result and the visible page. */
  byKind: Record<WorktrailKind, number>;
  shownByKind: Record<WorktrailKind, number>;
  pagination: {
    maxOffset: number;
    total: number;
    shown: number;
    remaining: number;
    offset: number;
    limit: number | null;
    pageSize: number | null;
    page: number | null;
    totalPages: number;
    nextPage: number | null;
    previousPage: number | null;
    emptyReason: 'collection' | 'page' | null;
    hasMore: boolean;
    isLastPage: boolean;
    nextOffset: number | null;
    hasPrevious: boolean;
    previousOffset: number | null;
    suggestedOffset: number | null;
    guidance: {
      action: 'next' | 'previous' | 'retry' | 'none';
      offset: number;
    };
  };
}

/** Build a stable machine-readable envelope for paged handoff output. */
export function formatWorktrailJsonSummary(
  tags: readonly WorktrailTag[],
  pagination: { limit: number | undefined; offset: number },
  total: number,
  kind: WorktrailKind | null = null,
  changedSince: string | null = null,
  allTags: readonly WorktrailTag[] = tags,
): WorktrailJsonSummary {
  const countByKind = (items: readonly WorktrailTag[]): Record<WorktrailKind, number> =>
    WORKTRAIL_KINDS.reduce((counts, tagKind) => {
      counts[tagKind] = items.filter((tag) => tag.kind === tagKind).length;
      return counts;
    }, {} as Record<WorktrailKind, number>);
  const limit = pagination.limit ?? null;
  const shown = tags.length;
  const totalPages = limit === null
    ? (total > 0 ? 1 : 0)
    : Math.min(Math.ceil(total / limit), Math.floor(MAX_WORKTRAIL_OFFSET / limit) + 1);
  const hasMore = limit !== null
    && shown > 0
    && pagination.offset < MAX_WORKTRAIL_OFFSET
    && pagination.offset + shown < total;
  const hasPrevious = pagination.offset > 0 && total > 0;
  const suggestedOffset = limit !== null && shown === 0 && total > 0
    ? Math.min(Math.floor((total - 1) / limit) * limit, MAX_WORKTRAIL_OFFSET)
    : null;
  const previousOffset = hasPrevious
    ? suggestedOffset !== null && suggestedOffset !== pagination.offset
      ? suggestedOffset
      : limit === null ? 0 : Math.max(0, pagination.offset - limit)
    : null;
  const nextOffset = hasMore ? Math.min(pagination.offset + shown, MAX_WORKTRAIL_OFFSET) : null;
  const remaining = Math.max(0, total - pagination.offset - shown);
  const page = limit === null || pagination.offset % limit !== 0
    ? null
    : Math.floor(pagination.offset / limit) + 1;
  const pageForOffset = (offset: number): number | null => {
    if (limit === null || offset % limit !== 0) return null;
    return Math.floor(offset / limit) + 1;
  };
  const guidance = suggestedOffset !== null
    ? { action: 'retry' as const, offset: suggestedOffset }
    : nextOffset !== null
      ? { action: 'next' as const, offset: nextOffset }
      : previousOffset !== null
        ? { action: 'previous' as const, offset: previousOffset }
        : { action: 'none' as const, offset: pagination.offset };

  return {
    contentIncluded: false,
    filters: { kind, changedSince },
    byKind: countByKind(allTags),
    shownByKind: countByKind(tags),
    pagination: {
      maxOffset: MAX_WORKTRAIL_OFFSET,
      total,
      shown,
      remaining,
      offset: pagination.offset,
      limit,
      pageSize: limit,
      page,
      totalPages,
      nextPage: nextOffset === null ? null : pageForOffset(nextOffset),
      previousPage: previousOffset === null ? null : pageForOffset(previousOffset),
      emptyReason: shown > 0 ? null : total === 0 ? 'collection' : 'page',
      hasMore,
      isLastPage: !hasMore && remaining === 0,
      nextOffset,
      hasPrevious,
      previousOffset,
      suggestedOffset,
      guidance,
    },
  };
}

export function parseWorktrailLimit(value: string | number): number {
  const normalized = String(value).trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_WORKTRAIL_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_WORKTRAIL_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_WORKTRAIL_LIMIT}.`,
    );
  }
  return limit;
}

export function limitWorktrailTags(
  tags: readonly WorktrailTag[],
  limit?: string | number,
): WorktrailTag[] {
  return limit === undefined ? [...tags] : [...tags].slice(0, parseWorktrailLimit(limit));
}

/** Resolve the readable page-size alias without silently choosing between two limits. */
export function resolveWorktrailPageSize(
  limit?: string | number,
  pageSize?: string | number,
): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }

  const value = pageSize ?? limit;
  if (value === undefined) return undefined;

  try {
    return parseWorktrailLimit(value);
  } catch (error) {
    if (pageSize !== undefined && error instanceof Error) {
      throw new Error(error.message.replace('--limit', '--page-size'), { cause: error });
    }
    throw error;
  }
}

export function parseWorktrailPage(value: string | number): number {
  const normalized = String(value).trim();
  const page = Number(normalized);
  if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(page) || page < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer page number.`);
  }
  return page;
}

export function parseWorktrailOffset(value: string | number): number {
  const normalized = String(value).trim();
  const offset = Number(normalized);
  if (!/^\d+$/.test(normalized) || !Number.isSafeInteger(offset) || offset > MAX_WORKTRAIL_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_WORKTRAIL_OFFSET}.`,
    );
  }
  return offset;
}

/** Resolve page navigation before harvesting the repository. */
export function resolveWorktrailPagination(
  limit?: string | number,
  pageSize?: string | number,
  page?: string | number,
  offset?: string | number,
): { limit: number | undefined; offset: number } {
  const resolvedLimit = resolveWorktrailPageSize(limit, pageSize);
  const resolvedOffset = offset === undefined ? undefined : parseWorktrailOffset(offset);
  if (page !== undefined && resolvedOffset !== undefined) {
    throw new Error('Cannot use --page with --offset; choose one pagination mode.');
  }
  if (page === undefined) return { limit: resolvedLimit, offset: resolvedOffset ?? 0 };

  const resolvedPage = parseWorktrailPage(page);
  if (resolvedLimit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }
  const calculatedOffset = (resolvedPage - 1) * resolvedLimit;
  if (!Number.isSafeInteger(calculatedOffset) || calculatedOffset > MAX_WORKTRAIL_OFFSET) {
    throw new Error(
      `Invalid --page value "${page}". The requested page exceeds the maximum supported offset of ${MAX_WORKTRAIL_OFFSET}.`,
    );
  }
  return { limit: resolvedLimit, offset: calculatedOffset };
}

export function filterWorktrailTags(tags: readonly WorktrailTag[], kind?: string): WorktrailTag[] {
  if (kind === undefined) return [...tags];
  const normalized = kind.trim().toLowerCase();
  if (!(WORKTRAIL_KINDS as readonly string[]).includes(normalized)) {
    throw new Error(`Invalid --kind value "${kind}". Expected one of ${WORKTRAIL_KINDS.join(', ')}.`);
  }
  return tags.filter((tag) => tag.kind === normalized);
}

export async function worktrailCommand(
  pathArg: string | undefined,
  options: WorktrailOutputOptions,
): Promise<void> {
  const pagination = resolveWorktrailPagination(
    options.limit,
    options.pageSize,
    options.page,
    options.offset,
  );
  const root = resolve(pathArg ?? process.cwd());
  const changedFiles = options.changedSince === undefined
    ? undefined
    : await getChangedWorktrailFiles(root, options.changedSince);
  const tags = sortWorktrailTags(
    filterWorktrailTags(
      await harvestWorktrailTags(root, { includeGenerated: options.includeGenerated }),
      options.kind,
    ),
    changedFiles,
  );
  const kind = options.kind === undefined ? null : options.kind.trim().toLowerCase() as WorktrailKind;
  const limitedTags = limitWorktrailTags(tags.slice(pagination.offset), pagination.limit);
  const format = resolveWorktrailFormat(options.format, options.json, options.jsonSummary);
  const output = format === 'json-summary'
    ? JSON.stringify(formatWorktrailJsonSummary(limitedTags, pagination, tags.length, kind, options.changedSince ?? null, tags), null, 2)
    : format === 'json'
      ? JSON.stringify(limitedTags, null, 2)
      : `${formatWorktrailMarkdown(
        limitedTags,
        tags.length > 0 ? 'No worktrail tags on this page.' : undefined,
      ).replace(
        '# SaveState worktrail\n\n',
        `# SaveState worktrail\n\n${formatWorktrailFilterHint(kind, options.changedSince ?? null) ?? ''}`,
      )}${formatWorktrailPaginationHint(pagination, limitedTags.length, tags.length) ?? ''}`;

  if (options.output) {
    await fs.writeFile(resolve(options.output), `${output}\n`, 'utf8');
    return;
  }

  process.stdout.write(`${output}\n`);
}

export function formatWorktrailLocation(tag: WorktrailTag): string {
  return `${basename(tag.file)}:${tag.line}`;
}
