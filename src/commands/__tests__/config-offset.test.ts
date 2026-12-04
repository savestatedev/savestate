import { describe, expect, it } from 'vitest';
import {
  applyConfigFilters,
  formatConfigPageSummary,
  parseConfigPage,
  parseConfigOffset,
  resolveConfigOffset,
  selectConfigOffsetEntries,
} from '../config.js';

describe('savestate config --offset', () => {
  it('defaults to undefined', () => {
    expect(parseConfigOffset(undefined)).toBeUndefined();
  });

  it('parses a positive one-based page number', () => {
    expect(parseConfigPage('1')).toBe(1);
    expect(parseConfigPage('12')).toBe(12);
    expect(() => parseConfigPage('0')).toThrow(
      'Invalid --page value "0". Expected a positive integer page number.',
    );
  });

  it('resolves pages using the configured page size', () => {
    expect(resolveConfigOffset({ page: '2', pageSize: '2' })).toBe(2);
    expect(applyConfigFilters(
      [{ id: 'clawdbot' }, { id: 'chatgpt' }, { id: 'gemini' }],
      { page: '2', pageSize: '1' },
    ).map((adapter) => adapter.id)).toEqual(['chatgpt']);
  });

  it('requires a page size and rejects ambiguous page navigation', () => {
    expect(() => resolveConfigOffset({ page: '2' })).toThrow(
      'Cannot use --page without --limit or --page-size.',
    );
    expect(() => resolveConfigOffset({ page: '2', pageSize: '1', offset: '1' })).toThrow(
      'Cannot use --offset with --page; choose one pagination option.',
    );
  });

  it('accepts zero and positive integers', () => {
    expect(parseConfigOffset('0')).toBe(0);
    expect(parseConfigOffset('12')).toBe(12);
  });

  it.each(['', '   ', '-1', '1.5', '0x10', '1e2', '+1', 'nope'])(
    'rejects invalid value %s',
    (value) => {
      expect(() => parseConfigOffset(value)).toThrow(
        `Invalid --offset value "${value}". Expected a non-negative integer up to 1000.`,
      );
    },
  );

  it('rejects values above the bounded skip count', () => {
    expect(parseConfigOffset('1000')).toBe(1000);
    expect(() => parseConfigOffset('1001')).toThrow(
      'Invalid --offset value "1001". Expected a non-negative integer up to 1000.',
    );
  });

  it('skips the first N configured adapters', () => {
    expect(
      selectConfigOffsetEntries(
        [{ id: 'clawdbot' }, { id: 'chatgpt' }, { id: 'gemini' }],
        1,
      ).map((adapter) => adapter.id),
    ).toEqual(['chatgpt', 'gemini']);
  });

  it('returns all adapters when offset is omitted', () => {
    const adapters = [{ id: 'clawdbot' }, { id: 'chatgpt' }];
    expect(selectConfigOffsetEntries(adapters, undefined)).toEqual(adapters);
  });

  it('skips adapters before --limit', () => {
    expect(
      applyConfigFilters(
        [{ id: 'clawdbot' }, { id: 'chatgpt' }, { id: 'gemini' }],
        { offset: '1', limit: '1' },
      ).map((adapter) => adapter.id),
    ).toEqual(['chatgpt']);
  });

  it('summarizes the visible page with navigation hints', () => {
    expect(formatConfigPageSummary(5, 2, 2, 2, 2)).toBe(
      '(showing 2 of 5 configured adapters; page 2, offset 2, limit 2; previous offset 0, next offset 4)',
    );
    expect(formatConfigPageSummary(2, 0, 4, 2)).toBe(
      '(showing 0 of 2 configured adapters; offset 4, limit 2; previous offset 2)',
    );
  });
});
