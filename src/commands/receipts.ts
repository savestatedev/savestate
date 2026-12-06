/**
 * savestate receipts — Inspect proofs created by successful saves.
 */

import chalk from 'chalk';
import { isInitialized } from '../config.js';
import { loadReceipts, type SaveReceipt } from '../save-receipt.js';
import { parseListSince, parseListUntil, resolveListFormat, validateListDateRange } from './list.js';

export type ReceiptResourceType = SaveReceipt['resource_type'];

export interface ReceiptsOptions {
  format?: string;
  json?: boolean;
  jsonSummary?: boolean;
  reverse?: boolean;
  oldestFirst?: boolean;
  verified?: boolean;
  unverified?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
  type?: string;
  resourceType?: string;
  resource?: string;
  receiptId?: string;
  backend?: string;
  since?: string;
  until?: string;
}

export interface ReceiptsJson {
  /** Whether SaveState was initialized when this envelope was created. */
  initialized: true;
  found: boolean;
  /** Whether the response includes the visible receipt records. */
  contentIncluded: boolean;
  type: ReceiptResourceType | null;
  resource: string | null;
  receiptId: string | null;
  verified: boolean;
  unverified: boolean;
  total: number;
  shown: number;
  emptyReason: 'collection' | 'filter' | 'page' | 'receipt' | null;
  offset: number;
  maxOffset: number;
  limit: number;
  /** Alias for limit that makes page-oriented clients self-describing. */
  pageSize: number;
  page: number;
  totalPages: number;
  lastPage: number | null;
  lastPageOffset: number | null;
  suggestedOffset: number | null;
  remaining: number;
  hasMore: boolean;
  isLastPage: boolean;
  nextOffset: number | null;
  nextPage: number | null;
  hasPrevious: boolean;
  previousOffset: number | null;
  previousPage: number | null;
  guidance: {
    action: 'none' | 'next' | 'previous' | 'retry';
    offset: number | null;
    /** One-based page equivalent for clients using --page navigation. */
    page: number | null;
  };
  verification: { verified: number; unverified: number };
  verifiedPercentage: number;
  shownVerifiedPercentage: number;
  resourceCounts: { snapshot: number; memory: number; checkpoint: number };
  shownResourceCounts: { snapshot: number; memory: number; checkpoint: number };
  backendCounts: Record<string, number>;
  shownBackendCounts: Record<string, number>;
  backendBytes: Record<string, number>;
  shownBackendBytes: Record<string, number>;
  backendBytePercentages: Record<string, number>;
  shownBackendBytePercentages: Record<string, number>;
  latestSavedAt: string | null;
  oldestSavedAt: string | null;
  shownBytes: number;
  averageShownBytes: number | null;
  totalBytes: number;
  averageTotalBytes: number | null;
  byteSummary: {
    shown: string;
    averageShown: string | null;
    total: string;
    averageTotal: string | null;
  };
  backendByteSummary: Record<string, string>;
  shownBackendByteSummary: Record<string, string>;
  since: string | null;
  until: string | null;
  backend: string | null;
  oldestFirst: boolean;
  /** Human-readable ordering label for clients that do not want to invert a boolean. */
  order: 'newest-first' | 'oldest-first';
  filters: {
    type: ReceiptResourceType | null;
    resource: string | null;
    receiptId: string | null;
    backend: string | null;
    since: string | null;
    until: string | null;
    verified: boolean;
    unverified: boolean;
  };
  receipts?: SaveReceipt[];
}

export type ReceiptsMissingJson = Omit<ReceiptsJson, 'initialized'> & {
  initialized: false;
};

const MAX_RECEIPTS_OFFSET = 1000;

export function validateReceiptOrdering(reverse = false, oldestFirst = false): void {
  if (reverse && oldestFirst) {
    throw new Error('Cannot use --oldest-first and --reverse together; choose one ordering flag.');
  }
}

export function resolveReceiptType(type?: string, resourceType?: string): ReceiptResourceType | undefined {
  if (type !== undefined && resourceType !== undefined) {
    throw new Error('Cannot use --type and --resource-type together; choose one receipt type filter.');
  }
  return type === undefined ? parseReceiptType(resourceType, '--resource-type') : parseReceiptType(type);
}

export function countReceiptResources(receipts: SaveReceipt[]): ReceiptsJson['resourceCounts'] {
  return receipts.reduce((counts, receipt) => {
    counts[receipt.resource_type] += 1;
    return counts;
  }, { snapshot: 0, memory: 0, checkpoint: 0 });
}

export function countReceiptBackends(receipts: SaveReceipt[]): ReceiptsJson['backendCounts'] {
  const counts = receipts.reduce<Record<string, number>>((result, receipt) => {
    result[receipt.storage_backend] = (result[receipt.storage_backend] ?? 0) + 1;
    return result;
  }, {});
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
}

export function sumReceiptBytesByBackend(receipts: SaveReceipt[]): ReceiptsJson['backendBytes'] {
  const totals = receipts.reduce<Record<string, number>>((result, receipt) => {
    result[receipt.storage_backend] = (result[receipt.storage_backend] ?? 0) +
      (Number.isFinite(receipt.size) ? receipt.size : 0);
    return result;
  }, {});
  return Object.fromEntries(Object.entries(totals).sort(([left], [right]) => left.localeCompare(right)));
}

export function countReceiptVerification(receipts: SaveReceipt[]): { verified: number; unverified: number } {
  return receipts.reduce((counts, receipt) => {
    counts[receipt.verified ? 'verified' : 'unverified'] += 1;
    return counts;
  }, { verified: 0, unverified: 0 });
}

export function sumReceiptBytes(receipts: SaveReceipt[]): number {
  return receipts.reduce((total, receipt) => total + (Number.isFinite(receipt.size) ? receipt.size : 0), 0);
}

/** Format byte counts for people while keeping JSON output lossless. */
export function formatReceiptBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes;
  let unit = 'B';
  for (const nextUnit of units) {
    value /= 1024;
    unit = nextUnit;
    if (value < 1024 || nextUnit === units[units.length - 1]) break;
  }
  return `${Number(value.toFixed(2))} ${unit}`;
}

export function calculateReceiptBytePercentages(
  bytesByBackend: Record<string, number>,
  totalBytes: number,
): Record<string, number> {
  if (totalBytes <= 0) return Object.fromEntries(Object.keys(bytesByBackend).map((backend) => [backend, 0]));
  return Object.fromEntries(Object.entries(bytesByBackend).map(([backend, bytes]) => [backend, (bytes / totalBytes) * 100]));
}

/** Format a backend byte total with its share of the filtered collection. */
export function formatReceiptBackendBytes(
  bytesByBackend: Record<string, number>,
  totalBytes: number,
): string {
  const percentages = calculateReceiptBytePercentages(bytesByBackend, totalBytes);
  return Object.entries(bytesByBackend)
    .map(([backend, bytes]) => `${backend} ${formatReceiptBytes(bytes)} (${Number((percentages[backend] ?? 0).toFixed(1))}%)`)
    .join(', ');
}

export function formatReceiptsJson(
  receipts: SaveReceipt[],
  total: number,
  offset: number,
  limit: number,
  type: ReceiptResourceType | undefined = undefined,
  verificationOrVerified: { verified: number; unverified: number } | boolean | undefined = undefined,
  unverified = false,
  verifiedFilter = false,
  unverifiedFilter = false,
  resourceOrCounts: string | ReceiptsJson['resourceCounts'] = countReceiptResources(receipts),
  completeResourceCounts?: ReceiptsJson['resourceCounts'],
  includeReceipts = true,
  totalBytes = sumReceiptBytes(receipts),
  since?: string,
  until?: string,
  oldestFirst = false,
  backend?: string,
  completeBackendCounts: ReceiptsJson['backendCounts'] = countReceiptBackends(receipts),
  completeSavedAtReceipts: SaveReceipt[] = receipts,
  receiptId?: string,
): string {
  const resource = typeof resourceOrCounts === 'string' ? resourceOrCounts : undefined;
  const resourceCounts = completeResourceCounts ?? (typeof resourceOrCounts === 'string' ? countReceiptResources(receipts) : resourceOrCounts);
  const verified = typeof verificationOrVerified === 'boolean' ? verificationOrVerified : verifiedFilter;
  const selectedUnverified = typeof verificationOrVerified === 'boolean' ? unverified : unverifiedFilter;
  const verification = typeof verificationOrVerified === 'boolean'
    ? { verified: 0, unverified: 0 }
    : verificationOrVerified ?? countReceiptVerification(receipts);
  const shown = receipts.length;
  const verifiedPercentage = total === 0 ? 0 : (verification.verified / total) * 100;
  const shownVerifiedPercentage = shown === 0
    ? 0
    : (receipts.filter((receipt) => receipt.verified).length / shown) * 100;
  const maxReachableOffset = Math.floor(MAX_RECEIPTS_OFFSET / limit) * limit;
  const suggestedOffset = shown === 0 && total > 0 ? Math.floor(Math.max(0, total - 1) / limit) * limit : null;
  const boundedSuggestedOffset = suggestedOffset === null
    ? null
    : Math.min(suggestedOffset, maxReachableOffset);
  const nextOffset = offset + shown < total ? offset + shown : null;
  const hasPrevious = offset > 0 && total > 0;
  const previousOffset = hasPrevious
    ? shown === 0 && boundedSuggestedOffset !== null && boundedSuggestedOffset !== offset
      ? boundedSuggestedOffset
      : Math.max(0, offset - limit)
    : null;
  const page = Math.floor(offset / limit) + 1;
  const previousPage = previousOffset === null ? null : Math.floor(previousOffset / limit) + 1;
  const savedAtValues = completeSavedAtReceipts.map((receipt) => Date.parse(receipt.saved_at)).filter(Number.isFinite);
  const latestSavedAt = savedAtValues.length === 0 ? null : new Date(Math.max(...savedAtValues)).toISOString();
  const oldestSavedAt = savedAtValues.length === 0 ? null : new Date(Math.min(...savedAtValues)).toISOString();
  const shownBytes = sumReceiptBytes(receipts);
  const averageShownBytes = shown === 0 ? null : shownBytes / shown;
  const averageTotalBytes = total === 0 ? null : totalBytes / total;
  const backendBytes = sumReceiptBytesByBackend(completeSavedAtReceipts);
  const shownBackendBytes = sumReceiptBytesByBackend(receipts);
  const byteSummary = {
    shown: formatReceiptBytes(shownBytes),
    averageShown: averageShownBytes === null ? null : formatReceiptBytes(averageShownBytes),
    total: formatReceiptBytes(totalBytes),
    averageTotal: averageTotalBytes === null ? null : formatReceiptBytes(averageTotalBytes),
  };
  const backendByteSummary = Object.fromEntries(Object.entries(backendBytes).map(([backend, bytes]) => [backend, formatReceiptBytes(bytes)]));
  const shownBackendByteSummary = Object.fromEntries(Object.entries(shownBackendBytes).map(([backend, bytes]) => [backend, formatReceiptBytes(bytes)]));
  const lastReachablePage = Math.floor(MAX_RECEIPTS_OFFSET / limit) + 1;
  const totalPages = total === 0 ? 0 : Math.min(Math.ceil(total / limit), lastReachablePage);
  const lastPage = total === 0 ? null : totalPages;
  const lastPageOffset = total === 0 ? null : (totalPages - 1) * limit;
  const boundedNextOffset = nextOffset === null || offset >= maxReachableOffset
    ? null
    : Math.min(nextOffset, maxReachableOffset);
  const boundedNextPage = boundedNextOffset === null
    ? null
    : Math.floor(boundedNextOffset / limit) + 1;
  const guidanceOffset = shown === 0 && boundedSuggestedOffset !== null && boundedSuggestedOffset !== offset
    ? boundedSuggestedOffset
    : boundedNextOffset !== null ? boundedNextOffset
      : previousOffset !== null ? previousOffset
        : null;
  const guidance = {
    action: shown === 0 && boundedSuggestedOffset !== null && boundedSuggestedOffset !== offset
      ? 'retry' as const
      : boundedNextOffset !== null ? 'next' as const
        : previousOffset !== null ? 'previous' as const
          : 'none' as const,
    offset: guidanceOffset,
    page: guidanceOffset === null ? null : Math.floor(guidanceOffset / limit) + 1,
  };
  const output = { initialized: true as const, found: shown > 0, contentIncluded: includeReceipts, type: type ?? null, resource: resource ?? null, receiptId: receiptId ?? null, since: since ?? null, until: until ?? null, backend: backend ?? null, oldestFirst, order: oldestFirst ? 'oldest-first' as const : 'newest-first' as const, verified, unverified: selectedUnverified,
    filters: { type: type ?? null, resource: resource ?? null, receiptId: receiptId ?? null, backend: backend ?? null, since: since ?? null, until: until ?? null, verified, unverified: selectedUnverified },
    total, shown, emptyReason: shown > 0 ? null : total === 0
      ? receiptId !== undefined ? 'receipt'
        : type !== undefined || resource !== undefined || backend !== undefined || since !== undefined || until !== undefined || verified || selectedUnverified
          ? 'filter'
          : 'collection'
      : 'page', offset, maxOffset: MAX_RECEIPTS_OFFSET, limit, pageSize: limit,
    page, totalPages,
    lastPage, lastPageOffset,
    suggestedOffset: boundedSuggestedOffset,
    remaining: Math.max(0, total - offset - shown), hasMore: boundedNextOffset !== null, isLastPage: boundedNextOffset === null,
    nextOffset: boundedNextOffset, nextPage: boundedNextPage, hasPrevious, previousOffset, previousPage, guidance, verification,
    verifiedPercentage, shownVerifiedPercentage, resourceCounts, shownResourceCounts: countReceiptResources(receipts),
    latestSavedAt, oldestSavedAt, shownBytes, averageShownBytes, totalBytes, averageTotalBytes,
    byteSummary, backendByteSummary, shownBackendByteSummary,
    backendCounts: completeBackendCounts, shownBackendCounts: countReceiptBackends(receipts),
    backendBytes, shownBackendBytes,
    backendBytePercentages: calculateReceiptBytePercentages(backendBytes, sumReceiptBytes(completeSavedAtReceipts)),
    shownBackendBytePercentages: calculateReceiptBytePercentages(shownBackendBytes, shownBytes),
    ...(includeReceipts ? { receipts } : {}) } satisfies ReceiptsJson;
  return JSON.stringify(output, null, 2);
}

/** Keep receipt inspection scriptable before `savestate init` creates local state. */
export function formatReceiptsMissingJson(
  limit = 100,
  offset = 0,
  includeReceipts = true,
  type?: ReceiptResourceType,
  resource?: string,
  backend?: string,
  since?: string,
  until?: string,
  oldestFirst = false,
  verified = false,
  unverified = false,
  receiptId?: string,
): string {
  const output = JSON.parse(formatReceiptsJson(
    [], 0, offset, limit, type, { verified: 0, unverified: 0 }, false,
    verified, unverified, resource, undefined, includeReceipts, 0, since, until,
    oldestFirst, backend, {}, [], receiptId,
  )) as ReceiptsJson;
  return JSON.stringify({ ...output, initialized: false } satisfies ReceiptsMissingJson, null, 2);
}

export function parseReceiptsLimit(value: string | undefined, flag = '--limit'): number {
  if (value === undefined) return 100;
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`Invalid ${flag} value "${value}". Expected a positive integer up to 1000.`);
  }
  const limit = Number(normalized);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error(`Invalid ${flag} value "${value}". Expected a positive integer up to 1000.`);
  }
  return limit;
}

export function resolveReceiptsLimit(limit: string | undefined, pageSize: string | undefined): number {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Use either --limit or --page-size, not both.');
  }
  return pageSize === undefined ? parseReceiptsLimit(limit) : parseReceiptsLimit(pageSize, '--page-size');
}

export function parseReceiptsOffset(value: string | undefined): number {
  if (value === undefined) return 0;
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`Invalid --offset value "${value}". Expected a non-negative integer.`);
  }
  const offset = Number(normalized);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_RECEIPTS_OFFSET) {
    throw new Error(`Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_RECEIPTS_OFFSET}.`);
  }
  return offset;
}

export function parseReceiptsPage(value: string): number {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  const page = Number(normalized);
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  return page;
}

export function parseReceiptType(value: string | undefined, flag = '--type'): ReceiptResourceType | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'snapshot' || normalized === 'memory' || normalized === 'checkpoint') return normalized;
  throw new Error(`Invalid ${flag} value "${value}". Expected snapshot, memory, or checkpoint.`);
}

/** Reject blank identifiers instead of silently dropping an audit filter. */
export function parseReceiptFilterValue(value: string | undefined, flag: '--resource' | '--backend' | '--receipt-id'): string | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`Invalid ${flag} value "${value}". Expected a non-empty value.`);
  }
  return normalized;
}

export function selectReceipts(
  receipts: SaveReceipt[],
  limit: number,
  offset: number,
  type?: ReceiptResourceType,
  verified = false,
  unverified = false,
  resource?: string,
  oldestFirst = false,
  backend?: string,
  receiptId?: string,
): SaveReceipt[] {
  const filtered = receipts.filter((receipt) =>
    (type === undefined || receipt.resource_type === type) &&
    (resource === undefined || receipt.resource_id === resource) &&
    (receiptId === undefined || receipt.receipt_id === receiptId) &&
    (backend === undefined || receipt.storage_backend === backend) &&
    (verified === false || receipt.verified) &&
    (unverified === false || !receipt.verified),
  );
  if (oldestFirst) return filtered.slice(offset, offset + limit);
  const end = filtered.length - offset;
  if (end <= 0) return [];
  return filtered.slice(Math.max(0, end - limit), end).reverse();
}

export function resolveReceiptsOffset(offset: string | undefined, page: string | undefined, limit: number): number {
  if (offset !== undefined && page !== undefined) {
    throw new Error('Use either --offset or --page, not both.');
  }
  if (page === undefined) return parseReceiptsOffset(offset);
  const pageNumber = parseReceiptsPage(page);
  const resolvedOffset = (pageNumber - 1) * limit;
  if (!Number.isSafeInteger(resolvedOffset) || resolvedOffset > MAX_RECEIPTS_OFFSET) {
    throw new Error(`Invalid --page value "${page}". The requested page exceeds the maximum supported offset of ${MAX_RECEIPTS_OFFSET}.`);
  }
  return resolvedOffset;
}

export function formatReceipt(receipt: SaveReceipt): string {
  const status = receipt.verified ? chalk.green('verified') : chalk.yellow('unverified');
  return `saved:${receipt.saved_at}  created:${receipt.receipt_created_at}  ${status}  ${receipt.resource_type}:${receipt.resource_id}  ${formatReceiptBytes(receipt.size)}  receipt:${receipt.receipt_id}  content:${receipt.content_hash}  encrypted:${receipt.encrypted_hash}  stored:${receipt.storage_backend}:${receipt.storage_location}`;
}

function receiptFilterLabel(
  type?: ReceiptResourceType,
  resource?: string,
  receiptId?: string,
  backend?: string,
  since?: string,
  until?: string,
  verified = false,
  unverified = false,
): string {
  const filters = [
    type === undefined ? undefined : `type: ${type}`,
    resource === undefined ? undefined : `resource: ${resource}`,
    receiptId === undefined ? undefined : `receipt: ${receiptId}`,
    backend === undefined ? undefined : `backend: ${backend}`,
    since === undefined ? undefined : `since: ${since}`,
    until === undefined ? undefined : `until: ${until}`,
    verified ? 'verified' : undefined,
    unverified ? 'unverified' : undefined,
  ].filter((filter): filter is string => filter !== undefined);
  return filters.length === 0 ? '' : ` (${filters.join(', ')})`;
}

export function formatReceiptsText(
  receipts: SaveReceipt[],
  total: number,
  offset: number,
  limit: number,
  limitFlag = '--limit',
  navigation: 'offset' | 'page' = 'offset',
  type?: ReceiptResourceType,
  verified = false,
  unverified = false,
  resource?: string,
  since?: string,
  until?: string,
  oldestFirst = false,
  orderingFlag: '--oldest-first' | '--reverse' = '--oldest-first',
  backend?: string,
  completeResourceCounts: ReceiptsJson['resourceCounts'] = countReceiptResources(receipts),
  completeVerification: { verified: number; unverified: number } = countReceiptVerification(receipts),
  completeTotalBytes: number = sumReceiptBytes(receipts),
  completeBackendCounts: ReceiptsJson['backendCounts'] = countReceiptBackends(receipts),
  completeBackendBytes: ReceiptsJson['backendBytes'] = sumReceiptBytesByBackend(receipts),
  shownBackendBytes: ReceiptsJson['backendBytes'] = sumReceiptBytesByBackend(receipts),
  receiptId?: string,
): string {
  const page = Math.floor(offset / limit) + 1;
  const pageArgument = (targetPage: number, targetOffset: number): string =>
    `${navigation === 'page' ? `--page ${targetPage}` : `--offset ${targetOffset}`}${type === undefined ? '' : ` --type ${type}`}${resource === undefined ? '' : ` --resource ${resource}`}${receiptId === undefined ? '' : ` --receipt-id ${receiptId}`}${backend === undefined ? '' : ` --backend ${backend}`}${since === undefined ? '' : ` --since ${since}`}${until === undefined ? '' : ` --until ${until}`}${oldestFirst ? ` ${orderingFlag}` : ''}${verified ? ' --verified' : ''}${unverified ? ' --unverified' : ''}`;

  if (receipts.length === 0) {
    if (total === 0) {
      if (backend === undefined && since === undefined && until === undefined && !verified && !unverified) {
        if (resource !== undefined && type === undefined && receiptId === undefined) return `No save receipts found for resource ${resource}.`;
        if (type !== undefined && resource === undefined) return `No ${type} save receipts found.`;
        if (receiptId !== undefined && type === undefined && resource === undefined) return `No save receipt found for receipt ID ${receiptId}.`;
      }
      return `No save receipts found${receiptFilterLabel(type, resource, receiptId, backend, since, until, verified, unverified)}.`;
    }
    const maxReachableOffset = Math.floor(MAX_RECEIPTS_OFFSET / limit) * limit;
    const lastOffset = Math.min(
      Math.floor(Math.max(0, total - 1) / limit) * limit,
      maxReachableOffset,
    );
    const lastPage = Math.floor(lastOffset / limit) + 1;
    const location = navigation === 'page' ? `page ${page}` : `offset ${offset}`;
    const orderingSummary = oldestFirst ? ' [oldest first]' : ' [newest first]';
    return `No save receipts found at ${location}${orderingSummary}${receiptFilterLabel(type, resource, receiptId, backend, since, until, verified, unverified)}. Try "savestate receipts ${limitFlag} ${limit} ${pageArgument(lastPage, lastOffset)}".`;
  }

  const totalPages = Math.min(
    Math.ceil(total / limit),
    Math.floor(MAX_RECEIPTS_OFFSET / limit) + 1,
  );
  const filterLabel = `${type === undefined ? '' : ` [type: ${type}]`}${resource === undefined ? '' : ` [resource: ${resource}]`}${receiptId === undefined ? '' : ` [receipt: ${receiptId}]`}${backend === undefined ? '' : ` [backend: ${backend}]`}${since === undefined ? '' : ` [since: ${since}]`}${until === undefined ? '' : ` [until: ${until}]`}${verified ? ' [verified]' : ''}${unverified ? ' [unverified]' : ''}`;
  const resourceSummary = ` [resources: snapshot ${completeResourceCounts.snapshot}, memory ${completeResourceCounts.memory}, checkpoint ${completeResourceCounts.checkpoint}]`;
  const verifiedPercentage = total === 0 ? 0 : (completeVerification.verified / total) * 100;
  const verificationSummary = ` [verification: verified ${completeVerification.verified}, unverified ${completeVerification.unverified}] [verified share: ${Number(verifiedPercentage.toFixed(1))}%]`;
  const backendSummary = ` [backends: ${Object.entries(completeBackendCounts).map(([name, count]) => `${name} ${count}`).join(', ') || 'none'}]`;
  const backendByteSummary = ` [backend bytes: ${formatReceiptBackendBytes(completeBackendBytes, completeTotalBytes) || 'none'}]`;
  const shownBytes = sumReceiptBytes(receipts);
  const shownBackendByteSummary = ` [shown backend bytes: ${formatReceiptBackendBytes(shownBackendBytes, shownBytes) || 'none'}]`;
  const averageShownBytes = receipts.length === 0 ? 0 : shownBytes / receipts.length;
  const averageTotalBytes = total === 0 ? 0 : completeTotalBytes / total;
  const byteSummary = ` [bytes: shown ${formatReceiptBytes(shownBytes)}, total ${formatReceiptBytes(completeTotalBytes)}, average ${formatReceiptBytes(averageShownBytes)}, total average ${formatReceiptBytes(averageTotalBytes)}]`;
  const remaining = Math.max(0, total - offset - receipts.length);
  const remainingSummary = ` [remaining: ${remaining}]`;
  const orderingSummary = oldestFirst ? ' [oldest first]' : ' [newest first]';
  const lines = [`Save receipts (${receipts.length} of ${total}, page ${page}/${totalPages})${filterLabel}${orderingSummary}${resourceSummary}${verificationSummary}${backendSummary}${backendByteSummary}${shownBackendByteSummary}${byteSummary}${remainingSummary}`];
  lines.push(...receipts.map(formatReceipt));

  const maxReachableOffset = Math.floor(MAX_RECEIPTS_OFFSET / limit) * limit;
  if (offset < maxReachableOffset && offset + receipts.length < total) {
    const nextOffset = Math.min(offset + receipts.length, maxReachableOffset);
    lines.push(`Next page: savestate receipts ${limitFlag} ${limit} ${pageArgument(page + 1, nextOffset)}`);
  }
  if (offset > 0) {
    const previousOffset = Math.max(0, offset - limit);
    lines.push(`Previous page: savestate receipts ${limitFlag} ${limit} ${pageArgument(page - 1, previousOffset)}`);
  }
  return lines.join('\n');
}

export async function receiptsCommand(options: ReceiptsOptions): Promise<void> {
  const limit = resolveReceiptsLimit(options.limit, options.pageSize);
  const offset = resolveReceiptsOffset(options.offset, options.page, limit);
  const type = resolveReceiptType(options.type, options.resourceType);
  const resource = parseReceiptFilterValue(options.resource, '--resource');
  const receiptId = parseReceiptFilterValue(options.receiptId, '--receipt-id');
  const backend = parseReceiptFilterValue(options.backend, '--backend');
  validateListDateRange(options.since, options.until);
  const since = parseListSince(options.since);
  const until = parseListUntil(options.until);
  validateReceiptOrdering(options.reverse === true, options.oldestFirst === true);
  if (options.verified === true && options.unverified === true) {
    throw new Error('Use either --verified or --unverified, not both.');
  }
  const outputFormat = resolveListFormat(options.format, options.json === true, options.jsonSummary === true);
  if (!isInitialized()) {
    if (outputFormat !== 'table') {
      console.log(formatReceiptsMissingJson(
        limit, offset, outputFormat !== 'json-summary', type, resource, backend,
        options.since, options.until, options.oldestFirst === true || options.reverse === true,
        options.verified === true, options.unverified === true, receiptId,
      ));
      return;
    }
    throw new Error('SaveState is not initialized. Run "savestate init" first.');
  }
  const { receipts: allReceipts } = await loadReceipts();
  const matchingReceipts = allReceipts.filter((receipt) =>
    (type === undefined || receipt.resource_type === type) &&
    (resource === undefined || receipt.resource_id === resource) &&
    (receiptId === undefined || receipt.receipt_id === receiptId) &&
    (backend === undefined || receipt.storage_backend === backend) &&
    (since === undefined || Date.parse(receipt.saved_at) >= since) &&
    (until === undefined || Date.parse(receipt.saved_at) <= until) &&
    (options.verified !== true || receipt.verified) &&
    (options.unverified !== true || !receipt.verified),
  );
  const oldestFirst = options.oldestFirst === true || options.reverse === true;
  const receipts = selectReceipts(matchingReceipts, limit, offset, undefined, false, false, undefined, oldestFirst, undefined, receiptId);
  if (outputFormat !== 'table') {
    const verification = matchingReceipts.reduce((counts, receipt) => {
      counts[receipt.verified ? 'verified' : 'unverified'] += 1;
      return counts;
    }, { verified: 0, unverified: 0 });
    const totalBytes = sumReceiptBytes(matchingReceipts);
    console.log(formatReceiptsJson(receipts, matchingReceipts.length, offset, limit, type, verification, false, options.verified === true, options.unverified === true, resource, countReceiptResources(matchingReceipts), outputFormat !== 'json-summary', totalBytes, options.since, options.until, oldestFirst, backend, countReceiptBackends(matchingReceipts), matchingReceipts, receiptId));
    return;
  }

  const limitFlag = options.pageSize === undefined ? '--limit' : '--page-size';
  console.log(chalk.bold(formatReceiptsText(
    receipts,
    matchingReceipts.length,
    offset,
    limit,
    limitFlag,
    options.page === undefined ? 'offset' : 'page',
    type,
    options.verified === true,
    options.unverified === true,
    resource,
    options.since,
    options.until,
    oldestFirst,
    options.reverse === true ? '--reverse' : '--oldest-first',
    backend,
    countReceiptResources(matchingReceipts),
    countReceiptVerification(matchingReceipts),
    sumReceiptBytes(matchingReceipts),
    countReceiptBackends(matchingReceipts),
    sumReceiptBytesByBackend(matchingReceipts),
    sumReceiptBytesByBackend(receipts),
    receiptId,
  )));
}
