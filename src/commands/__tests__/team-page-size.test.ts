import { describe, expect, it } from 'vitest';
import {
  applyTeamAuditFilters,
  applyTeamMembersFilters,
  applyTeamStatusFilters,
  validateTeamMembersOptions,
  validateTeamStatusOptions,
} from '../team.js';

describe('team --page-size', () => {
  it('uses page-size as the limit for members, status, and audit output', () => {
    expect(applyTeamMembersFilters(['a', 'b', 'c'], { pageSize: '2' })).toEqual(['a', 'b']);
    expect(applyTeamStatusFilters(['a', 'b', 'c'], { offset: '1', pageSize: '1' })).toEqual(['b']);
    expect(applyTeamAuditFilters(['a', 'b', 'c'], { pageSize: '2' })).toEqual(['a', 'b']);
  });

  it('rejects ambiguous limit options before validation or requests', () => {
    expect(() => validateTeamMembersOptions({ limit: '2', pageSize: '2' })).toThrow(
      'Cannot use --limit with --page-size; choose one limit option.',
    );
    expect(() => validateTeamStatusOptions({ limit: '2', pageSize: '2' })).toThrow(
      'Cannot use --limit with --page-size; choose one limit option.',
    );
    expect(() => applyTeamAuditFilters(['a'], { limit: '1', pageSize: '1' })).toThrow(
      'Cannot use --limit with --page-size; choose one limit option.',
    );
  });

  it('reports invalid page-size values with the flag that was used', () => {
    expect(() => validateTeamMembersOptions({ pageSize: 'nope' })).toThrow(
      'Invalid --page-size value "nope".',
    );
    expect(() => validateTeamStatusOptions({ pageSize: '0' })).toThrow(
      'Invalid --page-size value "0".',
    );
  });
});
