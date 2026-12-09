import { describe, expect, it } from 'vitest';
import { formatTrustDenyListEmptyMessage, resolveTrustDenyListLimit } from '../trust.js';

describe('savestate trust deny list empty pages', () => {
  it('keeps the empty-denylist message when there are no entries', () => {
    expect(formatTrustDenyListEmptyMessage(0)).toBe('No patterns on the denylist.');
  });

  it('distinguishes an exhausted offset from an empty denylist', () => {
    expect(formatTrustDenyListEmptyMessage(3, 3)).toBe(
      'No denylist entries on this page (total: 3; offset: 3). ' +
      'Try --offset 0 to open the nearest available page.',
    );
  });

  it('uses the page-size alias when calculating the nearest page', () => {
    const pageSize = resolveTrustDenyListLimit(undefined, '2');
    expect(formatTrustDenyListEmptyMessage(5, 6, pageSize)).toContain(
      'Try --offset 4 to open the nearest available page.',
    );
  });
});
