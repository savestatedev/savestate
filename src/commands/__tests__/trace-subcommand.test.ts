import { describe, expect, it } from 'vitest';
import {
  parseTraceSubcommand,
  validateTraceCommandArgs,
  validateTraceCommandOptions,
} from '../trace.js';

describe('savestate trace subcommand', () => {
  it('accepts a single trace subcommand', () => {
    expect(parseTraceSubcommand('list')).toBe('list');
    expect(parseTraceSubcommand('show')).toBe('show');
    expect(parseTraceSubcommand('export')).toBe('export');
    expect(parseTraceSubcommand(' LIST ')).toBe('list');
  });

  it.each(['', ' ', ',', 'list,show', 'trace list', 'quality'])(
    'rejects invalid value %s',
    (value) => {
      expect(() => parseTraceSubcommand(value)).toThrow(
        `Invalid subcommand "${value}". Expected a single non-empty trace subcommand (list, show, export).`,
      );
    },
  );

  it('rejects a missing value', () => {
    expect(() => parseTraceSubcommand(undefined)).toThrow(
      'Invalid subcommand. Expected a single non-empty trace subcommand (list, show, export).',
    );
  });

  it('rejects extra positional arguments instead of ignoring them', () => {
    expect(() => validateTraceCommandArgs('show', ['run-123', 'run-456'])).toThrow(
      'Invalid arguments for trace show. Expected a single run id.',
    );
    expect(() => validateTraceCommandArgs('list', ['unexpected'])).toThrow(
      'Invalid arguments for trace list. Expected no positional arguments.',
    );
    expect(() => validateTraceCommandArgs('export', ['unexpected'])).toThrow(
      'Invalid arguments for trace export. Expected no positional arguments.',
    );
  });

  it('accepts the positional arguments owned by each action', () => {
    expect(() => validateTraceCommandArgs('show', ['run-123'])).not.toThrow();
    expect(() => validateTraceCommandArgs('list', [])).not.toThrow();
    expect(() => validateTraceCommandArgs('export', [])).not.toThrow();
  });

  it('rejects export-only options on list and show instead of ignoring them', () => {
    expect(() => validateTraceCommandOptions('list', { format: 'jsonl' })).toThrow(
      'Invalid option --format for trace list. Use --format with trace export.',
    );
    expect(() => validateTraceCommandOptions('show', { run: 'run-123' })).toThrow(
      'Invalid option --run for trace show. Use --run with trace export.',
    );
    expect(() => validateTraceCommandOptions('export', { format: 'jsonl', run: 'run-123' })).not.toThrow();
  });

  it('keeps an omitted export format distinct from an explicit list/show option', () => {
    expect(() => validateTraceCommandOptions('list', { format: undefined })).not.toThrow();
    expect(() => validateTraceCommandOptions('show', { format: undefined })).not.toThrow();
  });
});
