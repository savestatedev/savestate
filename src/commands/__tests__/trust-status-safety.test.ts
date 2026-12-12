import { describe, expect, it } from 'vitest';
import { formatTrustCriticalBreaches, trustStatusExitCode } from '../trust.js';

describe('savestate trust status safety summary', () => {
  it('shows a safe zero when no critical invariants have breached', () => {
    expect(formatTrustCriticalBreaches(0)).toContain('Critical breaches');
    expect(formatTrustCriticalBreaches(0)).toContain('0');
    expect(formatTrustCriticalBreaches(0)).toContain('SAFE');
  });

  it('shows the breach count when an invariant has failed', () => {
    expect(formatTrustCriticalBreaches(3)).toContain('Critical breaches');
    expect(formatTrustCriticalBreaches(3)).toContain('3');
    expect(formatTrustCriticalBreaches(3)).toContain('ACTION REQUIRED');
  });

  it('returns a failing exit code only when breach monitoring is enabled', () => {
    expect(trustStatusExitCode(0, true)).toBe(0);
    expect(trustStatusExitCode(3, false)).toBe(0);
    expect(trustStatusExitCode(3, true)).toBe(2);
  });
});
