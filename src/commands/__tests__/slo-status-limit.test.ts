import { describe, expect, it } from 'vitest';
import { formatSloStatusJson, parseSloStatusLimit, selectSloStatusViolations } from '../slo.js';

describe('savestate slo status --limit', () => {
  it('defaults to undefined', () => {
    expect(parseSloStatusLimit(undefined)).toBeUndefined();
  });

  it('accepts positive integers', () => {
    expect(parseSloStatusLimit('12')).toBe(12);
  });

  it.each(['', '-1', '1.5', '1e2', '0x10', 'nope'])('rejects invalid value %s', (value) => {
    expect(() => parseSloStatusLimit(value)).toThrow(
      `Invalid --limit value "${value}". Expected a positive integer up to 1000.`,
    );
  });

  it('rejects values above the bounded result count', () => {
    expect(parseSloStatusLimit('1000')).toBe(1000);
    expect(() => parseSloStatusLimit('1001')).toThrow(
      'Invalid --limit value "1001". Expected a positive integer up to 1000.',
    );
  });

  it('keeps the first N status violations', () => {
    expect(
      selectSloStatusViolations(
        [{ id: 'freshness' }, { id: 'relevance' }, { id: 'recall' }],
        2,
      ).map((violation) => violation.id),
    ).toEqual(['freshness', 'relevance']);
  });

  it('returns all violations when --limit is omitted', () => {
    const violations = [{ id: 'freshness' }, { id: 'relevance' }];
    expect(selectSloStatusViolations(violations, undefined)).toEqual(violations);
  });

  it('reports the selected JSON violation page separately from the total', () => {
    const compliance = {
      slo_config: { enabled: true },
      namespace_key: 'default:default:default',
      is_compliant: false,
      evaluated_at: '2026-12-06T00:00:00.000Z',
      freshness_compliance_percent: 80,
      relevance_compliance_percent: 90,
      recall_compliance_percent: 95,
      cross_session_success_percent: 100,
      failure_count: 2,
      violations: [
        { slo_type: 'freshness', actual_value: 80, required_value: 95, severity: 'warning', description: 'freshness below target' },
        { slo_type: 'relevance', actual_value: 20, required_value: 30, severity: 'critical', description: 'relevance below target' },
        { slo_type: 'recall', actual_value: 70, required_value: 95, severity: 'warning', description: 'recall below target' },
      ],
    } as never;

    expect(JSON.parse(formatSloStatusJson(compliance, 1, 1))).toMatchObject({
      violations: 3,
      violationDetails: [{
        sloType: 'relevance',
        actual: 20,
        required: 30,
        severity: 'critical',
        description: 'relevance below target',
      }],
      shownViolations: 1,
      offset: 1,
      limit: 1,
      page: 2,
      pageSize: 1,
      totalPages: 3,
      remaining: 1,
      hasPrevious: true,
      previousOffset: 0,
      hasMore: true,
      nextOffset: 2,
      guidance: { action: 'next', offset: 2, page: 3 },
    });
  });

  it('includes only the selected violation details in JSON', () => {
    const compliance = {
      slo_config: { enabled: true },
      namespace_key: 'default:default:default',
      is_compliant: false,
      evaluated_at: '2026-12-06T00:00:00.000Z',
      freshness_compliance_percent: 80,
      relevance_compliance_percent: 90,
      recall_compliance_percent: 95,
      cross_session_success_percent: 100,
      failure_count: 2,
      violations: [
        { slo_type: 'freshness', actual_value: 80, required_value: 95, severity: 'warning', description: 'freshness below target' },
        { slo_type: 'relevance', actual_value: 20, required_value: 30, severity: 'critical', description: 'relevance below target' },
      ],
    } as never;

    expect(JSON.parse(formatSloStatusJson(compliance, 1))).toMatchObject({
      violationDetails: [{
        sloType: 'freshness',
        actual: 80,
        required: 95,
        severity: 'warning',
        description: 'freshness below target',
      }],
      shownViolations: 1,
    });
  });

  it('suggests the nearest populated offset for an exhausted page', () => {
    const compliance = {
      slo_config: { enabled: true },
      namespace_key: 'default:default:default',
      is_compliant: false,
      evaluated_at: '2026-12-06T00:00:00.000Z',
      freshness_compliance_percent: 80,
      relevance_compliance_percent: 90,
      recall_compliance_percent: 95,
      cross_session_success_percent: 100,
      failure_count: 2,
      violations: [
        { slo_type: 'freshness', actual_value: 80, required_value: 95, severity: 'warning', description: 'freshness below target' },
        { slo_type: 'relevance', actual_value: 20, required_value: 30, severity: 'critical', description: 'relevance below target' },
        { slo_type: 'recall', actual_value: 70, required_value: 95, severity: 'warning', description: 'recall below target' },
      ],
    } as never;

    expect(JSON.parse(formatSloStatusJson(compliance, 2, 8))).toMatchObject({
      shownViolations: 0,
      emptyReason: 'page',
      suggestedOffset: 2,
      hasMore: false,
      nextOffset: null,
      guidance: { action: 'retry', offset: 2, page: 2 },
    });
  });

  it('does not advertise navigation for an empty collection at a stale offset', () => {
    const compliance = {
      slo_config: { enabled: true },
      namespace_key: 'default:default:default',
      is_compliant: true,
      evaluated_at: '2026-12-06T00:00:00.000Z',
      freshness_compliance_percent: 100,
      relevance_compliance_percent: 100,
      recall_compliance_percent: 100,
      cross_session_success_percent: 100,
      failure_count: 0,
      violations: [],
    } as never;

    expect(JSON.parse(formatSloStatusJson(compliance, 2, 8))).toMatchObject({
      emptyReason: 'collection',
      hasPrevious: false,
      previousOffset: null,
      guidance: { action: 'none', offset: null, page: null },
    });
  });
});
