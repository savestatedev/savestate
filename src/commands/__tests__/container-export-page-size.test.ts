import { describe, expect, it } from 'vitest';
import { Command } from 'commander';
import { registerContainerCommands, resolveContainerExportLimit } from '../container.js';

describe('savestate container export --page-size', () => {
  it('resolves the readable alias', () => {
    expect(resolveContainerExportLimit(undefined, '12')).toBe('12');
  });

  it('rejects ambiguous page-size options', () => {
    expect(() => resolveContainerExportLimit('10', '12')).toThrow(
      'Cannot use --limit with --page-size; choose one page-size option.',
    );
  });

  it('registers the alias on the container export command', () => {
    const program = new Command();
    registerContainerCommands(program);
    const container = program.commands.find((command) => command.name() === 'container');
    const exportCommand = container?.commands.find((command) => command.name() === 'export');

    expect(exportCommand?.options.some((option) => option.long === '--page-size')).toBe(true);
  });
});
