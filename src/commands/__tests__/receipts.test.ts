import { describe, expect, it } from 'vitest';
import { calculateReceiptBytePercentages, countReceiptBackends, countReceiptResources, countReceiptVerification, formatReceiptBackendBytes, formatReceiptBytes, formatReceiptsJson, formatReceiptsMissingJson, formatReceiptsText, parseReceiptFilterValue, parseReceiptType, parseReceiptsLimit, parseReceiptsOffset, parseReceiptsPage, resolveReceiptType, resolveReceiptsLimit, resolveReceiptsOffset, selectReceipts, sumReceiptBytes, sumReceiptBytesByBackend, validateReceiptOrdering } from '../receipts.js';

describe('receipts command', () => {
  it('defaults to the latest 100 receipts', () => {
    expect(parseReceiptsLimit(undefined)).toBe(100);
  });

  it('accepts bounded positive limits', () => {
    expect(parseReceiptsLimit('25')).toBe(25);
    expect(parseReceiptsLimit('1000')).toBe(1000);
  });

  it('accepts the readable page-size alias and rejects ambiguous paging', () => {
    expect(resolveReceiptsLimit(undefined, '25')).toBe(25);
    expect(() => resolveReceiptsLimit('10', '25')).toThrow(/either --limit or --page-size/);
  });

  it('rejects invalid limits', () => {
    expect(() => parseReceiptsLimit('0')).toThrow(/positive integer/);
    expect(() => parseReceiptsLimit('1001')).toThrow(/up to 1000/);
    expect(() => parseReceiptsLimit('1.5')).toThrow(/positive integer/);
  });

  it('names the page-size alias in validation errors', () => {
    expect(() => resolveReceiptsLimit(undefined, 'many')).toThrow(
      'Invalid --page-size value "many". Expected a positive integer up to 1000.',
    );
  });

  it('defaults and accepts offsets', () => {
    expect(parseReceiptsOffset(undefined)).toBe(0);
    expect(parseReceiptsOffset('25')).toBe(25);
  });

  it('rejects invalid offsets', () => {
    expect(() => parseReceiptsOffset('-1')).toThrow(/non-negative integer/);
    expect(() => parseReceiptsOffset('1.5')).toThrow(/non-negative integer/);
    expect(parseReceiptsOffset('1000')).toBe(1000);
    expect(() => parseReceiptsOffset('1001')).toThrow(/up to 1000/);
  });

  it('preserves date filters in pagination guidance', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 2, 0, 1, '--limit', 'offset', undefined, false, false, undefined, '2026-01-01', '2026-01-31'))
      .toContain('--since 2026-01-01 --until 2026-01-31');
  });

  it('labels the default newest-first ordering in human output', () => {
    expect(formatReceiptsText([{}] as never[], 1, 0, 10)).toContain('[newest first]');
  });

  it('labels oldest-first ordering in human output', () => {
    expect(formatReceiptsText([{}] as never[], 1, 0, 10, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, true))
      .toContain('[oldest first]');
  });

  it('includes active filters when an out-of-range page is empty', () => {
    expect(formatReceiptsText([], 2, 2, 2, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, false, '--oldest-first', 'r2'))
      .toContain('No save receipts found at offset 2 [newest first] (backend: r2).');
  });

  it('keeps the selected ordering visible for an out-of-range page', () => {
    expect(formatReceiptsText([], 2, 2, 2, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, true))
      .toContain('No save receipts found at offset 2 [oldest first].');
  });

  it('accepts supported resource types and rejects unknown filters', () => {
    expect(parseReceiptType('memory')).toBe('memory');
    expect(parseReceiptType(' MEMORY ')).toBe('memory');
    expect(parseReceiptType(undefined)).toBeUndefined();
    expect(() => parseReceiptType('other')).toThrow(/snapshot, memory, or checkpoint/);
  });

  it('resolves the resource-type alias and rejects ambiguous filters', () => {
    expect(resolveReceiptType(undefined, 'checkpoint')).toBe('checkpoint');
    expect(() => resolveReceiptType('memory', 'checkpoint')).toThrow(/--type and --resource-type/);
  });

  it('names the resource-type alias in validation errors', () => {
    expect(() => resolveReceiptType(undefined, 'other')).toThrow(
      'Invalid --resource-type value "other". Expected snapshot, memory, or checkpoint.',
    );
  });

  it('formats human-readable byte counts without changing raw JSON values', () => {
    expect(formatReceiptBytes(1023)).toBe('1023 B');
    expect(formatReceiptBytes(1024)).toBe('1 KiB');
    expect(formatReceiptBytes(1536)).toBe('1.5 KiB');
    expect(formatReceiptBytes(1024 ** 2)).toBe('1 MiB');
  });

  it('exposes the bounded pagination ceiling in JSON output', () => {
    const output = JSON.parse(formatReceiptsJson([], 0, 0, 10));
    expect(output).toMatchObject({ initialized: true, maxOffset: 1000 });
    expect(output.pageSize).toBe(10);
    expect(output.lastPage).toBeNull();
    expect(output.lastPageOffset).toBeNull();
  });

  it('distinguishes a missing receipt ID from an empty receipt collection', () => {
    const output = JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, undefined, false, false, false, undefined, undefined, true, 0, undefined, undefined, false, undefined, {}, [], 'missing-receipt'));
    expect(output).toMatchObject({ emptyReason: 'receipt', receiptId: 'missing-receipt' });
  });

  it('distinguishes an unmatched receipt filter from an empty collection', () => {
    const output = JSON.parse(formatReceiptsJson([], 0, 0, 10, 'memory'));
    expect(output).toMatchObject({ emptyReason: 'filter', type: 'memory', receiptId: null });
  });

  it('returns a page-compatible JSON result before initialization', () => {
    const parsed = JSON.parse(formatReceiptsMissingJson(25, 25, false, 'memory', 'memory-1', 'local', '2026-01-01', undefined, true, true));
    expect(parsed).toMatchObject({
      initialized: false,
      found: false,
      contentIncluded: false,
      emptyReason: 'filter',
      total: 0,
      shown: 0,
      offset: 25,
      limit: 25,
      pageSize: 25,
      page: 2,
      filters: {
        type: 'memory',
        resource: 'memory-1',
        backend: 'local',
        since: '2026-01-01',
        verified: true,
      },
      oldestFirst: true,
    });
    expect(parsed.receipts).toBeUndefined();
  });

  it('preserves a missing receipt ID reason before initialization', () => {
    const parsed = JSON.parse(formatReceiptsMissingJson(
      25, 0, true, undefined, undefined, undefined, undefined, undefined, false, false, false, 'missing-receipt',
    ));
    expect(parsed).toMatchObject({ initialized: false, emptyReason: 'receipt', receiptId: 'missing-receipt' });
  });

  it('exposes the exact final page for receipt collection navigation', () => {
    const output = JSON.parse(formatReceiptsJson([{}] as never[], 21, 0, 10));
    expect(output).toMatchObject({ totalPages: 3, lastPage: 3, lastPageOffset: 20 });
  });

  it('caps JSON navigation at the supported offset ceiling', () => {
    const output = JSON.parse(formatReceiptsJson([{}] as never[], 5000, 1000, 100));
    expect(output).toMatchObject({
      totalPages: 11,
      lastPage: 11,
      lastPageOffset: 1000,
      hasMore: false,
      isLastPage: true,
      nextOffset: null,
      nextPage: null,
    });
  });

  it('caps stale-page recovery at the supported offset ceiling', () => {
    const output = JSON.parse(formatReceiptsJson([], 5000, 0, 100));
    expect(output).toMatchObject({ suggestedOffset: 1000, guidance: { action: 'retry', offset: 1000, page: 11 } });
  });

  it('does not print an unreachable next page for uneven page sizes', () => {
    const output = formatReceiptsText([{}] as never[], 5000, 896, 128);
    expect(output).not.toContain('Next page:');
  });

  it('caps human next-page guidance for non-aligned offsets', () => {
    const output = formatReceiptsText(Array.from({ length: 100 }, () => ({})) as never[], 5000, 950, 100);
    expect(output).toContain('Next page: savestate receipts --limit 100 --offset 1000');
    expect(output).not.toContain('--offset 1050');
  });

  it('does not retry an already exhausted page at the offset ceiling', () => {
    const output = JSON.parse(formatReceiptsJson([], 5000, 1000, 100));
    expect(output).toMatchObject({
      suggestedOffset: 1000,
      guidance: { action: 'previous', offset: 900, page: 10 },
    });
  });

  it('keeps bounded guidance aligned with page offsets for uneven page sizes', () => {
    const output = JSON.parse(formatReceiptsJson([], 5000, 0, 128));
    expect(output).toMatchObject({
      suggestedOffset: 896,
      guidance: { action: 'retry', offset: 896, page: 8 },
      totalPages: 8,
      lastPage: 8,
      lastPageOffset: 896,
    });
  });

  it('labels receipt ordering for machine-readable clients', () => {
    expect(JSON.parse(formatReceiptsJson([{}] as never[], 1, 0, 10)).order).toBe('newest-first');
    expect(JSON.parse(formatReceiptsJson([{}] as never[], 1, 0, 10, undefined, undefined, false, false, false, undefined, undefined, true, undefined, undefined, undefined, true)).order)
      .toBe('oldest-first');
  });

  it('trims receipt identifiers and rejects blank filters', () => {
    expect(parseReceiptFilterValue('  memory-1  ', '--resource')).toBe('memory-1');
    expect(parseReceiptFilterValue('  r2  ', '--backend')).toBe('r2');
    expect(() => parseReceiptFilterValue('   ', '--resource')).toThrow(/non-empty value/);
    expect(() => parseReceiptFilterValue('\t', '--backend')).toThrow(/non-empty value/);
  });

  it('filters receipts before applying newest-first pagination', () => {
    const receipts = [
      { receipt_id: 'snapshot-1', resource_type: 'snapshot' },
      { receipt_id: 'memory-1', resource_type: 'memory' },
      { receipt_id: 'memory-2', resource_type: 'memory' },
    ] as never[];
    expect(selectReceipts(receipts, 1, 0, 'memory').map((receipt) => receipt.receipt_id)).toEqual(['memory-2']);
    expect(selectReceipts(receipts, 1, 1, 'memory').map((receipt) => receipt.receipt_id)).toEqual(['memory-1']);
  });

  it('filters by unique receipt ID before applying pagination', () => {
    const receipts = [
      { receipt_id: 'receipt-1', resource_id: 'memory-1' },
      { receipt_id: 'receipt-2', resource_id: 'memory-1' },
    ] as never[];
    expect(selectReceipts(receipts, 10, 0, undefined, false, false, undefined, false, undefined, 'receipt-1').map((receipt) => receipt.receipt_id))
      .toEqual(['receipt-1']);
  });

  it('exposes the receipt ID filter in JSON metadata', () => {
    const output = JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, undefined, false, false, false, undefined, undefined, undefined, 0, undefined, undefined, false, undefined, {}, [], 'receipt-1'));
    expect(output).toMatchObject({ receiptId: 'receipt-1', filters: { receiptId: 'receipt-1' } });
  });

  it('supports oldest-first pagination', () => {
    const receipts = [
      { receipt_id: 'oldest' },
      { receipt_id: 'middle' },
      { receipt_id: 'newest' },
    ] as never[];
    expect(selectReceipts(receipts, 2, 0, undefined, false, false, undefined, true).map((receipt) => receipt.receipt_id))
      .toEqual(['oldest', 'middle']);
    expect(selectReceipts(receipts, 2, 1, undefined, false, false, undefined, true).map((receipt) => receipt.receipt_id))
      .toEqual(['middle', 'newest']);
  });

  it('treats reverse as the oldest-first alias', () => {
    const receipts = [
      { receipt_id: 'oldest' },
      { receipt_id: 'newest' },
    ] as never[];
    expect(selectReceipts(receipts, 2, 0, undefined, false, false, undefined, true).map((receipt) => receipt.receipt_id))
      .toEqual(['oldest', 'newest']);
  });

  it('rejects contradictory receipt ordering flags', () => {
    expect(() => validateReceiptOrdering(true, true)).toThrow(
      'Cannot use --oldest-first and --reverse together; choose one ordering flag.',
    );
    expect(() => validateReceiptOrdering(true, false)).not.toThrow();
    expect(() => validateReceiptOrdering(false, true)).not.toThrow();
  });

  it('counts resource types for machine-readable summaries', () => {
    const receipts = [
      { resource_type: 'snapshot' },
      { resource_type: 'memory' },
      { resource_type: 'memory' },
      { resource_type: 'checkpoint' },
    ] as never[];
    expect(countReceiptResources(receipts)).toEqual({ snapshot: 1, memory: 2, checkpoint: 1 });
  });

  it('counts storage backends for machine-readable summaries', () => {
    const receipts = [
      { storage_backend: 'local' },
      { storage_backend: 'r2' },
      { storage_backend: 'local' },
    ] as never[];
    expect(countReceiptBackends(receipts)).toEqual({ local: 2, r2: 1 });
    expect(JSON.parse(formatReceiptsJson(receipts, 3, 0, 10)).backendCounts).toEqual({ local: 2, r2: 1 });
  });

  it('derives verification metrics when collection metadata is omitted', () => {
    const receipts = [{ verified: true }, { verified: false }, { verified: true }] as never[];
    expect(countReceiptVerification(receipts)).toEqual({ verified: 2, unverified: 1 });
    expect(JSON.parse(formatReceiptsJson(receipts, receipts.length, 0, 10))).toMatchObject({
      verification: { verified: 2, unverified: 1 },
      verifiedPercentage: 66.66666666666666,
    });
  });

  it('reports resource counts for the visible JSON page', () => {
    const receipts = [
      { resource_type: 'memory' },
      { resource_type: 'snapshot' },
    ] as never[];
    const output = JSON.parse(formatReceiptsJson(
      [receipts[0]], 2, 0, 1, undefined, { verified: 0, unverified: 2 }, false, false, false,
      countReceiptResources(receipts),
    ));
    expect(output.resourceCounts).toEqual({ snapshot: 1, memory: 1, checkpoint: 0 });
    expect(output.shownResourceCounts).toEqual({ snapshot: 0, memory: 1, checkpoint: 0 });
  });

  it('sorts backend counts for deterministic JSON output', () => {
    const receipts = [
      { storage_backend: 'zeta' },
      { storage_backend: 'local' },
      { storage_backend: 'cloud' },
    ] as never[];
    expect(Object.keys(countReceiptBackends(receipts))).toEqual(['cloud', 'local', 'zeta']);
  });

  it('reports backend counts for the visible JSON page', () => {
    const receipts = [
      { storage_backend: 'r2' },
      { storage_backend: 'local' },
    ] as never[];
    const output = JSON.parse(formatReceiptsJson(
      [receipts[0]], 2, 0, 1, undefined, { verified: 0, unverified: 2 }, false, false, false,
      undefined, undefined, undefined, true, undefined, undefined, undefined, undefined,
      countReceiptBackends(receipts), receipts,
    ));
    expect(output.backendCounts).toEqual({ local: 1, r2: 1 });
    expect(output.shownBackendCounts).toEqual({ r2: 1 });
  });

  it('reports encrypted bytes by backend for the collection and visible page', () => {
    const receipts = [
      { storage_backend: 'r2', size: 150 },
      { storage_backend: 'local', size: 25 },
      { storage_backend: 'r2', size: 50 },
    ] as never[];
    expect(sumReceiptBytesByBackend(receipts)).toEqual({ local: 25, r2: 200 });
    const output = JSON.parse(formatReceiptsJson(
      [receipts[0]], 3, 0, 1, undefined, { verified: 0, unverified: 3 }, false, false, false,
      undefined, undefined, undefined, true, undefined, undefined, undefined, undefined,
      countReceiptBackends(receipts), receipts,
    ));
    expect(output.backendBytes).toEqual({ local: 25, r2: 200 });
    expect(output.shownBackendBytes).toEqual({ r2: 150 });
    expect(output.backendBytePercentages).toEqual({ local: 11.11111111111111, r2: 88.88888888888889 });
    expect(output.shownBackendBytePercentages).toEqual({ r2: 100 });
  });

  it('keeps backend byte percentages deterministic when there are no bytes', () => {
    expect(calculateReceiptBytePercentages({ local: 0, r2: 0 }, 0)).toEqual({ local: 0, r2: 0 });
  });

  it('formats backend byte totals with collection shares for human output', () => {
    expect(formatReceiptBackendBytes({ local: 25, r2: 200 }, 225))
      .toBe('local 25 B (11.1%), r2 200 B (88.9%)');
  });

  it('summarizes storage backends in human-readable output', () => {
    const receipts = [
      { storage_backend: 'r2' },
      { storage_backend: 'local' },
      { storage_backend: 'r2' },
    ] as never[];
    expect(formatReceiptsText(
      [receipts[0]], 3, 0, 1, '--limit', 'offset', undefined, false, false, undefined,
      undefined, undefined, false, '--oldest-first', undefined, undefined, undefined, 0,
      countReceiptBackends(receipts),
    )).toContain('[backends: local 1, r2 2]');
  });

  it('includes the verified share in human-readable summaries', () => {
    const receipts = [
      { verified: true },
      { verified: false },
      { verified: true },
    ] as never[];
    expect(formatReceiptsText(
      [receipts[0]], 3, 0, 1, '--limit', 'offset', undefined, false, false, undefined,
      undefined, undefined, false, '--oldest-first', undefined, undefined,
      { verified: 2, unverified: 1 },
    )).toContain('[verified share: 66.7%]');
  });

  it('summarizes encrypted bytes by backend in human-readable output', () => {
    const receipts = [
      { storage_backend: 'r2', size: 150 },
      { storage_backend: 'local', size: 25 },
      { storage_backend: 'r2', size: 50 },
    ] as never[];
    expect(formatReceiptsText(
      [receipts[0]], 3, 0, 1, '--limit', 'offset', undefined, false, false, undefined,
      undefined, undefined, false, '--oldest-first', undefined, undefined, undefined, 225,
      countReceiptBackends(receipts), sumReceiptBytesByBackend(receipts),
    )).toContain('[backend bytes: local 25 B (11.1%), r2 200 B (88.9%)]');
  });

  it('summarizes encrypted bytes by backend for the visible page', () => {
    const receipts = [
      { storage_backend: 'r2', size: 150 },
      { storage_backend: 'local', size: 25 },
      { storage_backend: 'r2', size: 50 },
    ] as never[];
    expect(formatReceiptsText(
      [receipts[0]], 3, 0, 1, '--limit', 'offset', undefined, false, false, undefined,
      undefined, undefined, false, '--oldest-first', undefined, undefined, undefined, 225,
      countReceiptBackends(receipts), sumReceiptBytesByBackend(receipts),
      sumReceiptBytesByBackend([receipts[0]]),
    )).toContain('[shown backend bytes: r2 150 B (100%)]');
  });

  it('filters to verified receipts before applying newest-first pagination', () => {
    const receipts = [
      { receipt_id: 'unverified', verified: false },
      { receipt_id: 'verified-1', verified: true },
      { receipt_id: 'verified-2', verified: true },
    ] as never[];
    expect(selectReceipts(receipts, 1, 0, undefined, true).map((receipt) => receipt.receipt_id)).toEqual(['verified-2']);
    expect(selectReceipts(receipts, 1, 1, undefined, true).map((receipt) => receipt.receipt_id)).toEqual(['verified-1']);
  });

  it('filters to unverified receipts before applying newest-first pagination', () => {
    const receipts = [
      { receipt_id: 'unverified-1', verified: false },
      { receipt_id: 'verified', verified: true },
      { receipt_id: 'unverified-2', verified: false },
    ] as never[];
    expect(selectReceipts(receipts, 1, 0, undefined, false, true).map((receipt) => receipt.receipt_id)).toEqual(['unverified-2']);
    expect(selectReceipts(receipts, 1, 1, undefined, false, true).map((receipt) => receipt.receipt_id)).toEqual(['unverified-1']);
  });

  it('filters receipts to one resource before applying newest-first pagination', () => {
    const receipts = [
      { receipt_id: 'memory-old', resource_id: 'memory-a' },
      { receipt_id: 'other', resource_id: 'memory-b' },
      { receipt_id: 'memory-new', resource_id: 'memory-a' },
    ] as never[];
    expect(selectReceipts(receipts, 1, 0, undefined, false, false, 'memory-a').map((receipt) => receipt.receipt_id))
      .toEqual(['memory-new']);
    expect(selectReceipts(receipts, 1, 1, undefined, false, false, 'memory-a').map((receipt) => receipt.receipt_id))
      .toEqual(['memory-old']);
  });

  it('filters receipts to one storage backend before applying newest-first pagination', () => {
    const receipts = [
      { receipt_id: 'local-old', storage_backend: 'local' },
      { receipt_id: 'cloud', storage_backend: 'r2' },
      { receipt_id: 'local-new', storage_backend: 'local' },
    ] as never[];
    expect(selectReceipts(receipts, 1, 0, undefined, false, false, undefined, false, 'local').map((receipt) => receipt.receipt_id))
      .toEqual(['local-new']);
    expect(selectReceipts(receipts, 1, 1, undefined, false, false, undefined, false, 'local').map((receipt) => receipt.receipt_id))
      .toEqual(['local-old']);
  });

  it('resolves 1-based pages and rejects ambiguous or invalid paging', () => {
    expect(resolveReceiptsOffset(undefined, '3', 25)).toBe(50);
    expect(resolveReceiptsOffset(undefined, '1001', 1)).toBe(1000);
    expect(() => resolveReceiptsOffset('25', '2', 25)).toThrow(/either --offset or --page/);
    expect(() => resolveReceiptsOffset(undefined, '0', 25)).toThrow(/positive integer/);
    expect(() => resolveReceiptsOffset(undefined, '42', 25)).toThrow(/maximum supported offset of 1000/);
    expect(() => resolveReceiptsOffset(undefined, '1002', 1)).toThrow(/maximum supported offset of 1000/);
  });

  it('reports page-specific validation errors', () => {
    expect(() => parseReceiptsPage('-1')).toThrow('Invalid --page value "-1"');
    expect(() => parseReceiptsPage('1.5')).toThrow('Invalid --page value "1.5"');
  });

  it('shows human-readable page navigation', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 3, 1, 1)).toContain('Save receipts (1 of 3, page 2/3)');
    expect(formatReceiptsText(receipts, 3, 1, 1)).toContain(
      'Next page: savestate receipts --limit 1 --offset 2',
    );
    expect(formatReceiptsText(receipts, 3, 1, 1)).toContain(
      'Previous page: savestate receipts --limit 1 --offset 0',
    );
  });

  it('summarizes resource types shown on the current page', () => {
    const receipts = [
      { resource_type: 'memory' },
      { resource_type: 'snapshot' },
      { resource_type: 'memory' },
    ] as never[];
    expect(formatReceiptsText(receipts, 3, 0, 10)).toContain(
      '[resources: snapshot 1, memory 2, checkpoint 0]',
    );
  });

  it('summarizes verification status for the filtered collection', () => {
    const receipts = [
      { resource_type: 'memory', verified: true },
      { resource_type: 'snapshot', verified: false },
    ] as never[];
    expect(formatReceiptsText(
      [receipts[0]], 2, 0, 10, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined,
      false, '--oldest-first', undefined, undefined, countReceiptVerification(receipts),
    )).toContain('[verification: verified 1, unverified 1]');
  });

  it('summarizes encrypted bytes for the visible page and filtered collection', () => {
    const receipts = [
      { resource_type: 'memory', verified: true, size: 120 },
      { resource_type: 'snapshot', verified: false, size: 880 },
    ] as never[];
    expect(sumReceiptBytes(receipts)).toBe(1000);
    expect(formatReceiptsText(
      [receipts[0]], 2, 0, 10, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined,
      false, '--oldest-first', undefined, undefined, countReceiptVerification(receipts), sumReceiptBytes(receipts),
    )).toContain('[bytes: shown 120 B, total 1000 B, average 120 B, total average 500 B]');
  });

  it('includes the collection average when the visible page is complete', () => {
    const receipts = [{ resource_type: 'memory', size: 120 }] as never[];
    expect(formatReceiptsText(receipts, 1, 0, 10)).toContain(
      '[bytes: shown 120 B, total 120 B, average 120 B, total average 120 B]',
    );
  });

  it('uses the safe byte summation when JSON totals are omitted', () => {
    const receipts = [{ resource_type: 'memory', size: 120 }, { resource_type: 'snapshot', size: Number.NaN }] as never[];
    expect(JSON.parse(formatReceiptsJson(receipts, 2, 0, 10))).toMatchObject({
      shownBytes: 120,
      totalBytes: 120,
      averageTotalBytes: 60,
      byteSummary: { total: '120 B', averageTotal: '60 B' },
    });
  });

  it('explains active filters when the matching collection is empty', () => {
    const output = formatReceiptsText([], 0, 0, 10, '--limit', 'offset', 'memory', false, false, undefined, '2026-01-01', '2026-01-31', false, '--oldest-first', 'r2');
    expect(output).toBe('No save receipts found (type: memory, backend: r2, since: 2026-01-01, until: 2026-01-31).');
  });

  it('preserves the page-size alias in human navigation', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 3, 1, 1, '--page-size')).toContain(
      'Next page: savestate receipts --page-size 1 --offset 2',
    );
  });

  it('preserves the reverse alias in human navigation', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 2, 0, 1, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, true, '--reverse'))
      .toContain('Next page: savestate receipts --limit 1 --offset 1 --reverse');
  });

  it('reports filtered totals in human output', () => {
    const receipts = [{ receipt_id: 'memory-1' }] as never[];
    expect(formatReceiptsText(receipts, 1, 0, 10, '--limit', 'offset', 'memory')).toContain(
      'Save receipts (1 of 1, page 1/1) [type: memory]',
    );
  });

  it('labels date filters in human output', () => {
    const receipts = [{ receipt_id: 'receipt-1' }] as never[];
    expect(formatReceiptsText(receipts, 1, 0, 10, '--limit', 'offset', undefined, false, false, undefined, '2026-01-01', '2026-01-31')).toContain(
      '[since: 2026-01-01] [until: 2026-01-31]',
    );
  });

  it('labels backend filters and preserves them in navigation', () => {
    const receipts = [{ receipt_id: 'receipt-1' }] as never[];
    const output = formatReceiptsText(receipts, 2, 0, 1, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, false, '--oldest-first', 'r2');
    expect(output).toContain('[backend: r2]');
    expect(output).toContain('--backend r2');
  });

  it('labels verified-only human output and preserves the filter in navigation', () => {
    const receipts = [{ receipt_id: 'verified-1' }] as never[];
    expect(formatReceiptsText(receipts, 2, 0, 1, '--limit', 'offset', undefined, true)).toContain('[verified]');
    expect(formatReceiptsText(receipts, 2, 0, 1, '--limit', 'offset', undefined, true)).toContain('--verified');
  });

  it('shows both hashes in human-readable receipt output', () => {
    const receipt = {
      saved_at: '2026-01-01T00:00:00.000Z',
      receipt_created_at: '2026-01-01T00:00:01.000Z',
      verified: true,
      resource_type: 'snapshot',
      resource_id: 'snapshot-1',
      size: 42,
      receipt_id: 'receipt-1',
      content_hash: 'a'.repeat(64),
      encrypted_hash: 'b'.repeat(64),
      storage_backend: 'local',
      storage_location: '/backups/snapshot.saf.enc',
    } as never;

    const output = formatReceiptsText([receipt], 1, 0, 10);
    expect(output).toContain('saved:2026-01-01T00:00:00.000Z  created:2026-01-01T00:00:01.000Z');
    expect(output).toContain('receipt:receipt-1');
    expect(output).toContain(`content:${'a'.repeat(64)}  encrypted:${'b'.repeat(64)}`);
    expect(output).toContain('stored:local:/backups/snapshot.saf.enc');
  });

  it('explains when a resource type has no receipts', () => {
    expect(formatReceiptsText([], 0, 0, 10, '--limit', 'offset', 'checkpoint')).toBe(
      'No checkpoint save receipts found.',
    );
  });

  it('names a missing receipt ID in human output', () => {
    expect(formatReceiptsText([], 0, 0, 10, '--limit', 'offset', undefined, false, false, undefined, undefined, undefined, false, '--oldest-first', undefined, { snapshot: 0, memory: 0, checkpoint: 0 }, { verified: 0, unverified: 0 }, 0, {}, {}, {}, 'missing-receipt'))
      .toBe('No save receipt found for receipt ID missing-receipt.');
  });

  it('guides empty human pages to the last available page', () => {
    expect(formatReceiptsText([], 3, 9, 2)).toBe(
      'No save receipts found at offset 9 [newest first]. Try "savestate receipts --limit 2 --offset 2".',
    );
  });

  it('caps human pagination at the supported offset ceiling', () => {
    const output = formatReceiptsText([{ receipt_id: 'r-1000' }] as never[], 5000, 1000, 100);
    expect(output).toContain('Save receipts (1 of 5000, page 11/11)');
    expect(output).not.toContain('Next page:');
  });

  it('caps empty-page recovery at the supported offset ceiling', () => {
    expect(formatReceiptsText([], 5000, 0, 100)).toContain(
      'Try "savestate receipts --limit 100 --offset 1000".',
    );
  });

  it('reports continuation metadata for JSON consumers', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(JSON.parse(formatReceiptsJson(receipts, 3, 1, 1, 'memory'))).toMatchObject({
      found: true, type: 'memory', total: 3, shown: 1, emptyReason: null, offset: 1, limit: 1,
      remaining: 1, hasMore: true, isLastPage: false, nextOffset: 2, nextPage: 3, page: 2, totalPages: 3,
      hasPrevious: true, previousOffset: 0, previousPage: 1, suggestedOffset: null, guidance: { action: 'next', offset: 2, page: 3 },
    });
  });

  it('summarizes resource types across the filtered collection, not just the page', () => {
    const output = formatReceiptsText(
      [{ receipt_id: 'snapshot-2', resource_type: 'snapshot' }] as never[],
      2,
      0,
      1,
      '--limit',
      'offset',
      undefined,
      false,
      false,
      undefined,
      undefined,
      undefined,
      false,
      '--oldest-first',
      undefined,
      { snapshot: 1, memory: 1, checkpoint: 0 },
    );
    expect(output).toContain('[resources: snapshot 1, memory 1, checkpoint 0]');
  });

  it('groups normalized filters for JSON consumers', () => {
    const output = JSON.parse(formatReceiptsJson(
      [{ receipt_id: 'r-1' }] as never[], 1, 0, 10, 'memory',
      { verified: 1, unverified: 0 }, false, true, false, 'memory-a',
      undefined, true, 1, '2026-01-01', '2026-01-31', true, 'r2', {},
    ));
    expect(output.filters).toEqual({
      type: 'memory', resource: 'memory-a', receiptId: null, backend: 'r2',
      since: '2026-01-01', until: '2026-01-31', verified: true, unverified: false,
    });
  });

  it('reports timestamps for the complete matching collection, not just the page', () => {
    const oldest = { saved_at: '2026-01-01T00:00:00.000Z', size: 1 } as never;
    const newest = { saved_at: '2026-01-03T00:00:00.000Z', size: 1 } as never;
    const output = JSON.parse(formatReceiptsJson(
      [newest], 2, 0, 1, undefined, { verified: 0, unverified: 2 }, false, false, false,
      undefined, undefined, true, 2, undefined, undefined, false, undefined, {}, [oldest, newest],
    ));

    expect(output.latestSavedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(output.oldestSavedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('marks oldest-first JSON responses', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, { verified: 0, unverified: 0 }, false, false, false, undefined, undefined, true, 0, undefined, undefined, true)))
      .toMatchObject({ oldestFirst: true });
  });

  it('identifies an unfiltered JSON response explicitly', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10))).toMatchObject({
      type: null, verification: { verified: 0, unverified: 0 }, resourceCounts: { snapshot: 0, memory: 0, checkpoint: 0 },
    });
  });

  it('reports resource totals for the complete matching collection', () => {
    const receipts = [{ resource_type: 'memory' }, { resource_type: 'snapshot' }] as never[];
    expect(JSON.parse(formatReceiptsJson([receipts[0]], 2, 0, 1, undefined, { verified: 0, unverified: 2 }, false, false, false, countReceiptResources(receipts))))
      .toMatchObject({ resourceCounts: { snapshot: 1, memory: 1, checkpoint: 0 } });
  });

  it('reports the saved-at range for the matching collection', () => {
    const receipts = [
      { resource_type: 'memory', saved_at: '2026-01-02T00:00:00.000Z' },
      { resource_type: 'snapshot', saved_at: '2026-01-05T00:00:00.000Z' },
    ] as never[];
    expect(JSON.parse(formatReceiptsJson(receipts, 2, 0, 10, undefined, { verified: 0, unverified: 2 }, false, false, false, countReceiptResources(receipts))))
      .toMatchObject({ latestSavedAt: '2026-01-05T00:00:00.000Z', oldestSavedAt: '2026-01-02T00:00:00.000Z' });
  });

  it('reports byte totals for the displayed receipts', () => {
    const receipts = [
      { size: 100, saved_at: '2026-01-02T00:00:00.000Z' },
      { size: 300, saved_at: '2026-01-05T00:00:00.000Z' },
    ] as never[];
    expect(JSON.parse(formatReceiptsJson(receipts, 2, 0, 10))).toMatchObject({
      shownBytes: 400, averageShownBytes: 200, totalBytes: 400, averageTotalBytes: 200,
      byteSummary: { shown: '400 B', averageShown: '200 B', total: '400 B', averageTotal: '200 B' },
    });
  });

  it('shows the remaining receipt count in human-readable page summaries', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 3, 1, 1)).toContain('[remaining: 1]');
    expect(formatReceiptsText(receipts, 3, 2, 1)).toContain('[remaining: 0]');
  });

  it('includes display-ready byte summaries without replacing exact JSON totals', () => {
    const receipts = [
      { storage_backend: 'local', size: 1024 },
      { storage_backend: 'r2', size: 1024 ** 2 },
    ] as never[];
    const output = JSON.parse(formatReceiptsJson(receipts, 2, 0, 10));
    expect(output.totalBytes).toBe(1024 + 1024 ** 2);
    expect(output.byteSummary).toEqual({
      shown: '1 MiB', averageShown: '512.5 KiB', total: '1 MiB', averageTotal: '512.5 KiB',
    });
    expect(output.backendByteSummary).toEqual({ local: '1 KiB', r2: '1 MiB' });
    expect(output.shownBackendByteSummary).toEqual({ local: '1 KiB', r2: '1 MiB' });
  });

  it('reports verification percentages for the collection and current page', () => {
    const receipts = [
      { verified: true, size: 100 },
      { verified: false, size: 200 },
      { verified: true, size: 300 },
    ] as never[];
    expect(JSON.parse(formatReceiptsJson([receipts[1]], 3, 1, 1, undefined, { verified: 2, unverified: 1 })))
      .toMatchObject({ verifiedPercentage: 66.66666666666666, shownVerifiedPercentage: 0 });
  });

  it('reports filtered collection bytes separately from a limited page', () => {
    const receipts = [
      { size: 100, saved_at: '2026-01-02T00:00:00.000Z' },
    ] as never[];
    const summary = JSON.parse(formatReceiptsJson(receipts, 2, 0, 1, undefined, { verified: 2, unverified: 0 }, false, false, false, undefined, countReceiptResources(receipts), true, 400));
    expect(summary).toMatchObject({ shown: 1, shownBytes: 100, total: 2, totalBytes: 400, averageTotalBytes: 200 });
  });

  it('can omit receipt records from JSON summaries', () => {
    const summary = JSON.parse(formatReceiptsJson([{ receipt_id: 'r-1', size: 12 }] as never[], 1, 0, 10, undefined, { verified: 1, unverified: 0 }, false, false, false, undefined, undefined, false));
    expect(summary).toMatchObject({ found: true, total: 1, shown: 1, shownBytes: 12 });
    expect(summary).not.toHaveProperty('receipts');
  });

  it('identifies a resource-filtered JSON response explicitly', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, { verified: 0, unverified: 0 }, false, false, false, 'memory-a')))
      .toMatchObject({ resource: 'memory-a' });
  });

  it('reports verification totals for the matching collection', () => {
    expect(JSON.parse(formatReceiptsJson([], 2, 0, 10, undefined, { verified: 1, unverified: 1 })))
      .toMatchObject({ verification: { verified: 1, unverified: 1 } });
  });

  it('uses null saved-at bounds for an empty collection', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10))).toMatchObject({ latestSavedAt: null, oldestSavedAt: null, shownBytes: 0, averageShownBytes: null });
  });

  it('identifies verified-only JSON responses explicitly', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, true))).toMatchObject({ verified: true });
  });

  it('identifies unverified-only JSON responses explicitly', () => {
    expect(JSON.parse(formatReceiptsJson([], 0, 0, 10, undefined, false, true))).toMatchObject({ verified: false, unverified: true });
  });

  it('declares whether JSON includes receipt records', () => {
    expect(JSON.parse(formatReceiptsJson([{ receipt_id: 'r-1' }] as never[], 1, 0, 10))).toMatchObject({ contentIncluded: true });
    expect(JSON.parse(formatReceiptsJson([{ receipt_id: 'r-1' }] as never[], 1, 0, 10, undefined, undefined, false, false, false, undefined, undefined, false)))
      .toMatchObject({ contentIncluded: false });
  });

  it('guides stale offsets in JSON back to the last available page', () => {
    expect(JSON.parse(formatReceiptsJson([], 3, 9, 2))).toMatchObject({
      found: false, emptyReason: 'page', suggestedOffset: 2, hasMore: false, isLastPage: true,
      previousOffset: 2, previousPage: 2, guidance: { action: 'retry', offset: 2, page: 2 },
    });
  });

  it('keeps human navigation on page numbers when --page is used', () => {
    const receipts = [{ receipt_id: 'r-2' }] as never[];
    expect(formatReceiptsText(receipts, 3, 1, 1, '--page-size', 'page')).toContain(
      'Next page: savestate receipts --page-size 1 --page 3',
    );
    expect(formatReceiptsText([], 3, 9, 2, '--limit', 'page')).toBe(
      'No save receipts found at page 5 [newest first]. Try "savestate receipts --limit 2 --page 2".',
    );
  });

  it('preserves the type filter in pagination guidance', () => {
    const receipts = [{ receipt_id: 'memory-1' }] as never[];
    expect(formatReceiptsText(receipts, 2, 0, 1, '--limit', 'page', 'memory')).toContain(
      'Next page: savestate receipts --limit 1 --page 2 --type memory',
    );
  });
});
