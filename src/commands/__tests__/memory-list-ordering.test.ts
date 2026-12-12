import { describe, expect, it } from 'vitest';
import { parseMemoryListSort, resolveMemoryListOrdering, validateMemoryListOrdering } from '../memory-cli.js';

describe('savestate memory list ordering', () => {
  it('allows either ordering flag independently', () => {
    expect(() => validateMemoryListOrdering(true, false)).not.toThrow();
    expect(() => validateMemoryListOrdering(false, true)).not.toThrow();
    expect(() => validateMemoryListOrdering(undefined, undefined)).not.toThrow();
  });

  it('rejects contradictory ordering flags', () => {
    expect(() => validateMemoryListOrdering(true, true)).toThrow(
      'Cannot use --oldest-first and --reverse together; choose one ordering flag.',
    );
  });

  it('supports an explicit sort selector for scripting', () => {
    expect(parseMemoryListSort(' important ')).toBe('important');
    expect(parseMemoryListSort(' recent ')).toBe('newest');
    expect(parseMemoryListSort(' latest ')).toBe('newest');
    expect(parseMemoryListSort(' most recent ')).toBe('newest');
    expect(parseMemoryListSort(' most-recent ')).toBe('newest');
    expect(parseMemoryListSort(' most_recent ')).toBe('newest');
    expect(parseMemoryListSort(' most recent first ')).toBe('newest');
    expect(parseMemoryListSort(' most-recent-first ')).toBe('newest');
    expect(parseMemoryListSort(' most_recent_first ')).toBe('newest');
    expect(parseMemoryListSort(' newest-first ')).toBe('newest');
    expect(parseMemoryListSort(' newest first ')).toBe('newest');
    expect(parseMemoryListSort(' latest first ')).toBe('newest');
    expect(parseMemoryListSort(' recent first ')).toBe('newest');
    expect(parseMemoryListSort(' oldest-first ')).toBe('oldest');
    expect(parseMemoryListSort(' oldest first ')).toBe('oldest');
    expect(parseMemoryListSort(' least recent ')).toBe('oldest');
    expect(parseMemoryListSort(' earliest ')).toBe('oldest');
    expect(parseMemoryListSort(' earliest-first ')).toBe('oldest');
    expect(parseMemoryListSort(' earliest first ')).toBe('oldest');
    expect(parseMemoryListSort(' importance ')).toBe('important');
    expect(parseMemoryListSort(' priority ')).toBe('important');
    expect(parseMemoryListSort(' important-first ')).toBe('important');
    expect(parseMemoryListSort(' important_first ')).toBe('important');
    expect(parseMemoryListSort(' important first ')).toBe('important');
    expect(parseMemoryListSort(' most important ')).toBe('important');
    expect(parseMemoryListSort(' most important first ')).toBe('important');
    expect(parseMemoryListSort(' high priority ')).toBe('important');
    expect(parseMemoryListSort(' high priority first ')).toBe('important');
    expect(parseMemoryListSort(' highest priority ')).toBe('important');
    expect(parseMemoryListSort(' highest priority first ')).toBe('important');
    expect(parseMemoryListSort(' top priority ')).toBe('important');
    expect(parseMemoryListSort(' top priority first ')).toBe('important');
    expect(parseMemoryListSort(' high_priority ')).toBe('important');
    expect(parseMemoryListSort(' high_priority_first ')).toBe('important');
    expect(parseMemoryListSort(' highest_priority ')).toBe('important');
    expect(parseMemoryListSort(' highest_priority_first ')).toBe('important');
    expect(parseMemoryListSort(' top-priority ')).toBe('important');
    expect(parseMemoryListSort(' top-priority-first ')).toBe('important');
    expect(parseMemoryListSort(' top_priority ')).toBe('important');
    expect(parseMemoryListSort(' top_priority_first ')).toBe('important');
    expect(parseMemoryListSort(' high-priority ')).toBe('important');
    expect(parseMemoryListSort(' high-priority-first ')).toBe('important');
    expect(parseMemoryListSort(' highest-priority-first ')).toBe('important');
    expect(parseMemoryListSort(' modified ')).toBe('updated');
    expect(parseMemoryListSort(' edited ')).toBe('updated');
    expect(parseMemoryListSort(' changed ')).toBe('updated');
    expect(parseMemoryListSort(' recently updated ')).toBe('updated');
    expect(parseMemoryListSort(' recently-updated ')).toBe('updated');
    expect(parseMemoryListSort(' recently_updated ')).toBe('updated');
    expect(parseMemoryListSort(' newly updated ')).toBe('updated');
    expect(parseMemoryListSort(' newly-updated ')).toBe('updated');
    expect(parseMemoryListSort(' newly_updated ')).toBe('updated');
    expect(parseMemoryListSort(' newly modified ')).toBe('updated');
    expect(parseMemoryListSort(' newly-modified ')).toBe('updated');
    expect(parseMemoryListSort(' newly_modified ')).toBe('updated');
    expect(parseMemoryListSort(' modified first ')).toBe('updated');
    expect(parseMemoryListSort(' modified-first ')).toBe('updated');
    expect(parseMemoryListSort(' modified_first ')).toBe('updated');
    expect(parseMemoryListSort(' changed first ')).toBe('updated');
    expect(parseMemoryListSort(' changed-first ')).toBe('updated');
    expect(parseMemoryListSort(' changed_first ')).toBe('updated');
    expect(parseMemoryListSort(' last updated ')).toBe('updated');
    expect(parseMemoryListSort(' last-updated ')).toBe('updated');
    expect(parseMemoryListSort(' last edited ')).toBe('updated');
    expect(parseMemoryListSort(' last-edited ')).toBe('updated');
    expect(parseMemoryListSort(' last changed ')).toBe('updated');
    expect(parseMemoryListSort(' last-changed ')).toBe('updated');
    expect(parseMemoryListSort(' last modified ')).toBe('updated');
    expect(parseMemoryListSort(' last-modified ')).toBe('updated');
    expect(parseMemoryListSort(' recently updated ')).toBe('updated');
    expect(parseMemoryListSort(' updated-first ')).toBe('updated');
    expect(parseMemoryListSort(' updated first ')).toBe('updated');
    expect(parseMemoryListSort(' edited first ')).toBe('updated');
    expect(parseMemoryListSort(' most recently updated ')).toBe('updated');
    expect(parseMemoryListSort(' most-recently-updated ')).toBe('updated');
    expect(parseMemoryListSort(' most_recently_updated ')).toBe('updated');
    expect(parseMemoryListSort(' recently edited ')).toBe('updated');
    expect(parseMemoryListSort(' recently-edited ')).toBe('updated');
    expect(parseMemoryListSort(' recently_edited ')).toBe('updated');
    expect(parseMemoryListSort(' most recently edited ')).toBe('updated');
    expect(parseMemoryListSort(' most-recently-edited ')).toBe('updated');
    expect(parseMemoryListSort(' most_recently_edited ')).toBe('updated');
    expect(parseMemoryListSort(' recently changed ')).toBe('updated');
    expect(parseMemoryListSort(' recently-changed ')).toBe('updated');
    expect(parseMemoryListSort(' recently_changed ')).toBe('updated');
    expect(parseMemoryListSort(' recently changed first ')).toBe('updated');
    expect(parseMemoryListSort(' recently-changed-first ')).toBe('updated');
    expect(parseMemoryListSort(' recently_changed_first ')).toBe('updated');
    expect(parseMemoryListSort(' most recently changed ')).toBe('updated');
    expect(parseMemoryListSort(' most-recently-changed ')).toBe('updated');
    expect(parseMemoryListSort(' most_recently_changed ')).toBe('updated');
    expect(parseMemoryListSort(' most recently changed first ')).toBe('updated');
    expect(parseMemoryListSort(' most-recently-changed-first ')).toBe('updated');
    expect(parseMemoryListSort(' most_recently_changed_first ')).toBe('updated');
    expect(parseMemoryListSort(' recently modified ')).toBe('updated');
    expect(parseMemoryListSort(' recently-modified ')).toBe('updated');
    expect(parseMemoryListSort(' recently_modified ')).toBe('updated');
    expect(parseMemoryListSort(' most recently modified ')).toBe('updated');
    expect(parseMemoryListSort(' most-recently-modified ')).toBe('updated');
    expect(parseMemoryListSort(' most_recently_modified ')).toBe('updated');
    expect(parseMemoryListSort(' needs-confirmation ')).toBe('freshness');
    expect(parseMemoryListSort(' attention ')).toBe('freshness');
    expect(parseMemoryListSort(' needs_confirmation ')).toBe('freshness');
    expect(parseMemoryListSort(' needs-attention ')).toBe('freshness');
    expect(parseMemoryListSort(' needs_attention ')).toBe('freshness');
    expect(parseMemoryListSort(' needs confirmation ')).toBe('freshness');
    expect(parseMemoryListSort(' needs attention first ')).toBe('freshness');
    expect(parseMemoryListSort(' needs confirmation ')).toBe('freshness');
    expect(parseMemoryListSort(' needs   attention ')).toBe('freshness');
    expect(parseMemoryListSort(' needs\nconfirmation first ')).toBe('freshness');
    expect(parseMemoryListSort(' needs confirmation first ')).toBe('freshness');
    expect(parseMemoryListSort(' needs-confirmation-first ')).toBe('freshness');
    expect(parseMemoryListSort(' needs_confirmation_first ')).toBe('freshness');
    expect(parseMemoryListSort(' freshness-first ')).toBe('freshness');
    expect(parseMemoryListSort(' freshness first ')).toBe('freshness');
    expect(resolveMemoryListOrdering('oldest', undefined, undefined, undefined)).toEqual({
      oldestFirst: true,
      importantFirst: false,
      freshnessFirst: false,
      updatedFirst: false,
    });
    expect(resolveMemoryListOrdering(undefined, false, false, true)).toEqual({
      oldestFirst: false,
      importantFirst: true,
      freshnessFirst: false,
      updatedFirst: false,
    });
    expect(resolveMemoryListOrdering('freshness', undefined, undefined, undefined)).toEqual({
      oldestFirst: false,
      importantFirst: false,
      freshnessFirst: true,
      updatedFirst: false,
    });
    expect(resolveMemoryListOrdering('updated', undefined, undefined, undefined)).toEqual({
      oldestFirst: false,
      importantFirst: false,
      freshnessFirst: false,
      updatedFirst: true,
    });
  });

  it('rejects invalid or ambiguous sort selectors', () => {
    expect(() => parseMemoryListSort('current')).toThrow('Invalid --sort value "current"');
    expect(() => parseMemoryListSort('current')).toThrow('needs confirmation');
    expect(() => resolveMemoryListOrdering('newest', false, false, true)).toThrow(
      'Cannot use --sort with ordering flags',
    );
  });
});
