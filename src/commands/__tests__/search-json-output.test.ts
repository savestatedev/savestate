import { describe, expect, it } from 'vitest';
import { isSearchJsonOutput, parseSearchFormat, resolveSearchFormat } from '../search.js';

describe('savestate search output mode', () => {
  it('treats --json-summary as machine-readable output', () => {
    expect(isSearchJsonOutput({ json: false, jsonSummary: true })).toBe(true);
  });

  it('keeps the default search interactive', () => {
    expect(isSearchJsonOutput({ json: false, jsonSummary: false })).toBe(false);
  });

  it('accepts explicit formats and the summary alias', () => {
    expect(parseSearchFormat(' JSON ')).toBe('json');
    expect(parseSearchFormat(' pretty ')).toBe('table');
    expect(parseSearchFormat(' TEXT ')).toBe('table');
    expect(parseSearchFormat('human')).toBe('table');
    expect(parseSearchFormat('summary')).toBe('json-summary');
    expect(resolveSearchFormat(undefined)).toBe('table');
    expect(resolveSearchFormat('json-summary')).toBe('json-summary');
  });

  it('rejects invalid and contradictory output formats', () => {
    expect(() => parseSearchFormat('yaml')).toThrow(
      'Invalid --format value "yaml". Expected one of table, pretty, text, human, json, json-summary, or summary.',
    );
    expect(() => resolveSearchFormat('table', true)).toThrow(
      'Cannot combine --format table with legacy JSON output flags.',
    );
    expect(() => resolveSearchFormat(undefined, true, true)).toThrow(
      'Cannot combine --json with --json-summary; choose one output mode.',
    );
  });
});
