import { describe, expect, it } from 'vitest';
import { Command } from 'commander';
import {
  parseMemoryFreshness,
  parseMemoryLogFilters,
  parseMemoryListFormat,
  registerMemoryCommands,
  resolveMemoryPageSize,
  resolveMemoryConfigPagination,
  resolveMemoryListFormat,
  validateMemoryLogPagination,
} from '../memory-cli.js';

describe('savestate memory list help', () => {
  it('documents the short summary alias', () => {
    const program = new Command();
    registerMemoryCommands(program);

    const memory = program.commands.find((command) => command.name() === 'memory');
    const help = memory?.commands.find((command) => command.name() === 'list')?.helpInformation();
    let renderedHelp = '';
    program.exitOverride();
    program.configureOutput({ writeOut: (value) => { renderedHelp += value; } });
    expect(() => program.parse(['node', 'savestate', 'memory', 'list', '--help'])).toThrow();

    expect(help).toContain('--json-summary, --summary');
    expect(help).toContain('--format <format>');
    expect(help).toContain('pretty, text, or human (aliases for table)');
    expect(help).toContain('--metadata-only');
    expect(renderedHelp).toContain('changed, changed-first, changed_first, and "changed first" aliases');
    expect(renderedHelp).toContain('most-recently-changed-first, most_recently_changed_first, and "most recently changed first"');
    expect(help).toContain('--tag <tag>');
    expect(help).toContain('-f, --freshness <state>');
    expect(help).toContain('whitespace and line breaks are normalized');
    expect(help).toContain('--summary is the short alias');
    expect(help).toMatch(/needs_confirmation\/needs-confirmation\/needs\s+confirmation/);
    expect(renderedHelp).toContain('--since 2026-01-01 --until 2026-01-31');
    expect(renderedHelp).toContain('--namespace org:app:agent --json-summary');
    expect(renderedHelp).toContain('--unassigned --summary');
    expect(renderedHelp).toContain('--content "preferred editor" --json-summary');
    expect(renderedHelp).toContain('--sort recent --limit 20');
    expect(renderedHelp).toContain('--sort "most recent" --limit 20');
    expect(renderedHelp).toContain('--sort most-recent --limit 20');
    expect(renderedHelp).toContain('--sort "most recent first" --limit 20');
    expect(renderedHelp).toContain('--sort "newest first" --limit 20');
    expect(renderedHelp).toContain('--sort "earliest first" --limit 20');
    expect(help).toContain('earliest_first');
    expect(renderedHelp).toContain('--sort importance --limit 20');
    expect(renderedHelp).toContain('--sort "most important" --limit 20');
    expect(renderedHelp).toContain('--sort "most important first" --limit 20');
    expect(renderedHelp).toContain('--sort "high priority" --limit 20');
    expect(renderedHelp).toContain('--sort "high priority first" --limit 20');
    expect(renderedHelp).toContain('--sort "top priority" --limit 20');
    expect(renderedHelp).toContain('--sort "top priority first" --limit 20');
    expect(help).toContain('important_first');
    expect(help).toContain('high_priority_first');
    expect(help).toContain('high-priority-first');
    expect(renderedHelp).toContain('--sort important-first --limit 20');
    expect(renderedHelp).toContain('--sort "important first" --limit 20');
    expect(renderedHelp).toContain('--sort freshness --limit 20');
    expect(renderedHelp).toContain('--sort attention --limit 20');
    expect(renderedHelp).toContain('--sort "freshness first" --limit 20');
    expect(renderedHelp).toContain('--sort "updated first" --limit 20');
    expect(renderedHelp).toContain('--sort "last updated" --limit 20');
    expect(renderedHelp).toContain('--sort "last edited" --limit 20');
    expect(renderedHelp).toContain('--sort "last changed" --limit 20');
    expect(renderedHelp).toContain('--sort "last modified" --limit 20');
    expect(renderedHelp).toContain('--sort "recently updated" --limit 20');
    expect(renderedHelp).toContain('--sort "newly updated" --limit 20');
    expect(renderedHelp).toContain('--sort "newly modified" --limit 20');
    expect(renderedHelp).toContain('--sort "modified first" --limit 20');
    expect(renderedHelp).toContain('--sort "changed first" --limit 20');
    expect(renderedHelp).toContain('--sort "most recently updated" --limit 20');
    expect(renderedHelp).toContain('--sort "recently changed" --limit 20');
    expect(renderedHelp).toContain('--sort "most recently changed first" --limit 20');
    expect(renderedHelp).toContain('--sort "most recently changed" --limit 20');
    expect(renderedHelp).toContain('--sort "recently modified" --limit 20');
    expect(renderedHelp).toContain('--sort "most recently modified" --limit 20');
    expect(renderedHelp).toContain('--sort needs-confirmation --limit 20');
    expect(renderedHelp).toContain('--sort "needs attention first" --limit 20');
    expect(renderedHelp).toContain('--freshness needs-confirmation --json-summary');
    expect(renderedHelp).toContain('--page 2 --page-size 20');
    expect(renderedHelp).toContain('--limit 20 --offset 20');
  });

  it('surfaces content search from the parent memory help', () => {
    const program = new Command();
    registerMemoryCommands(program);
    let renderedHelp = '';
    program.exitOverride();
    program.configureOutput({ writeOut: (value) => { renderedHelp += value; } });
    expect(() => program.parse(['node', 'savestate', 'memory', '--help'])).toThrow();

    expect(renderedHelp).toContain('memory list --content "preferred editor" --json-summary');
    expect(renderedHelp).toContain('memory explain "preferred editor" --page-size 10');
  });

  it('documents metadata-only explain output', () => {
    const program = new Command();
    registerMemoryCommands(program);
    const memory = program.commands.find((command) => command.name() === 'memory');
    const help = memory?.commands.find((command) => command.name() === 'explain')?.helpInformation();
    let renderedHelp = '';
    program.exitOverride();
    program.configureOutput({ writeOut: (value) => { renderedHelp += value; } });
    expect(() => program.parse(['node', 'savestate', 'memory', 'explain', '--help'])).toThrow();

    expect(help).toContain('--metadata-only');
    expect(help).toContain('--format <format>');
    expect(help).toContain('pretty (alias for table)');
    expect(help).toMatch(/without retrieval\s+details/);
    expect(renderedHelp).toContain('--content "VS Code" --json-summary');
  });

  it('documents audit-log filters and summary output', () => {
    const program = new Command();
    registerMemoryCommands(program);
    let renderedHelp = '';
    program.exitOverride();
    program.configureOutput({ writeOut: (value) => { renderedHelp += value; } });
    expect(() => program.parse(['node', 'savestate', 'memory', 'log', '--help'])).toThrow();

    expect(renderedHelp).toContain('savestate memory log <memory-id> --action edited');
    expect(renderedHelp).toContain('--action edited,rolled_back --json');
    expect(renderedHelp).toContain('--actor <id>');
    expect(renderedHelp).toContain('--actor agent --since 2026-01-01');
    expect(renderedHelp).toContain('savestate memory log <memory-id> --since 2026-01-01 --until 2026-01-31');
    expect(renderedHelp).toContain('savestate memory log <memory-id> --page 2 --page-size 20');
    expect(renderedHelp).toContain('savestate memory log <memory-id> --limit 20 --offset 20');
    expect(renderedHelp).toContain('savestate memory log <memory-id> --summary');
  });

  it('accepts the explicit output format on explain', () => {
    const program = new Command();
    registerMemoryCommands(program);
    const memory = program.commands.find((command) => command.name() === 'memory');
    const explain = memory?.commands.find((command) => command.name() === 'explain');
    expect(explain?.options.some((option) => option.long === '--format')).toBe(true);
    expect(parseMemoryListFormat(' json-summary ')).toBe('json-summary');
  });

  it('exposes the documented page-size alias on memory status commands', () => {
    const program = new Command();
    registerMemoryCommands(program);
    const memory = program.commands.find((command) => command.name() === 'memory');

    for (const name of ['promote', 'demote', 'pin', 'unpin', 'apply-policies', 'config']) {
      const command = memory?.commands.find((candidate) => candidate.name() === name);
      expect(command?.options.some((option) => option.long === '--page-size')).toBe(true);
    }

    expect(resolveMemoryPageSize(undefined, ' 12 ')).toBe(' 12 ');
    expect(() => resolveMemoryPageSize('10', '20')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
  });

  it('preflights memory log pagination before storage access', () => {
    expect(() => validateMemoryLogPagination('nope', undefined, undefined, undefined)).toThrow(
      'Invalid --limit value "nope"',
    );
    expect(() => validateMemoryLogPagination(undefined, undefined, '20', '2')).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
    expect(() => validateMemoryLogPagination(undefined, undefined, undefined, '2')).not.toThrow();
  });

  it('normalizes memory log filters before storage access', () => {
    expect(parseMemoryLogFilters({
      action: ' edited,rollback ',
      actor: ' editor-1 ',
      since: '2026-09-05',
      until: '2026-09-06',
    })).toEqual({
      action: 'edited,rolled_back',
      actor: 'editor-1',
      since: '2026-09-05T00:00:00.000Z',
      until: '2026-09-06T23:59:59.999Z',
    });
    expect(() => parseMemoryLogFilters({ action: 'edited,' })).toThrow('Invalid --action value');
    expect(() => parseMemoryLogFilters({ actor: 'editor-1,system' })).toThrow('Expected one non-empty actor id');
  });

  it('documents memory config pagination examples', () => {
    const program = new Command();
    registerMemoryCommands(program);
    let renderedHelp = '';
    program.exitOverride();
    program.configureOutput({ writeOut: (value) => { renderedHelp += value; } });
    expect(() => program.parse(['node', 'savestate', 'memory', 'config', '--help'])).toThrow();

    expect(renderedHelp).toContain('savestate memory config --offset 10 --limit 5');
    expect(renderedHelp).toContain('savestate memory config --page 2 --page-size 20');
    expect(renderedHelp).toContain('savestate memory config --page-size 20 --json');
  });

  it('resolves memory config pages and rejects mixed page modes', () => {
    expect(resolveMemoryConfigPagination(undefined, '20', undefined, '2')).toEqual({
      limit: 20,
      offset: 20,
    });
    expect(resolveMemoryConfigPagination(undefined, undefined, '10', undefined)).toEqual({
      limit: undefined,
      offset: 10,
    });
    expect(resolveMemoryConfigPagination(undefined, undefined, undefined, '2')).toEqual({
      limit: 20,
      offset: 20,
    });
    expect(() => resolveMemoryConfigPagination(undefined, '20', '10', '2')).toThrow(
      'Cannot use --page with --offset; choose one pagination mode.',
    );
  });

  it('normalizes hyphenated and phrase confirmation states for CLI users', () => {
    expect(parseMemoryFreshness(' needs-confirmation ')).toBe('needs_confirmation');
    expect(parseMemoryFreshness(' needs confirmation ')).toBe('needs_confirmation');
    expect(parseMemoryFreshness(' needs-attention ')).toBe('needs_confirmation');
  });

  it('explains the accepted hyphenated spelling for invalid values', () => {
    expect(() => parseMemoryFreshness('unknown')).toThrow('needs-confirmation, needs confirmation, and needs-attention are also accepted');
  });

  it('parses explicit output formats and preserves legacy flags', () => {
    expect(parseMemoryListFormat(' TEXT ')).toBe('table');
    expect(parseMemoryListFormat(' human ')).toBe('table');
    expect(parseMemoryListFormat(' JSON-SUMMARY ')).toBe('json-summary');
    expect(parseMemoryListFormat(' Summary ')).toBe('json-summary');
    expect(resolveMemoryListFormat(undefined, true, false, false)).toBe('json');
    expect(resolveMemoryListFormat(undefined, false, true, false)).toBe('json-summary');
    expect(resolveMemoryListFormat('table', false, false, false)).toBe('table');
  });

  it('rejects invalid or contradictory output formats', () => {
    expect(() => parseMemoryListFormat('yaml')).toThrow(
      'Expected one of table, json, json-summary, summary, or text. Aliases: pretty, text, human.',
    );
    expect(() => resolveMemoryListFormat('table', true, false, false)).toThrow(
      'Cannot combine --format table with legacy JSON output flags.',
    );
  });

  it('normalizes the hyphenated confirmation state for CLI users', () => {
    expect(parseMemoryFreshness(' needs-confirmation ')).toBe('needs_confirmation');
  });
});
