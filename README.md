# ⚡ SaveState

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-savestatedev-savestate-3f2b3ec5/badge.svg)](https://www.tensorblock.co/mcp/servers/github-savestatedev-savestate-3f2b3ec5)

### Your AI's memory. Yours.

**The portable, encrypted memory layer for every AI you use.**

> ChatGPT keeps your memory. Claude keeps your memory. Gemini keeps your memory.
> **You don't.** SaveState fixes that.

---

## The Problem

Every AI you use is building a model of you — your preferences, history, projects, voice. Each platform locks that memory up in its own silo. There is no portability, no audit trail, no encryption boundary the user controls. If a service changes its API, you switch platforms, or your account is suspended, **everything that AI learned about you is gone.**

Worse: even within a single platform, "memory" is shallow. 1M-token context windows don't fix it — research shows reliable recall drops below 50% past 256K. Your assistant forgets what you told it last month.

## The Solution

SaveState is the cross-platform memory layer you control. One encrypted, searchable, portable archive for everything your AIs know about you.

```bash
export SAVESTATE_PASSPHRASE="your-passphrase"   # required, 8+ characters; never stored
npx @savestate/cli init                          # one-time: encryption + storage
npx @savestate/cli snapshot                      # capture state from any platform
npx @savestate/cli search "cocktail recs"        # full-text across every snapshot
npx @savestate/cli search "cocktail recs" --page 2 --page-size 20  # next result page
npx @savestate/cli restore latest --to claude    # move state between platforms
npx @savestate/cli mcp                           # serve memory to Claude Code / Cursor / Codex
```

Think of it as **1Password for AI identity**: your data, encrypted with your keys, portable across every platform — backup is just one of the things you can do with it.

## Features

- 🔐 **Encrypted at rest** — AES-256-GCM with scrypt key derivation. Your keys, your data.
- 📦 **Open archive format** — The SaveState Archive Format (SAF) is an open spec. No vendor lock-in.
- 🔌 **Platform adapters** — Works with ChatGPT, Claude, Gemini, Clawdbot, OpenAI Assistants, and more.
- 📊 **Incremental** — Like git — only captures what changed. Full history, tiny storage.
- 💾 **Flexible storage** — Local filesystem (free) or SaveState Cloud (Pro/Team).
- ⏰ **Scheduled backups** — Set it and forget it. Auto-snapshot on your schedule.
- 🖥️ **CLI-first** — Built for developers, with a web dashboard for Pro and Team plans.

## Quick Start

```bash
# Install globally. The package name is @savestate/cli.
# `npm install -g savestate` and `npx savestate` are not published (npm E404).
npm install -g @savestate/cli

# Passphrase is required for snapshot and restore (at least 8 characters).
# init does not prompt when stdin is not a terminal, and it never stores this value.
export SAVESTATE_PASSPHRASE="your-passphrase"

# Initialize in your AI workspace (a Claude Code project with CLAUDE.md works)
cd ~/my-ai-workspace
savestate init

# Save the project
savestate snapshot --label first

# List snapshots
savestate list

# Inspect verifiable proofs created by successful saves
savestate receipts
savestate receipts --json --limit 20
savestate receipts --resource <id> --json
savestate receipts --reverse --limit 20

# After CLAUDE.md changes, put the saved copy back.
# The edited file is kept as CLAUDE.md.bak.
savestate restore latest
```

## Supported Platforms

| Platform | Extract | Restore | Status |
|----------|---------|---------|--------|
| **OpenClaw / Clawdbot / Moltbot** | ✅ | ✅ | **Full support** |
| **OpenAI Assistants API** | ✅ | ✅ | Available |
| **Claude Code** | ✅ | ✅ | Available |
| **ChatGPT** | ✅ | ⚠️ Partial | Available |
| **Claude (consumer)** | ✅ | ⚠️ Partial | Available |
| **Gemini** | ✅ | ⚠️ Limited | Available |
| **Cursor** | ✅ | ✅ | Community (v0.1.0) |
| **Windsurf** | ✅ | ✅ | Community (v0.1.0) |

### OpenClaw Full Backup (v0.3.0+)

The OpenClaw adapter captures your **complete agent state**:

| Component | What's Captured |
|-----------|-----------------|
| **Identity** | SOUL.md, USER.md, AGENTS.md, TOOLS.md, IDENTITY.md |
| **Memory** | MEMORY.md, memory/*.md, memory SQLite databases |
| **Skills** | All SKILL.md files + scripts |
| **Scripts** | personal-scripts/, cron-wrappers/ |
| **Extensions** | Extension configs |
| **Conversations** | All session JSONL files (1000+ sessions) |
| **Gateway Config** | openclaw.json (agent defs, models, routing) |
| **Cron Jobs** | Scheduled tasks and behaviors |
| **Channel State** | Telegram offsets, message continuity |
| **Device Identity** | Device pairing, node relationships |

```bash
# Full backup including semantic memory DBs
savestate snapshot

# Include credentials (channel auth tokens)
savestate snapshot --include-credentials

# Backup specific agent only
savestate snapshot --agent-id main
```

Community adapters welcome! See [Contributing](#contributing).

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  SaveState CLI                    │
│    init · snapshot · restore · list · diff         │
├─────────────────────────────────────────────────┤
│              Adapter Layer                        │
│   clawdbot · chatgpt · claude · openai · custom   │
├─────────────────────────────────────────────────┤
│              Core Engine                          │
│   snapshot · restore · diff · format              │
├─────────────────────────────────────────────────┤
│              Encryption Layer                     │
│   AES-256-GCM · scrypt KDF · integrity check     │
├─────────────────────────────────────────────────┤
│              Storage Backends                     │
│   local · s3 · r2 · b2 · filesystem              │
└─────────────────────────────────────────────────┘
```

### SaveState Archive Format (SAF)

Each snapshot produces a `.saf.enc` file:

```
snapshot.saf.enc (encrypted)
  └── snapshot.tar.gz
       ├── manifest.json           # Version, platform, timestamp, checksum
       ├── identity/
       │   ├── personality.md      # System prompt, SOUL, custom instructions
       │   ├── config.json         # Settings, preferences
       │   └── tools.json          # Tool/plugin configurations
       ├── memory/
       │   ├── core.json           # Platform memory entries
       │   └── knowledge/          # Uploaded docs, RAG sources
       ├── conversations/
       │   ├── index.json          # Conversation list with metadata
       │   └── threads/            # Individual conversation exports
       ├── trace/                  # Askable Echoes trace ledger (optional)
       │   ├── index.json          # Run index + trace schema version
       │   └── runs/               # One JSONL file per run
       └── meta/
           ├── platform.json       # Source platform details
           ├── snapshot-chain.json # Incremental snapshot chain
           └── restore-hints.json  # Platform-specific restore steps
```

### Encryption

```
User passphrase
    → scrypt (N=2^17, r=8, p=1) key derivation
    → 256-bit AES key
    → AES-256-GCM authenticated encryption
    → Integrity verification built into GCM auth tag
```

Your master key is never stored — it's derived from your passphrase each time. Data is encrypted before it leaves your machine.

## CLI Reference

```
savestate init                        Initialize SaveState in current directory
savestate snapshot                    Capture current AI state
  -l, --label <label>                Label for the snapshot
  -t, --tags <tags>                  Comma-separated tags
  -a, --adapter <adapter>            Adapter to use
  -s, --schedule <interval>          Auto-snapshot interval (e.g., 6h)
savestate restore [snapshot-id]       Restore from a snapshot (default: latest)
  --to <platform>                    Restore to different platform
  --dry-run                          Preview without making changes
  --include <categories>             Only restore specific categories
  --tag <tag>                        Restore the newest snapshot with this tag
  --label <label>                    Restore the newest snapshot with this label
savestate list                        List all snapshots
  --format <format>                   Output format: table, pretty, text, human, json, json-summary, or summary
  --json                             Output as JSON
  --json-summary, --summary          Output pagination metadata without snapshot records (implies --json)
  --oldest-first                     Show snapshots from oldest to newest
  --limit <n>, --page-size <n>        Maximum snapshots to show (1–1000)
  --page <n>                          Show a 1-based snapshot page
  --offset <n>                        Skip snapshots after filters (maximum 1000)
  --platform <id>                    Only snapshots recorded from this platform
  --adapter <id>                     Only snapshots recorded by this adapter
  --exclude <ids>                    Exclude snapshots from comma-separated adapters
  --since <date>                     Only snapshots taken after an ISO 8601 date
  --until <date>                     Only snapshots taken before an ISO 8601 date

Date filters exclude legacy snapshot-index entries whose timestamps are malformed;
unfiltered listings still show those entries with an `Unknown date` display value.
  --snapshot <id>                    Show one snapshot by ID
  --tag <tag>                        Only snapshots with this tag
  --label <label>                    Only snapshots with this label

`--reverse` is an alias for `--oldest-first`; pass only one ordering flag.

savestate doctor                     Verify snapshot archives and incremental chains
  --json                             Output per-snapshot diagnoses as JSON
  --adapter <id>                     Only check snapshots from this adapter
  --exclude <ids>                    Skip snapshots from comma-separated adapters
  --snapshot <id>                    Check one snapshot by ID
  --since <date>                     Only check snapshots on or after an ISO 8601 date
  --until <date>                     Only check snapshots on or before an ISO 8601 date
  --tag <tag>                        Only check snapshots with this tag
  --label <label>                    Only check snapshots with this label
  --limit <n>, --page-size <n>       Only check the N most recent snapshots
  --offset <n>                       Skip snapshots after filters

Use `--page-size` as a readable alias for `--limit`; do not combine them. Both
values accept positive integers up to 1000, and `--offset` accepts non-negative
integers up to 1000.

savestate inspect <snapshot-id>       Inspect a snapshot without restoring it
  --limit <n>, --page-size <n>         Only consider the N most recent matching snapshots
  --offset <n>                         Skip snapshots after filters

Use `--page-size` as a readable alias for `--limit`; do not combine them.

savestate receipts                    Inspect proofs created by successful saves
  --format <format>                   Output format: table, pretty, text, human, json, json-summary, or summary
  --limit <n>                         Show up to 1000 receipts (default: 100)
  --page-size <n>                     Readable alias for --limit
  --page <n>                          Show the 1-based receipt page (use with --limit or --page-size; instead of --offset)
  --offset <n>                        Skip receipts before applying --limit in the selected order (default: 0)
  --reverse                           Alias for --oldest-first
  --oldest-first                      Show receipts from oldest to newest
  --type <type>                        Only snapshot, memory, or checkpoint receipts
  --resource-type <type>               Readable alias for --type
  --resource <id>                      Only receipts for one resource ID
  --receipt-id <id>                    Only show one receipt by its unique ID
  --backend <id>                        Only receipts for one storage backend
  --since <date>                        Only receipts saved on or after an ISO 8601 date
  --until <date>                        Only receipts saved on or before an ISO 8601 date
  --verified                           Only receipts whose save verification passed
  --unverified                         Only receipts whose save verification did not pass
  --json                              Output receipt records and pagination metadata as JSON
  --json-summary, --summary             Output pagination metadata without receipt records (implies --json)

JSON receipt output also includes `limit` and its page-oriented alias `pageSize`, plus `total`, `page`, `totalPages`, `remaining`, `nextPage`, and `previousPage`,
`hasMore`, `nextOffset`, `hasPrevious`, and `previousOffset` so scripts can page
through the newest proofs without guessing. `lastPage` and `lastPageOffset` identify
the final available page directly. `latestSavedAt` and `oldestSavedAt`
bound the save timestamps in the matching collection, or are `null` when it is empty.
`--reverse` is an alias for `--oldest-first`; pass only one of the ordering flags.
`shownBytes` and `averageShownBytes` describe the current page, while `totalBytes`
and `averageTotalBytes` describe the complete filtered collection. Use `--verified`
or `--unverified` to scope both the receipt records and these collection totals.
`byteSummary` provides the same four values formatted for display, while
`backendByteSummary` and `shownBackendByteSummary` provide display-ready encrypted
byte totals grouped by backend. The exact numeric byte fields remain unchanged.
The pagination envelope also exposes `maxOffset` (1000), the highest supported
offset for bounded receipt queries.
`totalPages`, `lastPage`, `lastPageOffset`, `nextOffset`, and `suggestedOffset`
are capped at that ceiling, so clients never receive a navigation target that
the CLI will reject.
The `filters` object repeats the normalized type, resource, backend, date, and verification filters
so audit consumers can log or replay the exact query without reconstructing individual fields.
`verifiedPercentage` and `shownVerifiedPercentage` expose the verified-share percentage
for the matching collection and visible page (or `0` when the relevant set is empty).
When SaveState is not initialized, `--json` and `--json-summary` still return a
page-compatible empty envelope with `initialized: false`, so scripts can inspect
receipt state without parsing a human error.
Initialized receipt responses include the matching `initialized: true` discriminator
so consumers can distinguish an empty collection from an uninitialized workspace.
`contentIncluded` is `true` for `--json` and `false` for `--json-summary`, so consumers can
distinguish an intentionally omitted `receipts` array from an empty result.
The same `emptyReason` values are preserved before initialization: `collection` for an
unfiltered empty store, `filter` for an unmatched filter, and `receipt` for a missing
`--receipt-id` lookup.
When `--receipt-id` matches nothing, `emptyReason` is `"receipt"`; an unfiltered empty
collection remains `"collection"`, a non-ID filter with no matches is `"filter"`, and an
out-of-range page is `"page"`.
Human-readable receipt lines include both hashes and the storage backend/location for manual verification.
Receipt listings also summarize encrypted bytes for the visible page and the filtered collection.
Human-readable listings include encrypted-byte totals grouped by storage backend.
Human-readable receipt lines label both the save completion and receipt creation timestamps
to make audit timing explicit.
JSON receipt output includes `resourceCounts` for the matching collection and
`shownResourceCounts` for the visible page.
The `order` field labels the result as `newest-first` or `oldest-first` alongside
the legacy-compatible `oldestFirst` boolean.
JSON receipt output includes `backendCounts` for the matching collection and
`shownBackendCounts` for the visible page.
`backendBytes` and `shownBackendBytes` provide the encrypted-byte totals by
storage backend for the matching collection and visible page. The corresponding
`backendBytePercentages` and `shownBackendBytePercentages` fields expose each
backend's share of those byte totals (or `0` when the relevant total is empty).
When a filtered receipt collection is empty, the human-readable message echoes the active
filters so an audit command can be corrected without reconstructing its arguments.
Use `--since` and `--until` to scope receipts by their saved timestamp; date-only values
use UTC day boundaries and are preserved in pagination guidance and JSON metadata.

### ACL pagination

Bound Active Commitment Layer (ACL) output with the same readable page-size alias:

```bash
savestate acl list --state active --page-size 20 --json-summary
savestate acl verify --id <commitment-id> --verifier reviewer-1 --approve --page-size 5
```

`--page-size` is an alias for `--limit` on `acl propose`, `acl verify`, `acl gate`,
and `acl list`. Use one page-size option at a time; combining `--limit` and
`--page-size` is rejected. ACL list pages can also use `--page` for 1-based
navigation (with `--limit` or `--page-size`), or `--offset` for raw-offset
navigation. These modes are mutually exclusive. The `--json-summary` (or
`--summary`) pagination envelope reports the resolved offset and next-page
metadata.

### Identity pagination

Inspect or script the agent identity with bounded pages:

```bash
savestate identity show --page 2 --page-size 20 --json
savestate identity schema --page 2 --page-size 10 --json
```

`--page` is 1-based, and `--page-size` is a readable alias for `--limit`. Use
`--offset` instead for an explicit zero-based skip; do not combine it with
`--page` or combine `--limit` with `--page-size`.

`savestate list --json` returns an object with `contentIncluded: true` and a
summary object with `found` indicating whether
the current page contains snapshots, alongside `total`, `shown`, `offset`,
`limit`, and `entries`. When a page is empty, `emptyReason` distinguishes an
empty collection from a stale offset, and `suggestedOffset` identifies the
nearest page to retry. The response also includes `page`, `pageSize`,
`totalPages`, `lastPage`, `lastPageOffset`, `previousPage`, `nextPage`, and `maxOffset` (the highest supported offset, currently 1000).
The `isLastPage` boolean is true when the current page has no supported next page.
The `guidance` object gives paginated scripts the next machine-readable step:
`action` is `next`, `previous`, `retry`, or `none`; `offset` is the value
to pass to the next request and `page` is its one-based `--page` equivalent
(both are `null` when no navigation is available).
Before initialization, the
response keeps a page-compatible shape with `shown: 0`,
`emptyReason: "collection"`, and `entries: []`.
When the requested snapshot cannot be found, `found` is `false` and
`emptyReason` is `"snapshot"`, so clients can distinguish a missing snapshot
from an initialized snapshot with no matching memories. Missing snapshots still
return `entries: []` so consumers can iterate the list shape without branching.
Legacy tag whitespace and case-insensitive duplicate tags are removed from JSON entries, while
filter metadata is emitted in its normalized, de-duplicated form.

Use `--page-size` as a readable alias for `--limit` when paging snapshots, for example
`savestate list --page-size 20 --offset 20`.

Use `--page` for one-based navigation when a stable page size is more convenient:
`savestate list --page 2 --page-size 20 --json`. `--page` and `--offset` are mutually
exclusive; both forms keep the supported offset ceiling visible in JSON navigation metadata.

Use `savestate list --json-summary` (or its `--summary` alias) when a script needs the same pagination and filter metadata
without loading snapshot payload fields. It omits `entries` while preserving `found`, `total`,
`shown`, `remaining`, `maxOffset`, `hasMore`, `nextOffset`, `previousPage`, `nextPage`, and the normalized
`filters` envelope.
Summary output sets `contentIncluded: false`, so consumers can select the response
shape without inferring it from the presence of `entries`.

`savestate memory list --json` includes `bySource` and `shownBySource` counts alongside the
tier and freshness summaries. Source keys are trimmed and grouped case-insensitively, preserving
the first spelling seen so scripts can summarize platform coverage without rescanning entries.
It also includes `sourcePercentages` and `shownSourcePercentages`, with percentage shares for the
matching collection and visible page.
The envelope also includes `filterSummary`, a normalized human-readable string such as
`source=claude-code, tags=[Work], min-importance=0.8`, or `null` when no filters are active.
Use it when displaying the exact scope of a saved or forwarded result without reconstructing
the filter labels from the normalized `filters` object.
Table output also shows matching-collection source totals and, when paginated, source totals for
the rows on the visible page. Human-readable summaries show the first eight source labels and
compactly report any additional sources; JSON counts remain complete.

Use `--freshness active`, `--freshness stale`, or `--freshness needs_confirmation` to narrow
memory results to entries that are current, past their soft TTL, or due for re-verification.
The CLI also accepts `needs-confirmation`, `needs confirmation`, or `needs-attention`; JSON output keeps the stable `needs_confirmation`
state name for scripts.

Table output also shows matching-collection tier totals and, when paginated, a `Page Tiers` line
for the rows currently visible. This makes it possible to see whether a filtered page is weighted
toward hot (L1), working (L2), or archive (L3) memory without opening JSON output.

The same JSON response includes `importance` and `shownImportance` objects with numeric `min`,
`max`, and `average` values for the matching collection and visible page. Empty collections or
pages use `null` for each value; memories without a valid score use the default `0.5`.

Table output shows pinned memories as both a count and percentage, for example `2 of 10 (20%)`,
for the matching collection and the visible page.

The JSON response exposes the same values as numeric `pinnedPercentage` and
`shownPinnedPercentage` fields. The first uses all memories matching the filters; the second
uses only the current page. Both return `0` when their collection is empty.

Table output also shows matching-collection namespace totals and, when paginated, namespace
totals for the rows on the visible page. Namespace summaries show the first eight non-empty
namespace labels, compactly report any additional namespaces, and include unassigned memories.

The same envelope includes `byNamespace` and `shownByNamespace` counts for non-empty memory
namespaces. Namespace keys are trimmed and grouped case-insensitively, preserving the first
spelling seen; unassigned memories are omitted from these aggregates.

`savestate memory explain <query> --json` exposes the same namespace aggregates for the matching
results and the current page, plus `unassignedNamespaceCount` and
`shownUnassignedNamespaceCount` so consumers can distinguish scoped results from unassigned
memory without rescanning the result list.

The same explain response includes `sourcePercentages` and `shownSourcePercentages`, while
human-readable output shows matching and visible-page source summaries alongside namespace totals.

Explain results accept bounded pagination controls: `--limit` sets the page size (default 10,
maximum 1000) and `--offset` continues through results (0-1000). Invalid values fail before
encrypted storage is opened, giving automation a safe input-validation boundary.

Human-readable `memory explain` output shows a compact namespace summary for matching results and,
when pagination hides results, a second summary for the visible page. Both include an unassigned
count when applicable.

The same JSON envelope includes `page` and `totalPages`, with unbounded results reported as a
single page when entries exist (or zero pages when the collection is empty).
It also includes `lastPageOffset` and `isLastPage`; pagination stops at the supported
`maxOffset` ceiling instead of advertising an unreachable next page.

Use `savestate memory list --json-summary` when a script needs the same pagination, filters, and
aggregate metadata without copying memory content into logs or downstream payloads. It preserves
the `entries` metadata shape and omits only each entry's `content` field. The response sets
`contentIncluded: false`—including when the requested snapshot is missing—so consumers can detect
the redacted mode without inspecting entries. For example, a page can be safely forwarded to a
dashboard while retaining navigation and ranking metadata:

```json
{
  "shown": 2,
  "remaining": 8,
  "nextOffset": 2,
  "contentIncluded": false,
  "entries": [{ "id": "memory-1", "importance": 0.9, "source": "chatgpt" }]
}
```

Memory JSON also includes `previousPage` and `nextPage` alongside the offset fields. These are
one-based page numbers (or `null` when unavailable), so page-oriented consumers can follow
navigation without recalculating from `pageSize`.

Consumers should use `nextOffset` (or the `guidance` object) for continuation rather than
calculating offsets from the number of returned entries.

For a shorter interactive command, `savestate memory list --summary` is an alias for
`--json-summary`.

Use `--format table`, `--format json`, `--format json-summary`, or the shorter
`--format summary` alias when a script or wrapper
needs to select the output shape explicitly. The JSON formats are equivalent to `--json` and
`--json-summary`; legacy flags may be used alone, but combining them with a different explicit
format is rejected to avoid silently changing a caller's output contract. For human-readable
output, `--format human`, `--format pretty`, and `--format text` are aliases for `--format table`:

```bash
savestate memory list --format json --limit 20
savestate memory list --format json-summary --page 2 --page-size 20
```

Use `--page-size` as a readable alias for `--limit` when paging memory lists or explain
results. The two option names are mutually exclusive; both commands default to their
existing page sizes when neither is provided.

Memory explain also accepts `--format table`, `--format json`, or `--format json-summary`,
so wrappers can choose the same explicit output contract as memory list.

Paginated JSON also includes `guidance`, a small machine-readable next step: `next`, `previous`,
or `retry` with the recommended offset, or `none` when no navigation action is available.

Filter by a source id or the human-readable source label with `--source`. Matching is
case-insensitive, and repeated whitespace is normalized so labels copied from output remain
usable:

```bash
savestate memory list --source "Chat GPT"
savestate memory explain "inbox preference" --source "claude  code" --json
```

Namespace filters accept the same case-insensitive matching behavior after trimming, so a
namespace copied from metadata remains usable even when its letter casing differs:

```bash
savestate memory list --namespace ORG:APP:AGENT --json-summary
```

Use `--content` to match a case-insensitive phrase inside memory content. Repeated whitespace
and line breaks are normalized for both matching and JSON filter metadata, so text copied from a
formatted conversation remains searchable and reproducible:

```bash
savestate memory list --content "preferred editor" --json-summary
```

Use `--unassigned` with `memory list` or `memory explain` to show only memories
without an assigned namespace. It cannot be combined with `--namespace`.

Use `--freshness` to narrow results by verification state: `active` is within its soft TTL,
`stale` is past the soft TTL but still usable, and `needs_confirmation` has reached its hard
TTL or has no usable verification timestamp. The CLI also accepts `needs-confirmation` and
`needs confirmation` and `needs-attention` for the last state; JSON output always uses the underscore spelling.

```bash
savestate memory list --freshness needs-confirmation --json-summary
```

Phrase-style filters must be quoted:

```bash
savestate memory list --freshness "needs confirmation" --json-summary
```

Use `--important-first` to put the highest-importance memories at the top of a list. Equal
importance scores keep the normal creation-date ordering; combine it with `--oldest-first` when
older memories should win ties:

```bash
savestate memory list --important-first --limit 5
```

For scripts, `--sort newest|latest|recent|most recent|most-recent|most_recent|most recent first|most-recent-first|most_recent_first|oldest|earliest|important|importance|priority|important-first|important_first|important first|most important first|updated|modified|edited|changed|last updated|last-updated|last edited|last-edited|last changed|last-changed|last modified|last-modified|recently updated|recently-updated|recently_updated|newly updated|newly-updated|newly_updated|most recently updated|most-recently-updated|most_recently_updated|recently edited|recently-edited|recently_edited|most recently edited|most-recently-edited|most_recently_edited|recently changed|recently-changed|recently_changed|recently changed first|recently-changed-first|recently_changed_first|most recently changed|most-recently-changed|most_recently_changed|most recently changed first|most-recently-changed-first|most_recently_changed_first|recently modified|recently-modified|recently_modified|newly modified|newly-modified|newly_modified|most recently modified|most-recently-modified|most_recently_modified|freshness|attention|needs-confirmation|needs_confirmation|needs-attention|needs_attention|needs attention|needs confirmation|needs attention first|needs confirmation first|needs-confirmation-first|needs_confirmation_first` is a single explicit ordering selector.
`latest`, `recent`, `most recent`, `most-recent`, `most_recent`, `most recent first`, `most-recent-first`, and `most_recent_first` are aliases for `newest`; `earliest` is an alias for `oldest`; `importance`, `priority`, `important-first`,
`important_first`, `important first`, `most important`, `most important first`, `high priority`,
`highest priority`, `high priority first`, `highest priority first`, `top priority`, `top priority first`, `high_priority`, `high_priority_first`, `highest_priority`, `highest_priority_first`, `high-priority`, `high-priority-first`, `top-priority`, `top-priority-first`, `top_priority`, `top_priority_first`, `highest-priority`, and `highest-priority-first` are aliases for `important`;
`modified`, `edited`, `changed`, `last updated`, `last-updated`, `last edited`, `last-edited`, `last changed`, `last-changed`, `last modified`, `last-modified`, `recently updated`, `recently-updated`, `recently_updated`, `newly updated`, `newly-updated`, `newly_updated`, `most recently updated`, `most-recently-updated`, `most_recently_updated`, `recently edited`, `recently-edited`, `recently_edited`, `most recently edited`, `most-recently-edited`, `most_recently_edited`, `recently changed`, `recently-changed`, `recently_changed`, `recently changed first`, `recently-changed-first`, `recently_changed_first`, `most recently changed`, `most-recently-changed`, `most_recently_changed`, `most recently changed first`, `most-recently-changed-first`, `most_recently_changed_first`, `recently modified`, `recently-modified`, `recently_modified`, `newly modified`, `newly-modified`, `newly_modified`, `most recently modified`, `most-recently-modified`, and `most_recently_modified` are aliases for `updated`; `attention`, `needs-confirmation`, `needs_confirmation`, `needs-attention`, `needs_attention`, `needs attention`, `needs confirmation`, `needs attention first`, `needs confirmation first`, `needs-confirmation-first`, and `needs_confirmation_first` are aliases for `freshness`;
The additional `modified first`, `modified-first`, `modified_first`, `changed first`, `changed-first`, and `changed_first` spellings are also aliases for `updated`.
The `most recently changed first`, `most-recently-changed-first`, and `most_recently_changed_first` spellings are aliases for `updated` as well.
updated ordering surfaces recently edited memories first,
using creation time and then the stable memory id to break ties. `freshness` puts memories needing
confirmation first, then stale, then active, breaking ties by importance and recency. It cannot
be combined with the ordering flags above.

`--oldest-first` and its `--reverse` alias are mutually exclusive; use either ordering flag, not both.

Use `--min-importance` and `--max-importance` to keep only memories within an importance-score
range (inclusive). Memories without a valid score use the default `0.5` value:

```bash
savestate memory list --min-importance 0.8 --max-importance 1 --json
```

Use `--since` and `--until` to inspect a time window. ISO date-only values are interpreted in UTC;
`--since 2026-10-01` starts at midnight, while `--until 2026-10-01` includes the full day. The
filters apply before pagination, so the JSON totals and `--offset` navigation stay scoped to the
selected window:

```bash
savestate memory list --since 2026-10-01 --until 2026-10-31 --json-summary
```

savestate search <query>              Search across snapshot contents
  --format <format>                  Output format: table, pretty, text, human, json, json-summary, or summary
  --type <types>                     Limit to memory, conversation, identity, or knowledge
  --exclude <types>                  Skip memory, conversation, identity, or knowledge
  --since <date>                     Only search snapshots taken on or after an ISO 8601 date
  --until <date>                     Only search snapshots taken on or before this date (date-only values include the full UTC day)
  --snapshot <id>                    Search within one snapshot
  --adapter <id>                     Only search snapshots from this adapter
  --tag <tag>                        Only search snapshots with this tag
  --label <label>                    Only search snapshots with this label
  --offset <n>                       Skip ranked results before applying --limit
  --page <n>                         Read a 1-based result page (instead of --offset)
  --limit <n>                        Max results to show (default 20)
  --page-size <n>                    Readable alias for --limit
  --json                             Output results as JSON
  --json-summary, --summary          Output results with pagination and filter metadata

savestate worktrail [path]            Harvest tagged handoff context
  --kind <kind>                       Only show next, verify, why, or depends tags
  --changed-since <ref>               Rank tags in files changed since a git ref first
  --include-generated                 Include generated/cache trees (dependencies and vendor remain excluded)
  --limit <n>                          Maximum number of handoff tags to show (positive integer up to 1000)
  --page-size <n>                      Readable alias for --limit
  --page <n>                           Show a 1-based page (requires --limit or --page-size)
  --offset <n>                         Skip handoff tags before applying --limit (0-1000)
  --format <format>                   Output format: table, markdown, pretty, text, human, json, json-summary, or summary
  --json                              Output tags as JSON
  --json-summary, --summary            Output tags with pagination metadata as JSON
  -o, --output <path>                 Write the resume sheet to a file

`--json-summary` includes bounded pagination guidance (`nextOffset`,
`previousOffset`, `suggestedOffset`, and `guidance`) so scripts can recover from
an empty page without recalculating the nearest available offset. It also
reports `remaining` and `isLastPage` for consumers that need to decide whether
to request another page. The `filters.kind` field preserves the active
`--kind` filter (or `null` when all tag kinds are included). On an empty page,
`previousOffset` and `guidance` both point to the nearest available page.

Human-readable worktrail output includes a `Scope` line when `--kind` or
`--changed-since` is active, so a copied handoff stays clear about which tags it
contains.

Human-readable worktrail pages include a short continuation hint after the
resume sheet, such as `Next page: --offset 20 (or --page 2)`; an empty page
points to the nearest available offset.

If a page reaches the maximum supported offset while tags still remain,
the output calls out that boundary instead of implying the collection is complete.

The same JSON summary includes `byKind` for all matching tags and `shownByKind`
for the visible page, so dashboards can show the handoff mix without rescanning
paginated `tags`.

When using `--offset` without a page size, the resume sheet also reports the
previous offset and any remaining next offset so interactive handoffs can
continue without calculating a page size first.

Use `--page-size` when you want a readable page-size flag without changing the
search result contract, for example:

```bash
savestate search "cocktail recommendations" --page 2 --page-size 10 --json-summary
```

Search results are ranked consistently across snapshots, so `--offset` can be
combined with `--limit` to page through results. Use the 1-based `--page` option
as a readable alternative to calculating offsets; `--page` and `--offset` are
mutually exclusive. Both values are bounded to
1000; the default page size is 20. `--json-summary` (or `--summary`) includes the normalized
`filters` used for the page, which helps scripts distinguish similar queries
run against different snapshot subsets. Initialized searches also report the
exact matching `pagination.total` and `pagination.remaining` counts. The summary
also includes `pagination.page`, `pagination.pageSize`, and `pagination.totalPages`
(or `null` when the matching total is unavailable), plus `pagination.lastPage` and
`pagination.lastPageOffset` for the final reachable page, and `pagination.maxOffset`
(`1000`, the highest supported offset). Its pagination metadata also marks an
empty first page as `collection` and an empty later page as `page`, with
`isLastPage` indicating that no supported continuation exists and a
`suggestedOffset` for retrying the nearest earlier page (including when a
snapshot is missing or SaveState is not initialized).
The summary also exposes `previousPage` and `nextPage` alongside the offset
navigation fields, so scripts using `--page` can follow the same navigation
without recalculating page numbers. The `guidance` object gives scripts one
next step: `action` is `next`, `previous`, `retry`, or `none`, `offset` is the
recommended offset, and `page` is its one-based `--page` equivalent when the
offset is exactly page-addressable (all are `null` when navigation is complete).

For a concise scriptable summary, use the short alias:

```bash
savestate search "cocktail recommendations" --summary --limit 20
```

Use `--adapter` to scope results to one registered adapter; adapter IDs are matched
case-insensitively and validation follows the adapters available in the running CLI.

For memory-layer retrieval explanations, use `memory explain` to inspect why
ranked memories matched a query:

```bash
savestate memory list --source chatgpt --json
savestate memory explain "inbox preference" --json
savestate memory explain "inbox preference" --source claude-code --json
savestate memory explain "inbox preference" --offset 10 --limit 5 --json
savestate memory explain "inbox preference" --snapshot ss-2026-10-18 --offset 10 --limit 5 --json
savestate memory explain "inbox preference" --offset 10 --limit 5 --json-summary
```

For automation that needs pagination and filter metadata without copying retrieval details,
use `savestate memory explain --json-summary` (or its `--summary` alias; both imply JSON output).

Use `--source` to inspect memories captured from one originating platform; matching is
case-insensitive. The filter applies before pagination, so it can be combined with
`--limit` and `--offset` for a stable, source-scoped page.

For page-oriented scripts, `--page` is a 1-based page number and `--page-size` is an
alias for `--limit`; use one page-size option at a time. This works for `memory list`,
`memory explain`, `memory log`, and `search`. For `memory log`, `--page` uses a default page size
of 20 when neither `--limit` nor `--page-size` is provided. `--page` cannot be combined
with `--offset`:

```bash
savestate memory list --page 2 --page-size 20 --json
savestate memory explain "inbox preference" --page 2 --page-size 10 --json-summary
savestate memory log mem-123 --page 2 --page-size 5 --json
savestate memory log mem-123 --page 2 --json
savestate memory log mem-123 --format json-summary --page 2
```

`memory log` also accepts the explicit `--format` values `table` (or `pretty`), `json`,
`json-summary`, and `summary`; the latter two omit audit events while preserving pagination metadata.

Use `--action` to inspect one or more lifecycle event types, such as
`savestate memory log mem-123 --action edited,rollback --json`. Combine it with
`--actor`, `--since`, or `--until` to narrow the audit history. Filters are applied
before pagination, so totals and next-page guidance describe the filtered history;
table output repeats the active filters for clarity.

JSON responses include `found: true` for an available memory; a missing memory
uses the same field with `false`, so scripts can branch without inspecting the
event payload. Successful responses also include a normalized `filters` object
with the applied action, actor, since, and until values.

Pass `--snapshot` to explain retrievals from a historical archive. Filters are
applied before pagination, so the JSON response keeps each result's stable
1-based `rank` across pages. `pagination.remaining` reports matching results
after the visible page; an empty later page is marked `emptyReason: "page"` and provides
`suggestedOffset` so clients can recover from a stale offset.

savestate context compile              Compile context for an agent run
  --agent <id>                         Agent identifier
  --task <text>                        Task intent to compile for
  --limit <n>                          Max RunBrief sections to show
  --page-size <n>                      Readable alias for --limit
  --page <n>                           Show a 1-based page (requires --limit or --page-size)
  --offset <n>                         Skip RunBrief sections before --limit
  --json                               Output section counts and pagination metadata
savestate context explain <run_id>     Explain a compiled context run
  --limit <n>                          Max candidates to show
  --page-size <n>                      Readable alias for --limit
  --page <n>                           Show a 1-based candidate page (requires --limit or --page-size)
  --offset <n>                         Skip candidates before --limit
  --json                               Output candidates and pagination metadata
savestate context validate --file <f>  Validate a context brief JSON file
  --limit <n>, --page-size <n>         Maximum validation errors and warnings to show
  --page <n>                           Show a 1-based page (requires --limit or --page-size)
  --offset <n>                         Skip issues before --limit
  --json                               Output validation and pagination metadata
savestate context config               View scoring weights and budget allocation
  --weights                            Show scoring weights only
  --budget                             Show budget allocation only
  --limit <n>                          Max config rows to show
  --page-size <n>                      Readable alias for --limit
  --page <n>                           Show a 1-based page (requires --limit or --page-size)
  --offset <n>                         Skip config rows before --limit
  --json                               Output config, pagination, and guidance metadata

Context JSON pages include `guidance` with a single recommended action (`next`,
`previous`, `retry`, or `none`) and offset, so scripts can navigate without
reimplementing pagination rules. The `context config --json` envelope also
includes `emptyReason` (`collection`, `page`, or `null`) so scripts can
distinguish an intentionally empty config from a stale offset.
The `context compile --json` envelope includes the same `emptyReason` marker,
so an empty section page can be distinguished from an empty collection.
When a page-size option is used, its pagination envelope also includes the
1-based `page` and `totalPages` values; both are `null` when no page size was
requested.
`context explain --json` candidates include a stable 1-based `rank`, so clients
can keep candidate identity across pages. When `context explain --json` uses a page-size option, its pagination envelope
also includes the 1-based `page` and `totalPages` values. With the default page
size, non-empty traces report those derived values using ten candidates per
page; an empty collection reports `null` for both.
When `context validate --json` uses a page-size option, its pagination envelope
also includes the 1-based `page` and `totalPages` values; both are `null` when
no page size was requested.
When the RunBrief file is missing, the validation summary sets `found` to `false`
and `emptyReason` to `"missing"`, so scripts can distinguish it from a present
brief with no validation issues.
`context config` also accepts `--page` with `--limit` or `--page-size`, using
the same one-based navigation as the other context commands.

savestate diff <a> <b>                Compare two snapshots
savestate config                      View/edit configuration
  --set <key=value>                  Set a config value; repeat for multiple updates
  --json                             Output as JSON
savestate adapters                    List available adapters
  --json-summary, --summary          Output paginated JSON with navigation metadata (implies --json)
savestate schedule                    Configure auto-backups (Pro/Team)
  --every <interval>                 Backup interval (1h, 6h, 12h, 1d)
  --disable                          Disable scheduled backups
  --status                           Show schedule status
  --json                             Output as JSON
savestate team <subcommand>           Manage Team membership, invites, and audit log
  status                              Show your team membership
  members                             List team members
  invite <email>                      Invite a member (use --role admin|member|viewer)
  audit                               Export the team audit log
  --limit <n>, --page-size <n>        Bound members, audit entries, or status rows (1–1000)
  --offset <n>                        Skip members, audit entries, or status rows (0–1000)
  --since <date>                      Only audit entries after this ISO 8601 date
  --until <date>                      Only audit entries before this ISO 8601 date
  --format <format>                   Audit output: csv or json
  --json                              Output machine-readable team data

Use `--page-size` as a readable alias for `--limit`; do not combine them.
For example, `savestate team members --offset 10 --page-size 5` shows the
next five members after the first ten. Team commands require `savestate login`.
savestate migrate                     Migration wizard between platforms
  --from <platform>                  Source platform
  --to <platform>                    Target platform
  --list                             Show platform capabilities
  --json                             Output the --list catalog as JSON
  --dry-run                          Preview migration plan
savestate export                      Export an encrypted agent container
  -a, --agent <id>                   Agent ID to export
  -o, --output <file>                Output file path
  --dry-run                          Preview without writing
  --force                            Overwrite an existing output file
  --include <paths>                  Only pack named state paths
  -p, --passphrase <pass>            Passphrase, or SAVESTATE_PASSPHRASE / prompt
  -k, --keyfile <path>               Keyfile instead of a passphrase; empty path, missing file, directory, or file with no contents is rejected before encrypting
  --limit <n>                         Maximum number of packed components to show
  --page-size <n>                     Readable alias for --limit
                                     Prints load, encrypt, and write byte sizes
savestate import <file>               Import an encrypted agent container
  --dry-run                          Preview without restoring
  -p, --passphrase <pass>            Passphrase, or SAVESTATE_PASSPHRASE / prompt
  -k, --keyfile <path>               Keyfile instead of a passphrase; empty path, missing file, directory, or file with no contents is rejected before decrypting
  --target <dir>                     Write restored agent state to this directory; missing parent directory is rejected before restoring
  --force                            Overwrite an existing target file
  --limit <n>                         Maximum number of packed components to show
  --page-size <n>                     Readable alias for --limit
                                     Prints read, decrypt, verify, and restore progress
savestate verify <file>               Verify a .savestate file and list components
  -p, --passphrase <pass>            Passphrase for verification
  -k, --keyfile <path>               Keyfile for verification; empty path, missing file, directory, or file with no contents is rejected before decrypting
  --limit <n>                         Maximum number of packed components to show (1–1000)
  --page-size <n>                    Readable alias for --limit
  --offset <n>                       Skip packed components before applying --limit (0–1000)
  --json                             Output as JSON
                                     Prints checksum, size, content type, encryption, and key derivation
                                     (including when the container has no agent_state payload)

savestate trace list                  List Askable Echoes trace runs (no positional arguments)
  --json                             Output as JSON
  --json-summary, --summary          Output an envelope with pagination metadata (including maxOffset)
  --adapter <id>                     Show or export only runs from this adapter (list or export)
  --tag <tag>                       Show or export only runs with this tag (list or export)
  --offset <n>                       Skip the first N runs (0–1000)
  --page <n>                         Show a 1-based page (requires --limit or --page-size)
  --limit <n>                        Max runs to show (1–1000)
  --page-size <n>                    Readable alias for --limit
savestate trace show <run_id>         Show events for one trace run (exactly one run id)
  --json                             Output as JSON
  --json-summary, --summary          Output an envelope with pagination metadata (including maxOffset)
  --offset <n>                       Skip the first N events (0–1000)
  --page <n>                         Show a 1-based page (requires --limit or --page-size)
  --limit <n>                        Max events to show (1–1000)
  --page-size <n>                    Readable alias for --limit
savestate trace export                Export trace as JSONL (stdout; no positional arguments)
  --json                             Output an export summary as JSON
  --json-summary, --summary          Alias for --json on export (pagination includes maxOffset)
  --run <id>                         Export only a specific run
  --format jsonl                     Export format
  --offset <n>                       Skip the first N runs (0–1000)
  --page <n>                         Show a 1-based page (requires --limit or --page-size)
  --limit <n>                        Max runs to export (1–1000)
  --page-size <n>                    Readable alias for --limit

`trace show` rejects extra run ids instead of silently ignoring them. `trace list` and
`trace export` reject positional arguments. For an export, `--offset` paginates the full
run list, so it cannot be combined with `--run <id>`.
Use `trace list --adapter <id>` or `trace export --adapter <id>` to filter runs before applying `--offset` and the page size.
Use `trace list --tag <tag>` or `trace export --tag <tag>` to filter runs by a case-insensitive tag before applying pagination.
Use `--page` as a one-based alternative to `--offset`; it requires `--limit` or
`--page-size`, and cannot be combined with `--offset`.

# Get a machine-readable event page with recovery metadata
savestate trace show run-123 --json-summary --offset 5 --limit 5

# Get machine-readable export page metadata without mixing it into JSONL stdout
savestate trace export --json --offset 5 --limit 5
```

`trace export --json` emits a summary envelope with the selected run metadata and
pagination recovery fields (`maxOffset`, `offset`, `limit`, `page`, `totalPages`,
`nextPage`, `previousPage`, `total`, `shown`, `emptyReason`, `hasMore`, `nextOffset`,
`hasPrevious`, `previousOffset`, `suggestedOffset`, and `guidance`); use the default export mode when you need JSONL event
payloads on stdout. For `trace list` and `trace show`, `--json` keeps the existing
array shape for scripts; add `--json-summary` (or `--summary`) when you need the
selected page plus pagination metadata such as `nextOffset` and `suggestedOffset`.

## Storage

### Local Storage (Free)

```bash
# Default — snapshots stored in ~/.savestate/
savestate config --set storage.type=local

# Custom path (e.g., Dropbox, iCloud sync folder)
savestate config --set storage.options.path=~/Dropbox/savestate

# Scriptable config update (does not echo the assigned value)
savestate config --set storage.type=local --json
```

`config --set ... --json` returns a small `{updated, path, version}` summary
so automation can confirm the mutation without leaking a configured secret.
Repeat `--set` to apply several updates in one invocation; the JSON summary then
uses `paths` instead of `path`.
Values `true`, `false`, `null`, and safe finite JSON numbers (including
exponent notation) are stored as JSON scalars; other values remain strings.
Interactive confirmations redact values for credential-shaped keys such as
`apiKey`, `token`, `password`, and `passphrase`.

### Cloud Storage (Pro/Team)

Cloud storage is managed through the SaveState API with server-side subscription verification:

```bash
# Authenticate first
savestate login

# Push local snapshots to cloud
savestate cloud push              # Push latest snapshot
savestate cloud push --all        # Push all snapshots

# Pull snapshots from cloud
savestate cloud pull              # Pull latest
savestate cloud pull --id abc123  # Pull specific snapshot

# List cloud snapshots
savestate cloud list              # Shows usage stats
```

Cloud storage quotas:
- **Pro ($9/mo)**: 10 GB
- **Team ($29/mo)**: 100 GB

All data is **encrypted locally** before upload. Zero-knowledge by design.

## Contributing

SaveState is open source. We welcome contributions!

### Building from source

```bash
git clone https://github.com/savestatedev/savestate.git
cd savestate
npm install
npm run build
node dist/cli.js --help
```

### Creating an adapter

Adapters implement the `Adapter` interface:

```typescript
import type { Adapter, Snapshot, PlatformMeta } from 'savestate';

export class MyAdapter implements Adapter {
  readonly id = 'my-platform';
  readonly name = 'My Platform';
  readonly platform = 'my-platform';
  readonly version = '0.1.0';

  async detect(): Promise<boolean> { /* ... */ }
  async extract(): Promise<Snapshot> { /* ... */ }
  async restore(snapshot: Snapshot): Promise<void> { /* ... */ }
  async identify(): Promise<PlatformMeta> { /* ... */ }
}
```

Publish as `@savestate/adapter-<name>` on npm for auto-discovery.

### Project structure

```
src/
├── cli.ts              # CLI entry point (commander)
├── index.ts            # Public API
├── types.ts            # All TypeScript interfaces
├── encryption.ts       # AES-256-GCM encryption
├── format.ts           # SAF archive packing/unpacking
├── config.ts           # Configuration management
├── snapshot.ts         # Snapshot creation
├── restore.ts          # Snapshot restoration
├── commands/           # CLI command handlers
│   ├── init.ts
│   ├── snapshot.ts
│   ├── restore.ts
│   ├── list.ts
│   ├── diff.ts
│   ├── config.ts
│   └── adapters.ts
├── storage/            # Storage backends
│   ├── interface.ts
│   └── local.ts
└── adapters/           # Platform adapters
    ├── interface.ts
    ├── clawdbot.ts
    └── registry.ts
```

## License

MIT © [SaveState Contributors](LICENSE)

---

<p align="center">
  <strong>SaveState</strong> — Your AI identity, backed up.<br>
  <a href="https://savestate.dev">savestate.dev</a>
</p>
