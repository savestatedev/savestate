import type { Command } from 'commander';
import {
  worktrailCommand,
  type WorktrailOutputOptions,
} from '../worktrail.js';

export function registerWorktrailCommands(program: Command): void {
  program
    .command('worktrail [path]')
    .description('Harvest @why, @next, @depends, and @verify handoff tags from a repository')
    .option('--kind <kind>', 'Only show one tag kind: next, verify, why, or depends')
    .option('--changed-since <ref>', 'Rank tags in files changed since a git ref first')
    .option('--include-generated', 'Include generated/cache trees (dependencies and vendor remain excluded)')
    .option('--limit <n>', 'Maximum number of handoff tags to show (positive integer up to 1000)')
    .option('--page-size <n>', 'Readable alias for --limit')
    .option('--page <n>', 'Show a 1-based page (requires --limit or --page-size)')
    .option('--offset <n>', 'Skip handoff tags before applying --limit (0-1000)')
    .option('--format <format>', 'Output format: table, markdown, pretty, text, human, json, json-summary, or summary')
    .option('--json', 'Output tags as JSON')
    .option('--json-summary, --summary', 'Output pagination and filter metadata without tag content')
    .option('-o, --output <path>', 'Write the generated resume sheet to a file')
    .action((pathArg: string | undefined, options: WorktrailOutputOptions) =>
      worktrailCommand(pathArg, options));
}
