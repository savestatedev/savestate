import { describe, expect, it } from 'vitest';
import {
  filterWorktrailTags,
  formatWorktrailJsonSummary,
  formatWorktrailFilterHint,
  formatWorktrailMarkdown,
  formatWorktrailPaginationHint,
  harvestWorktrailTags,
  limitWorktrailTags,
  parseWorktrailOffset,
  parseWorktrailPage,
  parseWorktrailLimit,
  parseWorktrailLine,
  parseWorktrailFormat,
  resolveWorktrailPageSize,
  resolveWorktrailFormat,
  resolveWorktrailPagination,
  sortWorktrailTags,
  worktrailCommand,
} from '../worktrail.js';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Command } from 'commander';
import { registerWorktrailCommands } from '../commands/worktrail.js';
import {
  parseWorktrailFormat as parsePublicWorktrailFormat,
  parseWorktrailLine as parsePublicWorktrailLine,
  formatWorktrailPaginationHint as formatPublicWorktrailPaginationHint,
  resolveWorktrailFormat as resolvePublicWorktrailFormat,
} from '../index.js';

describe('worktrail tags', () => {
  it('supports explicit output formats alongside legacy JSON flags', () => {
    expect(parseWorktrailFormat(' markdown ')).toBe('table');
    expect(parseWorktrailFormat(' pretty ')).toBe('table');
    expect(parseWorktrailFormat('summary')).toBe('json-summary');
    expect(resolveWorktrailFormat(undefined)).toBe('table');
    expect(resolveWorktrailFormat('json-summary')).toBe('json-summary');
    expect(resolveWorktrailFormat(undefined, true)).toBe('json');
    expect(() => resolveWorktrailFormat('table', true)).toThrow(
      'Cannot combine --format table with legacy JSON output flags.',
    );
    expect(() => resolveWorktrailFormat(undefined, true, true)).toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
    expect(() => parseWorktrailFormat('yaml')).toThrow(
      'Expected one of table, markdown, pretty, text, human, json, json-summary, or summary.',
    );
    expect(parsePublicWorktrailFormat('human')).toBe('table');
    expect(resolvePublicWorktrailFormat('summary')).toBe('json-summary');
    expect(formatPublicWorktrailPaginationHint({ limit: 2, offset: 0 }, 2, 5))
      .toBe('Showing tags 1-2 of 5. Next page: --offset 2 (or --page 2).');
  });

  it('parses supported comment styles and ignores ordinary prose', () => {
    expect(parseWorktrailLine('// @next add cache invalidation')).toEqual({
      kind: 'next',
      text: 'add cache invalidation',
    });
    expect(parseWorktrailLine('/// @why keep this compatibility note')).toEqual({
      kind: 'why',
      text: 'keep this compatibility note',
    });
    expect(parseWorktrailLine('//! @next update the crate handoff')).toEqual({
      kind: 'next',
      text: 'update the crate handoff',
    });
    expect(parseWorktrailLine('/*! @verify run the package smoke test */')).toEqual({
      kind: 'verify',
      text: 'run the package smoke test',
    });
    expect(parseWorktrailLine('# @VERIFY run the focused test')).toEqual({
      kind: 'verify',
      text: 'run the focused test',
    });
    expect(parseWorktrailLine('-- @depends apply the migration first')).toEqual({
      kind: 'depends',
      text: 'apply the migration first',
    });
    expect(parseWorktrailLine('REM @next update the batch wrapper')).toEqual({
      kind: 'next',
      text: 'update the batch wrapper',
    });
    expect(parseWorktrailLine(':: @verify run the Windows smoke test')).toEqual({
      kind: 'verify',
      text: 'run the Windows smoke test',
    });
    expect(parseWorktrailLine('REMEMBER @next is not a batch comment')).toBeNull();
    expect(parseWorktrailLine('This mentions @next but is not a comment')).toBeNull();
    expect(parsePublicWorktrailLine('// @depends public API export')).toEqual({
      kind: 'depends',
      text: 'public API export',
    });
  });

  it('harvests tags and prioritizes actionable handoff items', async () => {
    const root = await mkdtemp(join(tmpdir(), 'savestate-worktrail-'));
    await mkdir(join(root, 'src'));
    await mkdir(join(root, 'node_modules'));
    await mkdir(join(root, '.next'));
    await mkdir(join(root, '.cache'));
    await mkdir(join(root, 'build'));
    await mkdir(join(root, 'vendor'));
    await mkdir(join(root, 'nested', '__pycache__'), { recursive: true });
    await writeFile(join(root, 'src', 'second.ts'), '// @why preserve ordering\n// @next update the docs\n');
    await writeFile(join(root, 'src', 'first.ts'), '# @verify run unit tests\n# @depends src/second.ts\n');
    await writeFile(join(root, 'node_modules', 'ignored.ts'), '// @next ignore dependencies\n');
    await writeFile(join(root, '.next', 'ignored.ts'), '// @next ignore generated output\n');
    await writeFile(join(root, '.cache', 'ignored.ts'), '// @next ignore cache output\n');
    await writeFile(join(root, 'build', 'ignored.ts'), '// @next ignore build output\n');
    await writeFile(join(root, 'vendor', 'ignored.ts'), '// @next ignore vendored output\n');
    await writeFile(join(root, 'nested', '__pycache__', 'ignored.pyc'), '# @next ignore bytecode\n');

    const tags = await harvestWorktrailTags(root);
    expect(tags.map((tag) => `${tag.kind}:${tag.file}:${tag.line}`)).toEqual([
      'next:src/second.ts:2',
      'verify:src/first.ts:1',
      'why:src/second.ts:1',
      'depends:src/first.ts:2',
    ]);
    expect(formatWorktrailMarkdown(tags)).toContain('- [ ] update the docs — `src/second.ts:2`');
    expect(filterWorktrailTags(tags, 'NEXT')).toHaveLength(1);

    const includeGeneratedTags = await harvestWorktrailTags(root, { includeGenerated: true });
    expect(includeGeneratedTags).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'next', file: '.next/ignored.ts' }),
      expect.objectContaining({ kind: 'next', file: 'build/ignored.ts' }),
    ]));
    expect(includeGeneratedTags).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ file: 'node_modules/ignored.ts' }),
      expect.objectContaining({ file: 'vendor/ignored.ts' }),
    ]));
  });

  it('ranks tags from changed files before the normal kind order', () => {
    const tags = [
      { kind: 'next' as const, text: 'old follow-up', file: 'src/old.ts', line: 1 },
      { kind: 'why' as const, text: 'changed context', file: 'src/changed.ts', line: 1 },
    ];

    expect(sortWorktrailTags(tags, new Set(['src/changed.ts'])).map((tag) => tag.file)).toEqual([
      'src/changed.ts',
      'src/old.ts',
    ]);
  });

  it('rejects an unknown tag kind', () => {
    expect(() => filterWorktrailTags([], 'later')).toThrow(/Expected one of next, verify, why, depends/);
  });

  it('limits after relevance sorting and validates the limit', () => {
    const tags = [
      { kind: 'next' as const, text: 'changed follow-up', file: 'src/changed.ts', line: 1 },
      { kind: 'verify' as const, text: 'old check', file: 'src/old.ts', line: 1 },
      { kind: 'why' as const, text: 'changed context', file: 'src/changed.ts', line: 2 },
    ];

    expect(limitWorktrailTags(sortWorktrailTags(tags, new Set(['src/changed.ts'])), parseWorktrailLimit('2')))
      .toEqual([tags[0], tags[2]]);
    expect(() => parseWorktrailLimit('0')).toThrow(/positive integer up to 1000/);
    expect(() => parseWorktrailLimit('1.5')).toThrow(/positive integer up to 1000/);
  });

  it('accepts page-size as a readable limit alias without ambiguity', () => {
    expect(resolveWorktrailPageSize(undefined, '2')).toBe(2);
    expect(() => resolveWorktrailPageSize('2', '3')).toThrow(
      /Cannot use --limit and --page-size together/,
    );
    expect(() => resolveWorktrailPageSize(undefined, '0')).toThrow(
      /Invalid --page-size value "0"/,
    );
  });

  it('resolves page navigation without requiring manual offsets', () => {
    expect(parseWorktrailPage('2')).toBe(2);
    expect(parseWorktrailOffset('10')).toBe(10);
    expect(resolveWorktrailPagination(undefined, '10', '3', undefined)).toEqual({
      limit: 10,
      offset: 20,
    });
    expect(() => resolveWorktrailPagination(undefined, undefined, '2', undefined)).toThrow(
      '--page requires --limit or --page-size',
    );
    expect(() => resolveWorktrailPagination('10', undefined, '2', '10')).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
    expect(() => parseWorktrailOffset('1001')).toThrow(
      'Expected a non-negative integer up to 1000.',
    );
  });

  it('validates pagination before reading the repository', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'savestate-worktrail-pagination-'));

    await expect(worktrailCommand(join(parent, 'missing'), { page: '2' })).rejects.toThrow(
      '--page requires --limit or --page-size so the page offset can be calculated.',
    );
  });

  it('formats paged JSON with continuation metadata', () => {
    const tags = [
      { kind: 'next' as const, text: 'one', file: 'a.ts', line: 1 },
      { kind: 'verify' as const, text: 'two', file: 'b.ts', line: 2 },
    ];

    expect(formatWorktrailJsonSummary(tags, { limit: 2, offset: 2 }, 5)).toEqual({
      contentIncluded: false,
      filters: { kind: null, changedSince: null },
      byKind: { next: 1, verify: 1, why: 0, depends: 0 },
      shownByKind: { next: 1, verify: 1, why: 0, depends: 0 },
      pagination: {
        maxOffset: 1000,
        total: 5,
        shown: 2,
        remaining: 1,
        offset: 2,
        limit: 2,
        pageSize: 2,
        page: 2,
        totalPages: 3,
        nextPage: 3,
        previousPage: 1,
        emptyReason: null,
        hasMore: true,
        isLastPage: false,
        nextOffset: 4,
        hasPrevious: true,
        previousOffset: 0,
        suggestedOffset: null,
        guidance: { action: 'next', offset: 4 },
      },
    });
    expect(formatWorktrailJsonSummary([], { limit: 2, offset: 4 }, 4).pagination).toMatchObject({
      maxOffset: 1000,
      shown: 0,
      remaining: 0,
      offset: 4,
      page: 3,
      totalPages: 2,
      nextPage: null,
      previousPage: 2,
      emptyReason: 'page',
      hasMore: false,
      isLastPage: true,
      nextOffset: null,
      hasPrevious: true,
      previousOffset: 2,
      suggestedOffset: 2,
      guidance: { action: 'retry', offset: 2 },
    });
    expect(formatWorktrailJsonSummary(
      [{ kind: 'next' as const, text: 'page', file: 'a.ts', line: 1 }],
      { limit: 1, offset: 1 },
      3,
      null,
      null,
      [
        { kind: 'next' as const, text: 'page', file: 'a.ts', line: 1 },
        { kind: 'verify' as const, text: 'check', file: 'b.ts', line: 2 },
        { kind: 'why' as const, text: 'context', file: 'c.ts', line: 3 },
      ],
    )).toMatchObject({
      byKind: { next: 1, verify: 1, why: 1, depends: 0 },
      shownByKind: { next: 1, verify: 0, why: 0, depends: 0 },
    });
    expect(formatWorktrailJsonSummary([], { limit: 2, offset: 4 }, 4, 'verify', 'origin/main').filters)
      .toEqual({ kind: 'verify', changedSince: 'origin/main' });
    expect(formatWorktrailJsonSummary([], { limit: 2, offset: 6 }, 4).pagination).toMatchObject({
      previousOffset: 2,
      previousPage: 2,
      suggestedOffset: 2,
      guidance: { action: 'retry', offset: 2 },
    });
    expect(formatWorktrailJsonSummary(
      [
        { kind: 'next' as const, text: 'one', file: 'a.ts', line: 1 },
        { kind: 'verify' as const, text: 'two', file: 'b.ts', line: 2 },
      ],
      { limit: 3, offset: 999 },
      1002,
    ).pagination).toMatchObject({
      offset: 999,
      nextOffset: 1000,
      nextPage: null,
      totalPages: 334,
      guidance: { action: 'next', offset: 1000 },
    });
    expect(formatWorktrailJsonSummary(
      [{ kind: 'next' as const, text: 'one', file: 'a.ts', line: 1 }],
      { limit: 2, offset: 3 },
      5,
    ).pagination).toMatchObject({
      page: null,
      nextPage: 3,
      previousPage: null,
      nextOffset: 4,
      previousOffset: 1,
    });
    expect(formatWorktrailJsonSummary(
      [{ kind: 'next' as const, text: 'one', file: 'a.ts', line: 1 }],
      { limit: 2, offset: 1000 },
      1002,
    ).pagination).toMatchObject({
      remaining: 1,
      hasMore: false,
      isLastPage: false,
      nextOffset: null,
    });
  });

  it('describes summary output as metadata-only in command help', () => {
    const program = new Command();
    registerWorktrailCommands(program);

    expect(program.commands[0]?.helpInformation()).toMatch(
      /--json-summary, --summary\s+Output pagination and filter metadata without tag\s+content/,
    );
  });

  it('makes human-readable filtered handoffs self-describing', () => {
    expect(formatWorktrailFilterHint('verify', 'origin/main'))
      .toBe('Scope: kind=@verify; changed since origin/main.\n\n');
    expect(formatWorktrailFilterHint()).toBeNull();
  });

  it('adds continuation guidance to paged human-readable output', () => {
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 0 }, 2, 5))
      .toBe('Showing tags 1-2 of 5. Next page: --offset 2 (or --page 2).');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 4 }, 1, 5))
      .toBe('Showing tags 5-5 of 5. Previous page: --offset 2 (or --page 2).');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 2 }, 2, 5))
      .toBe('Showing tags 3-4 of 5. Previous page: --offset 0 (or --page 1). Next page: --offset 4 (or --page 3).');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 4 }, 0, 4))
      .toBe('No tags on page 3. Try --offset 2 (or --page 2) to view the last available page.');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 3 }, 0, 3))
      .toBe('No tags at offset 3. Try --offset 2 (or --page 2) to view the last available page.');
    expect(formatWorktrailMarkdown([], 'No worktrail tags on this page.'))
      .toContain('No worktrail tags on this page.');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 3 }, 1, 5))
      .toBe('Showing tags 4-4 of 5. Previous page: --offset 1. Next page: --offset 4 (or --page 3).');
    expect(formatWorktrailPaginationHint({ limit: undefined, offset: 2 }, 3, 5))
      .toBe('Showing tags 3-5 of 5. Previous offset: --offset 0.');
    expect(formatWorktrailPaginationHint({ limit: undefined, offset: 0 }, 5, 5)).toBeNull();
    expect(formatWorktrailPaginationHint({ limit: undefined, offset: 0 }, 2, 5))
      .toBe('Showing tags 1-2 of 5. Next offset: --offset 2.');
    expect(formatWorktrailPaginationHint({ limit: undefined, offset: 5 }, 0, 5))
      .toBe('No tags at offset 5. Try --offset 4 to view the last available tag.');
    expect(formatWorktrailPaginationHint({ limit: 2, offset: 1000 }, 1, 1002))
      .toBe('Showing tags 1001-1001 of 1002. Previous page: --offset 998 (or --page 500). Maximum supported offset reached; 1 tag remains beyond it.');
  });

  it('exposes the handoff command and its output modes', () => {
    const program = new Command();
    registerWorktrailCommands(program);
    const command = program.commands.find((candidate) => candidate.name() === 'worktrail');

    expect(command?.helpInformation()).toContain('Harvest @why, @next, @depends, and @verify');
    expect(command?.helpInformation()).toContain('--json');
    expect(command?.helpInformation()).toContain('--changed-since <ref>');
    expect(command?.helpInformation()).toContain('--include-generated');
    expect(command?.helpInformation()).toContain('--limit <n>');
    expect(command?.helpInformation()).toContain('--page-size <n>');
    expect(command?.helpInformation()).toContain('--page <n>');
    expect(command?.helpInformation()).toContain('--offset <n>');
    expect(command?.helpInformation()).toContain(
      'Output format: table, markdown, pretty, text,',
    );
    expect(command?.helpInformation()).toContain('--json-summary, --summary');
    expect(command?.helpInformation()).toContain('--output <path>');
  });
});
