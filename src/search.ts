/**
 * SaveState Search
 *
 * Search across snapshot contents. Decrypts snapshots on-the-fly
 * and performs text matching across all stored data.
 */

import type { SaveStateConfig, SearchResult, Snapshot } from './types.js';
import type { SnapshotIndexEntry } from './index-file.js';
import { loadIndex } from './index-file.js';
import { resolveStorage } from './storage/index.js';
import { decrypt } from './encryption.js';
import { unpackFromArchive, unpackSnapshot } from './format.js';
import { isIncremental, reconstructFromChain } from './incremental.js';
import { SEARCH_INDEX_VERSION, tokenize } from './search/index-builder.js';
import { createHash } from 'node:crypto';

type SearchType = 'memory' | 'conversation' | 'identity' | 'knowledge';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 1000;
const MAX_OFFSET = 1000;
const CONTEXT_RADIUS = 60;

/**
 * Per-process LRU cache of decrypted snapshots, keyed by snapshot id +
 * passphrase fingerprint. Same-process repeat searches skip decrypt + unpack.
 * Bounded to 32 entries to keep RSS sane on big indexes.
 */
const SNAPSHOT_CACHE_LIMIT = 32;
const snapshotCache = new Map<string, Snapshot>();

function cacheKey(snapshotId: string, passphrase: string): string {
  const fp = createHash('sha256').update(passphrase).digest('hex').slice(0, 12);
  return `${snapshotId}:${fp}`;
}

function cacheGet(key: string): Snapshot | undefined {
  const hit = snapshotCache.get(key);
  if (hit) {
    snapshotCache.delete(key);
    snapshotCache.set(key, hit);
  }
  return hit;
}

function cachePut(key: string, value: Snapshot): void {
  if (snapshotCache.has(key)) snapshotCache.delete(key);
  snapshotCache.set(key, value);
  while (snapshotCache.size > SNAPSHOT_CACHE_LIMIT) {
    const oldest = snapshotCache.keys().next().value;
    if (oldest) snapshotCache.delete(oldest);
  }
}

/** Test/dev helper: drop the in-process snapshot cache. */
export function clearSnapshotCache(): void {
  snapshotCache.clear();
}

export interface SearchOptions {
  /** Only search specific snapshot IDs */
  snapshots?: string[];
  /** Only search specific content types */
  types?: SearchType[];
  /** Maximum number of results */
  limit?: number;
  /** Number of ranked results to skip before applying the limit */
  offset?: number;
  /** Decryption passphrase (overrides SAVESTATE_PASSPHRASE) */
  passphrase?: string;
}

export interface SearchPage {
  results: SearchResult[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

function resolveSearchLimit(value: number | undefined): number {
  if (value === undefined) return DEFAULT_LIMIT;
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) {
    throw new Error(`Invalid search limit ${String(value)}. Expected an integer from 1 to ${MAX_LIMIT}.`);
  }
  return value;
}

function resolveSearchOffset(value: number | undefined): number {
  if (value === undefined) return 0;
  if (!Number.isInteger(value) || value < 0 || value > MAX_OFFSET) {
    throw new Error(`Invalid search offset ${String(value)}. Expected an integer from 0 to ${MAX_OFFSET}.`);
  }
  return value;
}

/**
 * Search across all snapshots for matching content.
 *
 * Decrypts and searches through:
 * - Memory entries
 * - Conversation messages (index titles)
 * - Identity/personality documents
 * - Knowledge base documents (metadata only)
 */
export async function searchSnapshotsPage(
  query: string,
  config: SaveStateConfig,
  options?: SearchOptions,
): Promise<SearchPage> {
  const limit = resolveSearchLimit(options?.limit);
  const offset = resolveSearchOffset(options?.offset);
  if (!query || query.trim().length === 0) {
    return { results: [], total: 0, offset, limit, hasMore: false };
  }

  const types = options?.types;
  // An exclusion-only search can intentionally leave no searchable types.
  // Return before requiring a passphrase or touching storage: the result is
  // already known to be empty.
  if (types?.length === 0) {
    return { results: [], total: 0, offset, limit, hasMore: false };
  }
  // An explicit empty snapshot selection is already an exact empty result.
  // Keep API callers consistent with the CLI by avoiding passphrase prompts
  // and storage access when there is nothing to search.
  if (options?.snapshots?.length === 0) {
    return { results: [], total: 0, offset, limit, hasMore: false };
  }
  const passphrase = options?.passphrase ?? process.env.SAVESTATE_PASSPHRASE;
  if (!passphrase) {
    throw new Error(
      'No passphrase available. Set SAVESTATE_PASSPHRASE or pass options.passphrase.',
    );
  }

  const index = await loadIndex();
  const targets: SnapshotIndexEntry[] = options?.snapshots
    ? index.snapshots.filter((s) => options.snapshots!.includes(s.id))
    : index.snapshots;

  if (targets.length === 0) {
    return { results: [], total: 0, offset, limit, hasMore: false };
  }

  const storage = resolveStorage(config);
  const results: SearchResult[] = [];

  for (const entry of targets) {
    const key = cacheKey(entry.id, passphrase);
    let snapshot = cacheGet(key);
    if (!snapshot) {
      let fileMap;
      try {
        const encrypted = await storage.get(entry.filename);
        const archive = await decrypt(encrypted, passphrase);
        fileMap = await unpackFromArchive(archive);
        if (isIncremental(fileMap)) {
          fileMap = await reconstructFromChain(entry.id, storage, passphrase);
        }
      } catch {
        // Skip snapshots we cannot decrypt or load — wrong passphrase, missing parents, etc.
        continue;
      }
      snapshot = unpackSnapshot(fileMap);
      cachePut(key, snapshot);
    }
    const includeMemory = !types || types.includes('memory');
    const includeIdentity = !types || types.includes('identity');
    const includeConversation = !types || types.includes('conversation');
    const includeKnowledge = !types || types.includes('knowledge');

    if (includeMemory) {
      // Use the per-snapshot search index (if present) as a fast pre-filter:
      // only score memory entries whose ids are in at least one query token's
      // posting list. Legacy snapshots without an index fall back to the
      // brute-force scan with identical observable behavior.
      const memoryFilter = buildMemoryIdFilter(query, snapshot);
      for (const mem of snapshot.memory.core) {
        if (memoryFilter && !memoryFilter.has(mem.id)) continue;
        const score = scoreMatch(query, mem.content);
        if (score > 0) {
          results.push({
            snapshotId: entry.id,
            snapshotTimestamp: entry.timestamp,
            type: 'memory',
            content: mem.content,
            context: extractContext(query, mem.content),
            score,
            path: `memory/core.json#${mem.id}`,
          });
        }
      }
    }

    if (includeIdentity && snapshot.identity.personality) {
      const score = scoreMatch(query, snapshot.identity.personality);
      if (score > 0) {
        results.push({
          snapshotId: entry.id,
          snapshotTimestamp: entry.timestamp,
          type: 'identity',
          content: snapshot.identity.personality,
          context: extractContext(query, snapshot.identity.personality),
          score,
          path: 'identity/personality.md',
        });
      }
    }

    if (includeConversation) {
      for (const conv of snapshot.conversations.conversations) {
        const haystack = conv.title ?? '';
        const score = scoreMatch(query, haystack);
        if (score > 0) {
          results.push({
            snapshotId: entry.id,
            snapshotTimestamp: entry.timestamp,
            type: 'conversation',
            content: haystack,
            context: extractContext(query, haystack),
            score,
            path: conv.path,
          });
        }
      }
    }

    if (includeKnowledge) {
      for (const doc of snapshot.memory.knowledge) {
        const haystack = doc.filename;
        const score = scoreMatch(query, haystack);
        if (score > 0) {
          results.push({
            snapshotId: entry.id,
            snapshotTimestamp: entry.timestamp,
            type: 'knowledge',
            content: haystack,
            context: undefined,
            score,
            path: doc.path,
          });
        }
      }
    }
  }

  // Keep pagination stable when several matches have the same relevance.
  // Snapshot ids are content-addressed, so they provide a deterministic final
  // tie-breaker even when index or storage iteration order changes.
  results.sort((a, b) =>
    b.score - a.score ||
    b.snapshotTimestamp.localeCompare(a.snapshotTimestamp) ||
    a.snapshotId.localeCompare(b.snapshotId) ||
    a.path.localeCompare(b.path),
  );
  const pageResults = results.slice(offset, offset + limit);
  const nextOffset = offset + pageResults.length;
  return {
    results: pageResults,
    total: results.length,
    offset,
    limit,
    // Do not advertise a continuation that would repeat the result at the
    // maximum reachable offset. Once a page includes that boundary, later
    // matches are intentionally inaccessible because offsets are bounded.
    hasMore: offset < MAX_OFFSET && nextOffset <= MAX_OFFSET && nextOffset < results.length,
  };
}

/** Preserve the original array-returning API for SDK callers. */
export async function searchSnapshots(
  query: string,
  config: SaveStateConfig,
  options?: SearchOptions,
): Promise<SearchResult[]> {
  const page = await searchSnapshotsPage(query, config, options);
  return page.results;
}

/**
 * Simple text relevance scoring.
 * Returns a score between 0 and 1.
 */
export function scoreMatch(query: string, content: string): number {
  // Callers outside the CLI can pass user-entered whitespace too. Normalize it
  // here so API and CLI searches rank the same way.
  const lowerQuery = query.trim().toLowerCase();
  const lowerContent = content.toLowerCase();
  // Imported conversations commonly preserve line wrapping. Treat runs of
  // whitespace as a single separator so a phrase remains searchable when its
  // words cross a newline or other formatting boundary.
  const normalizedQuery = lowerQuery.replace(/\s+/g, ' ');
  const normalizedContent = lowerContent.replace(/\s+/g, ' ');

  // An empty query is not a match, even when the content is empty. The CLI
  // rejects blank queries, but this helper is public to SDK callers too.
  if (lowerQuery.length === 0) return 0;

  if (!normalizedContent.includes(normalizedQuery)) {
    // Allow partial word-level matches when full phrase is absent.
    const words = lowerQuery.split(/\s+/).filter(Boolean);
    if (words.length === 0) return 0;
    let matched = 0;
    for (const word of words) if (lowerContent.includes(word)) matched++;
    if (matched === 0) return 0;
    return (matched / words.length) * 0.4;
  }

  if (normalizedContent === normalizedQuery) return 1;

  const words = lowerQuery.split(/\s+/).filter(Boolean);
  let matchedWords = 0;
  for (const word of words) if (lowerContent.includes(word)) matchedWords++;
  const wordScore = words.length > 0 ? matchedWords / words.length : 0;

  const position = normalizedContent.indexOf(normalizedQuery);
  const positionScore = Math.max(0, 1 - position / Math.max(normalizedContent.length, 1));

  return wordScore * 0.7 + positionScore * 0.3;
}

/**
 * Build a Set of memory entry ids that appear in the snapshot's search
 * index for at least one query token. Returns `null` when no index is
 * available (legacy snapshots) so the caller falls back to a full scan.
 *
 * Matching is substring against index tokens — the brute-force scorer
 * uses `String.includes`, so "cocktail" must still match content that
 * tokenized to "cocktails". This is still O(distinct_tokens) per query,
 * which is dramatically smaller than scanning every memory body.
 *
 * If the query tokenizes to nothing (e.g. only punctuation), we return
 * null so the caller falls back to brute-force behavior.
 */
function buildMemoryIdFilter(query: string, snapshot: Snapshot): Set<string> | null {
  const idx = snapshot.searchIndex;
  if (!idx) return null;
  // Unknown index formats must not silently filter out valid memories. Older
  // or future archives can still be searched safely with the brute-force path.
  if (idx.version !== SEARCH_INDEX_VERSION) return null;
  // Search indexes live inside user archives, so tolerate malformed current
  // versions too. A bad pre-filter must never make otherwise searchable data
  // unavailable.
  if (!idx.tokens || typeof idx.tokens !== 'object' || Array.isArray(idx.tokens)) return null;

  // The scorer intentionally supports one-character partial terms, while the
  // index drops tokens shorter than two characters. Falling back here avoids
  // turning that scoring behavior into a false negative for indexed archives.
  const queryWords = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (queryWords.some((word) => word.length < 2)) return null;

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return null;

  const ids = new Set<string>();
  for (const indexToken of Object.keys(idx.tokens)) {
    let hit = false;
    for (const q of queryTokens) {
      if (indexToken.includes(q) || q.includes(indexToken)) {
        hit = true;
        break;
      }
    }
    if (!hit) continue;
    const postings = idx.tokens[indexToken];
    if (!Array.isArray(postings)) continue;
    for (const posting of postings) {
      if (
        posting &&
        typeof posting === 'object' &&
        posting.type === 'memory' &&
        typeof posting.sourceId === 'string'
      ) {
        ids.add(posting.sourceId);
      }
    }
  }
  return ids;
}

function extractContext(query: string, content: string): string | undefined {
  const normalizedQuery = query.trim().replace(/\s+/g, ' ');
  const words = normalizedQuery.split(' ').filter(Boolean);
  const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const phrase = words.map(escapeRegExp).join('\\s+');
  const match = phrase ? new RegExp(phrase, 'i').exec(content) : null;
  let idx = match?.index ?? -1;
  let matchLength = match?.[0].length ?? normalizedQuery.length;
  if (idx === -1) {
    // scoreMatch also supports partial word matches; anchor context to the
    // first matching query word so those results remain useful to callers.
    const word = words.find((candidate) =>
      new RegExp(escapeRegExp(candidate), 'i').test(content),
    );
    if (!word) return undefined;
    const wordMatch = new RegExp(escapeRegExp(word), 'i').exec(content);
    if (!wordMatch || wordMatch.index === undefined) return undefined;
    idx = wordMatch.index;
    matchLength = wordMatch[0].length;
  }
  if (idx === -1) return undefined;
  const start = Math.max(0, idx - CONTEXT_RADIUS);
  const end = Math.min(content.length, idx + matchLength + CONTEXT_RADIUS);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return `${prefix}${content.slice(start, end)}${suffix}`;
}
