import { describe, expect, it } from 'vitest';
import { coerceConfigSetValue, formatConfigSetDisplayValue, parseConfigSet, parseConfigSets } from '../config.js';

describe('savestate config --set', () => {
  it('defaults to undefined', () => {
    expect(parseConfigSet(undefined)).toBeUndefined();
  });

  it('accepts a non-empty key=value pair', () => {
    expect(parseConfigSet('storage.type=s3')).toEqual({ path: 'storage.type', value: 's3' });
    expect(parseConfigSet('defaultAdapter=claude-code')).toEqual({
      path: 'defaultAdapter',
      value: 'claude-code',
    });
    expect(parseConfigSet(' storage.type = s3 ')).toEqual({ path: 'storage.type', value: 's3' });
  });

  it('parses repeated assignments in order', () => {
    expect(parseConfigSets(['storage.type=s3', 'defaultAdapter=claude-code'])).toEqual([
      { path: 'storage.type', value: 's3' },
      { path: 'defaultAdapter', value: 'claude-code' },
    ]);
  });

  it.each(['', ' ', '=', 'storage.type=', '=s3', 'storage.type', 'storage.type = '])(
    'rejects invalid value %s',
    (value) => {
      expect(() => parseConfigSet(value)).toThrow(
        `Invalid --set value "${value}". Expected a non-empty key=value pair.`,
      );
    },
  );

  it.each(['__proto__.polluted=true', 'constructor.prototype.polluted=true', 'storage.prototype.value=1'])(
    'rejects prototype-pollution path %s',
    (value) => {
      const path = value.slice(0, value.indexOf('='));
      expect(() => parseConfigSet(value)).toThrow(
        `Invalid --set path "${path}". Path cannot contain reserved object keys.`,
      );
    },
  );

  it('redacts credential values in interactive confirmations', () => {
    expect(formatConfigSetDisplayValue('storage.options.apiKey', 'ss_live_secret')).toBe('[redacted]');
    expect(formatConfigSetDisplayValue('mcp.auth.token', 'bearer-secret')).toBe('[redacted]');
    expect(formatConfigSetDisplayValue('storage.type', 'local')).toBe('local');
  });

  it.each([
    ['true', true],
    ['false', false],
    ['null', null],
    ['0.9', 0.9],
    ['-12.5', -12.5],
    ['.75', 0.75],
    ['1e-3', 0.001],
    ['2E4', 20000],
    ['s3', 's3'],
    ['NaN', 'NaN'],
    ['Infinity', 'Infinity'],
    ['1e9999', '1e9999'],
    ['9007199254740993', '9007199254740993'],
  ])('coerces scalar value %s safely', (value, expected) => {
    expect(coerceConfigSetValue(value)).toBe(expected);
  });
});
