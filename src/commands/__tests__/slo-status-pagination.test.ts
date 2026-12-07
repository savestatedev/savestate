import { describe, expect, it } from 'vitest';
import { formatSloStatusPaginationHint } from '../slo.js';

describe('savestate slo status human pagination', () => {
  it('describes next and previous pages', () => {
    expect(formatSloStatusPaginationHint(7, 2, 2, 2)).toBe(
      'Showing SLO violations 3-4 of 7. Next page: --offset 4 --limit 2. Previous page: --offset 0 --limit 2.',
    );
  });

  it('points an exhausted page to the nearest populated page', () => {
    expect(formatSloStatusPaginationHint(7, 0, 2, 8)).toBe(
      'No SLO violations found at offset 8; rerun with --offset 6 --limit 2.',
    );
  });

  it('does not add pagination guidance without a page size', () => {
    expect(formatSloStatusPaginationHint(1, 1)).toBeUndefined();
    expect(formatSloStatusPaginationHint(0, 0, 2)).toBe('No SLO violations found.');
  });
});
