import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const docs = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../site/docs/cli.html'),
  'utf8',
);

const mcpGuide = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../site/docs/mcp.html'),
  'utf8',
);

const readme = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../../README.md'),
  'utf8',
);

const cli = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../cli.ts'),
  'utf8',
);

const mcp = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../mcp.ts'),
  'utf8',
);

const acl = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../acl.ts'),
  'utf8',
);

const identity = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../identity.ts'),
  'utf8',
);

const integrity = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../integrity.ts'),
  'utf8',
);

const trace = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../trace.ts'),
  'utf8',
);

const container = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../container.ts'),
  'utf8',
);

const context = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../context.ts'),
  'utf8',
);

const slo = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../slo.ts'),
  'utf8',
);

const memoryCli = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../memory-cli.ts'),
  'utf8',
);

const memory = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../memory.ts'),
  'utf8',
);

const memoryLifecycle = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../memory-lifecycle.ts'),
  'utf8',
);

const evalSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../eval.ts'),
  'utf8',
);

const inspect = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../inspect.ts'),
  'utf8',
);

const cloud = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../cloud.ts'),
  'utf8',
);

const diff = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../diff.ts'),
  'utf8',
);

const restore = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../restore.ts'),
  'utf8',
);

const trust = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../trust.ts'),
  'utf8',
);

const team = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../team.ts'),
  'utf8',
);

const snapshot = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../snapshot.ts'),
  'utf8',
);

const verify = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../verify.ts'),
  'utf8',
);

const search = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../search.ts'),
  'utf8',
);

const configSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../config.ts'),
  'utf8',
);

const prune = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../prune.ts'),
  'utf8',
);

const schedule = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../schedule.ts'),
  'utf8',
);

const login = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../login.ts'),
  'utf8',
);

const init = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../init.ts'),
  'utf8',
);

const migrate = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../migrate.ts'),
  'utf8',
);

const antibodies = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../antibodies.ts'),
  'utf8',
);

const listSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../list.ts'),
  'utf8',
);

const adapters = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../adapters.ts'),
  'utf8',
);

const doctor = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../doctor.ts'),
  'utf8',
);

const stats = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../stats.ts'),
  'utf8',
);

describe('CLI docs', () => {
  it('documents memory list JSON pagination metadata', () => {
    expect(docs).toContain('hasPrevious</code>/<code>previousOffset');
    expect(docs).toContain('hasMore</code>/<code>nextOffset');
    expect(docs).toContain('<code>remaining</code> matching entries after the current page');
    expect(docs).toContain('pass the returned offset back with <code>--offset</code>');
    expect(docs).toContain('namespace (a string or <code>null</code>)');
    expect(docs).toContain('bySource</code> and <code>shownBySource');
    expect(docs).toContain('byFreshness</code> and <code>shownByFreshness');
    expect(readme).toContain('`filterSummary`, a normalized human-readable string');
    expect(readme).toContain('source=claude-code, tags=[Work], min-importance=0.8');
  });

  it('documents explicit memory list output formats', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(readme).toContain('savestate memory list --format json --limit 20');
    expect(readme).toContain('savestate memory list --format json-summary --page 2 --page-size 20');
    expect(memorySection).toContain('--format &lt;format&gt;');
    expect(memorySection).toContain('<code>table</code>, <code>json</code>, <code>json-summary</code>, or <code>summary</code>');
    expect(memorySection).toContain('<code>human</code>, <code>pretty</code>, and <code>text</code> as aliases for <code>table</code>');
  });

  it('keeps the memory explain default limit aligned with the CLI', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('maximum retrieval results to show on <code>explain</code> (default 10)');
    expect(memorySection).not.toContain('maximum retrieval results to show on <code>explain</code> (default 5)');
    expect(memoryCli).toContain("resolveMemoryExplainLimit(options.limit, options.pageSize)");
  });

  it('documents doctor page-size pagination consistently', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('<code>--limit &lt;n&gt;</code>, <code>--page-size &lt;n&gt;</code>');
    expect(doctorSection).toContain('<code>--page-size</code> is a readable alias for <code>--limit</code>');
    expect(readme).toContain('`--page-size` as a readable alias for `--limit`');
    expect(cli).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
  });

  it('documents integrity incident page pagination consistently', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('<code>--page &lt;n&gt;</code>');
    expect(integritySection).toContain('requires <code>--limit</code> or <code>--page-size</code>');
    expect(integritySection).toContain('cannot be combined with <code>--offset</code>');
    expect(integritySection).toContain('savestate integrity incidents --page 2 --page-size 5');
    expect(integrity).toContain(".option('--page <n>', 'Show a 1-based incident page (requires --limit or --page-size)')");
  });

  it('documents a copy-paste list JSON pagination loop', () => {
    expect(docs).toContain('Follow the returned guidance offset until the last page');
    expect(docs).toContain('.guidance | select(.action == "next") | .offset');
  });

  it('documents a copy-paste search JSON pagination loop', () => {
    expect(docs).toContain('Follow matching pages until the search is exhausted');
    expect(docs).toContain('.pagination | select(.hasMore == true) | .nextOffset');
  });

  it('lists savestate export and import in the command overview', () => {
    expect(docs).toContain('id="export"');
    expect(docs).toContain('id="import"');
    expect(docs).toContain('savestate export');
    expect(docs).toContain('savestate import');
  });

  it('documents export --dry-run and --force', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    expect(exportSection).toContain('--dry-run');
    expect(exportSection).toContain('--force');
    expect(exportSection).toContain('without writing');
  });

  it('documents export --json', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    expect(exportSection).toContain('--json');
    expect(exportSection).toContain('Encrypts the archive');
    expect(exportSection).toContain('savestate export -a my-agent -o agent.savestate --json --dry-run');
  });

  it('documents export --json when missing', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    expect(exportSection).toContain('--json');
    expect(exportSection).toContain('scripting');
    expect(exportSection).toContain('found, output, written, agent');
    expect(exportSection).toContain('savestate export -a my-agent -o missing-dir/agent.savestate --json');
    expect(container).toContain('export function formatExportMissingJson');
  });

  it('documents export --output as a single path', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    expect(exportSection).toContain('--output');
    expect(exportSection).toContain('Must be a single non-empty path');
    expect(container).toContain('export function parseContainerOutput');
  });

  it('documents export --description as a non-empty description', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    expect(exportSection).toContain('--description');
    expect(exportSection).toContain('Must be a non-empty description');
    expect(container).toContain('export function parseContainerDescription');
  });

  it('documents export --limit as a bounded positive integer', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const exportBlock = container.slice(container.indexOf("command('export')"), container.indexOf("command('import <file>')"));
    expect(exportSection).toContain('--limit');
    expect(exportSection).toContain('Must be a positive integer up to 1000');
    expect(exportSection).toContain('savestate export -a my-agent -o agent.savestate --limit 5');
    expect(exportBlock).toContain(".option('--limit <n>'");
    expect(exportBlock).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(container).toContain('export function parseExportLimit');
    expect(container).toContain('export function resolveExportLimit');
  });

  it('documents export --offset as a bounded non-negative integer', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const exportBlock = container.slice(container.indexOf("command('export')"), container.indexOf("command('import <file>')"));
    expect(exportSection).toContain('--offset');
    expect(exportSection).toContain('Must be a non-negative integer up to 1000');
    expect(exportSection).toContain('savestate export -a my-agent -o agent.savestate --offset 10 --limit 5');
    expect(exportBlock).toContain(".option('--offset <n>'");
    expect(container).toContain('export function parseExportOffset');
  });

  it('documents import --target, --force, and missing parent rejection', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    expect(importSection).toContain('--target');
    expect(importSection).toContain('--force');
    expect(importSection).toContain('missing parent directory');
  });

  it('documents import --limit as a bounded positive integer', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const importBlock = container.slice(container.indexOf("command('import <file>')"), container.indexOf("command('container')"));
    expect(importSection).toContain('--limit');
    expect(importSection).toContain('Must be a positive integer up to 1000');
    expect(importSection).toContain('savestate import agent.savestate --limit 5');
    expect(importBlock).toContain(".option('--limit <n>'");
    expect(container).toContain('export function parseImportLimit');
  });

  it('documents import --offset as a bounded non-negative integer', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const importBlock = container.slice(container.indexOf("command('import <file>')"), container.indexOf("command('container')"));
    expect(importSection).toContain('--offset');
    expect(importSection).toContain('Must be a non-negative integer up to 1000');
    expect(importSection).toContain('savestate import agent.savestate --offset 10 --limit 5');
    expect(importBlock).toContain(".option('--offset <n>'");
    expect(container).toContain('export function parseImportOffset');
  });

  it('documents import --target as a single path', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    expect(importSection).toContain('--target');
    expect(importSection).toContain('Must be a single non-empty path');
    expect(container).toContain('export function parseContainerTarget');
  });

  it('documents import --in as a single path', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(importSection).toContain('input file must be a single non-empty path');
    expect(containerSection).toContain('--in');
    expect(containerSection).toContain('Must be a single non-empty path');
    expect(container).toContain('export function parseContainerInput');
  });

  it('documents container --out as a single path', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(containerSection).toContain('--out');
    expect(containerSection).toContain('Must be a single non-empty path');
    expect(container).toContain('export function parseContainerOut');
  });

  it('documents container --passphrase as non-empty', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(containerSection).toContain('--passphrase');
    expect(containerSection).toContain('An empty or whitespace-only value is rejected before encrypting or decrypting');
    expect(container).toContain('export function parseContainerPassphrase');
    expect(container).toContain('Passphrase for encryption (or SAVESTATE_PASSPHRASE / prompt; non-empty)');
  });

  it('documents container --exclude as known state paths', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(exportSection).toContain('--exclude');
    expect(importSection).toContain('--exclude');
    expect(containerSection).toContain('--exclude');
    expect(exportSection).toContain(
      'Must be one or more of: personality, memory, tools, preferences, conversation_history',
    );
    expect(container).toContain('export function parseContainerExclude');
  });

  it('documents container --include as known state paths', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(exportSection).toContain('--include');
    expect(importSection).toContain('--include');
    expect(containerSection).toContain('--include');
    expect(exportSection).toContain(
      'Must be one or more of: personality, memory, tools, preferences, conversation_history',
    );
    expect(importSection).toContain(
      'Must be one or more of: personality, memory, tools, preferences, conversation_history',
    );
    expect(containerSection).toContain(
      'Must be one or more of: personality, memory, tools, preferences, conversation_history',
    );
    expect(container).toContain('export function parseContainerInclude');
  });

  it('documents container --include-conversation-history', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(exportSection).toContain('--include-conversation-history');
    expect(containerSection).toContain('--include-conversation-history');
    expect(container).toContain('export function resolveBooleanIncludeFlags');
    expect(container).toContain(".option('--include-conversation-history'");
  });

  it('documents container --keyfile as a single path', () => {
    const exportSection = docs.slice(docs.indexOf('id="export"'), docs.indexOf('id="import"'));
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(exportSection).toContain('--keyfile');
    expect(exportSection).toContain('Must be a single non-empty path');
    expect(importSection).toContain('--keyfile');
    expect(importSection).toContain('Must be a single non-empty path');
    expect(containerSection).toContain('--keyfile');
    expect(containerSection).toContain('Must be a single non-empty path');
    expect(container).toContain('export function parseContainerKeyfile');
    expect(container).toContain('Keyfile for encryption (alternative to passphrase; single non-empty path)');
    expect(container).toContain('Keyfile for decryption (alternative to passphrase; single non-empty path)');
  });

  it('documents import --json', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    expect(importSection).toContain('--json');
    expect(importSection).toContain('Decrypts the archive');
    expect(importSection).toContain('savestate import agent.savestate --json --dry-run');
  });

  it('documents import --json when missing', () => {
    const importSection = docs.slice(docs.indexOf('id="import"'), docs.indexOf('id="verify"'));
    expect(importSection).toContain('--json');
    expect(importSection).toContain('scripting');
    expect(importSection).toContain('found, input, restored, agent');
    expect(importSection).toContain('savestate import missing.savestate --json');
    expect(container).toContain('export function formatImportMissingJson');
  });

  it('documents verify rejecting a missing input path', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('missing');
  });

  it('registers --json on savestate verify', () => {
    const verifyBlock = cli.slice(cli.indexOf("command('verify <file>')"), cli.indexOf('registerMemoryCommands'));
    expect(verifyBlock).toContain(".option('--json'");
  });

  it('documents verify --json', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('--json');
    expect(verifySection).toContain('scripting');
    expect(verifySection).toContain('savestate verify agent.savestate --json');
    expect(verifySection).toContain('pagination');
  });

  it('documents verify --json when missing', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('--json');
    expect(verifySection).toContain('scripting');
    expect(verifySection).toContain('found, input, valid, agent');
    expect(verifySection).toContain('savestate verify missing.savestate --json');
    expect(verify).toContain('export function formatVerifyMissingJson');
  });

  it('documents verify file as a single path', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('&lt;file&gt;');
    expect(verifySection).toContain('Must be a single non-empty path');
    expect(verify).toContain('export function parseVerifyFile');
    expect(cli).toContain('list packed components (single non-empty path)');
  });

  it('documents verify --keyfile as a single path', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('--keyfile');
    expect(verifySection).toContain('Must be a single non-empty path');
    expect(verify).toContain('export function parseVerifyKeyfile');
    expect(cli).toContain('Keyfile for verification (alternative to passphrase; single non-empty path)');
  });

  it('documents verify --passphrase as non-empty', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    expect(verifySection).toContain('--passphrase');
    expect(verifySection).toContain('An empty or whitespace-only value is rejected before decrypting');
    expect(verify).toContain('export function parseVerifyPassphrase');
    expect(cli).toContain('Passphrase for verification (non-empty)');
  });

  it('documents verify --limit as a bounded positive integer', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    const verifyBlock = cli.slice(cli.indexOf("command('verify <file>')"), cli.indexOf('registerMemoryCommands'));
    expect(verifySection).toContain('--limit');
    expect(verifySection).toContain('Must be a positive integer up to 1000');
    expect(verifySection).toContain('savestate verify agent.savestate --limit 5');
    expect(verifyBlock).toContain(".option('--limit <n>'");
    expect(verify).toContain('export function parseVerifyLimit');
  });

  it('documents verify --page-size as the readable limit alias', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    const verifyBlock = cli.slice(cli.indexOf("command('verify <file>')"), cli.indexOf('registerMemoryCommands'));
    expect(verifySection).toContain('--page-size');
    expect(verifySection).toContain('Readable alias for <code>--limit</code>');
    expect(verifyBlock).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(verify).toContain('resolveVerifyLimit(options.limit, options.pageSize)');
  });

  it('documents verify --offset as a bounded non-negative integer', () => {
    const verifySection = docs.slice(docs.indexOf('id="verify"'), docs.indexOf('id="prune"'));
    const verifyBlock = cli.slice(cli.indexOf("command('verify <file>')"), cli.indexOf('registerMemoryCommands'));
    expect(verifySection).toContain('--offset');
    expect(verifySection).toContain('Must be a non-negative integer up to 1000');
    expect(verifySection).toContain('savestate verify agent.savestate --offset 10 --limit 5');
    expect(verifyBlock).toContain(".option('--offset <n>'");
    expect(verify).toContain('export function parseVerifyOffset');
  });

  it('lists savestate prune in the command overview', () => {
    expect(docs).toContain('id="prune"');
    expect(docs).toContain('savestate prune');
  });

  it('documents prune --keep-last, --older-than, and --apply dry-run default', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    expect(pruneSection).toContain('--keep-last');
    expect(pruneSection).toContain('--older-than');
    expect(pruneSection).toContain('--apply');
    expect(pruneSection).toContain('--json');
    expect(pruneSection).toContain('Dry-run is the default');
  });

  it('registers --json on savestate prune', () => {
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneBlock).toContain(".option('--json'");
  });

  it('documents prune --json', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    expect(pruneSection).toContain('--json');
    expect(pruneSection).toContain('scripting');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --json');
  });

  it('documents prune --keep-last as a bounded positive integer', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    expect(pruneSection).toContain('--keep-last');
    expect(pruneSection).toContain('positive integer up to 1000');
    expect(prune).toContain('export function parseKeepLast');
  });

  it('documents prune --older-than as an ISO 8601 date', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    expect(pruneSection).toContain('--older-than');
    expect(pruneSection).toContain('Must be an ISO 8601 date');
    expect(prune).toContain('export function parsePruneOlderThan');
  });

  it('documents prune --adapter as a known adapter', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--adapter');
    expect(pruneSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(pruneSection).toContain('savestate prune --keep-last 10 --adapter chatgpt');
    expect(pruneBlock).toContain(".option('--adapter <id>'");
    expect(prune).toContain('export function parsePruneAdapter');
  });

  it('documents prune --exclude as known adapters', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--exclude');
    expect(pruneSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(pruneSection).toContain('savestate prune --keep-last 10 --exclude chatgpt');
    expect(pruneBlock).toContain(".option('--exclude <ids>'");
    expect(prune).toContain('export function parsePruneExclude');
  });

  it('documents prune --since as an ISO 8601 date', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--since');
    expect(pruneSection).toContain('Must be an ISO 8601 date');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --since 2026-04-01');
    expect(pruneBlock).toContain(".option('--since <date>'");
    expect(prune).toContain('export function parsePruneSince');
  });

  it('documents prune --until as an ISO 8601 date', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--until');
    expect(pruneSection).toContain('Must be an ISO 8601 date');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --until 2026-06-01');
    expect(pruneBlock).toContain(".option('--until <date>'");
    expect(prune).toContain('export function parsePruneUntil');
  });

  it('documents prune --snapshot as a single snapshot id', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--snapshot');
    expect(pruneSection).toContain('Must be a single non-empty snapshot id');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --snapshot ss-2026-09-13T12-00-00-ab12cd');
    expect(pruneBlock).toContain(".option('--snapshot <id>'");
    expect(prune).toContain('export function parsePruneSnapshot');
  });

  it('documents prune --tag as a single snapshot tag', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--tag');
    expect(pruneSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --tag work');
    expect(pruneBlock).toContain(".option('--tag <tag>'");
    expect(prune).toContain('export function parsePruneTag');
  });

  it('documents prune --label as a single snapshot label', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--label');
    expect(pruneSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(pruneSection).toContain('savestate prune --keep-last 10 --label backup');
    expect(pruneBlock).toContain(".option('--label <label>'");
    expect(prune).toContain('export function parsePruneLabel');
  });

  it('documents prune --limit as a bounded positive integer', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--limit');
    expect(pruneSection).toContain('positive integer up to 1000');
    expect(pruneSection).toContain('savestate prune --keep-last 1 --limit 5');
    expect(pruneBlock).toContain(".option('--limit <n>'");
    expect(prune).toContain('export function parsePruneLimit');
  });

  it('documents prune --page-size as the readable limit alias', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--page-size');
    expect(pruneSection).toContain('readable alias for <code>--limit</code>');
    expect(pruneSection).toContain('savestate prune --keep-last 1 --offset 10 --page-size 5');
    expect(pruneBlock).toContain(".option('--page-size <n>'");
    expect(prune).toContain('export function resolvePruneLimit');
  });

  it('documents prune --offset as a bounded non-negative integer', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    const pruneBlock = cli.slice(cli.indexOf("command('prune')"), cli.indexOf("command('diff <a> <b>')"));
    expect(pruneSection).toContain('--offset');
    expect(pruneSection).toContain('Must be a non-negative integer up to 1000');
    expect(pruneSection).toContain('savestate prune --keep-last 1 --offset 10 --limit 5');
    expect(pruneBlock).toContain(".option('--offset <n>'");
    expect(prune).toContain('export function parsePruneOffset');
  });

  it('documents prune --json when missing', () => {
    const pruneSection = docs.slice(docs.indexOf('id="prune"'), docs.indexOf('id="antibodies"'));
    expect(pruneSection).toContain('--json');
    expect(pruneSection).toContain('scripting');
    expect(pruneSection).toContain('found, dryRun, keepCount, dropCount');
    expect(pruneSection).toContain('savestate prune --json');
    expect(prune).toContain('export function formatPruneMissingJson');
  });

  it('lists savestate antibodies in the command overview', () => {
    expect(docs).toContain('id="antibodies"');
    expect(docs).toContain('savestate antibodies');
  });

  it('documents antibodies list, add, preflight, and stats', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('list');
    expect(antibodiesSection).toContain('add');
    expect(antibodiesSection).toContain('preflight');
    expect(antibodiesSection).toContain('stats');
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('--tool');
    expect(antibodiesSection).toContain('--safe-action');
  });

  it('documents antibodies subcommand as a single antibodies action', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('&lt;subcommand&gt;');
    expect(antibodiesSection).toContain('Must be a single non-empty subcommand');
    expect(antibodies).toContain('export function parseAntibodiesSubcommand');
    expect(cli).toContain('single non-empty subcommand: list, add, preflight, or stats');
  });

  it('registers --json on savestate antibodies', () => {
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesBlock).toContain(".option('--json'");
  });

  it('documents antibodies --limit as a bounded positive integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--limit');
    expect(antibodiesSection).toContain('Must be a positive integer up to 1000');
    expect(antibodiesSection).toContain('savestate antibodies list --limit 5');
    expect(antibodiesSection).toContain('--page-size');
    expect(antibodiesSection).toContain('savestate antibodies list --offset 10 --page-size 5');
    expect(antibodiesBlock).toContain(".option('--limit <n>'");
    expect(antibodiesBlock).toContain(".option('--page-size <n>'");
    expect(antibodies).toContain('export function parseAntibodiesLimit');
    expect(antibodies).toContain('export function resolveAntibodiesLimit');
  });

  it('documents antibodies list --offset as a bounded non-negative integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--offset');
    expect(antibodiesSection).toContain('Must be a non-negative integer up to 1000');
    expect(antibodiesSection).toContain('savestate antibodies list --offset 10 --limit 5');
    expect(antibodiesBlock).toContain(".option('--offset <n>'");
    expect(antibodies).toContain('export function parseAntibodiesOffset');
  });

  it('documents antibodies stats --limit as a bounded positive integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--limit');
    expect(antibodiesSection).toContain('Must be a positive integer up to 1000');
    expect(antibodiesSection).toContain('savestate antibodies stats --limit 5');
    expect(antibodiesBlock).toContain(".option('--limit <n>'");
    expect(antibodies).toContain('export function parseAntibodiesStatsLimit');
  });

  it('documents antibodies stats --offset as a bounded non-negative integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--offset');
    expect(antibodiesSection).toContain('Must be a non-negative integer up to 1000');
    expect(antibodiesSection).toContain('savestate antibodies stats --offset 10 --limit 5');
    expect(antibodiesBlock).toContain(".option('--offset <n>'");
    expect(antibodies).toContain('export function parseAntibodiesStatsOffset');
  });

  it('documents antibodies preflight --limit as a bounded positive integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--limit');
    expect(antibodiesSection).toContain('Must be a positive integer up to 1000');
    expect(antibodiesSection).toContain('or preflight warnings');
    expect(antibodiesSection).toContain('savestate antibodies preflight --limit 5');
    expect(antibodiesBlock).toContain(".option('--limit <n>'");
    expect(antibodies).toContain('[--semantic] [--offset <n>] [--limit <n>|--page-size <n>] [--json]');
    expect(antibodies).toContain('export function parseAntibodiesPreflightLimit');
  });

  it('documents antibodies preflight --offset as a bounded non-negative integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('warnings on <code>preflight</code>');
    expect(antibodiesSection).toContain('savestate antibodies preflight --offset 10 --limit 5');
    expect(antibodiesBlock).toContain(".option('--offset <n>'");
    expect(antibodies).toContain('export function parseAntibodiesPreflightOffset');
  });

  it('documents antibodies add --limit as a bounded positive integer', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    const antibodiesBlock = cli.slice(
      cli.indexOf("command('antibodies <subcommand>')"),
      cli.indexOf("command('eval <subcommand>')"),
    );
    expect(antibodiesSection).toContain('--limit');
    expect(antibodiesSection).toContain('Must be a positive integer up to 1000');
    expect(antibodiesSection).toContain('or add status field rows');
    expect(antibodiesSection).toContain('savestate antibodies add --tool write --error-code EACCES --limit 5');
    expect(antibodiesBlock).toContain(".option('--limit <n>'");
    expect(antibodies).toContain('export function parseAntibodiesAddLimit');
  });

  it('documents antibodies --json', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('savestate antibodies list --json');
  });

  it('documents antibodies preflight --json', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('blocked, elapsed, semantic, and warnings with rule id, risk, intervention, confidence, safe action, and reasons');
    expect(antibodiesSection).toContain('savestate antibodies preflight --tool write --path ./secret.env --json');
  });

  it('documents antibodies preflight --json when missing', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('found, blocked, elapsedMs, semanticUsed');
    expect(antibodiesSection).toContain('savestate antibodies preflight --json');
    expect(antibodies).toContain('export function formatAntibodiesPreflightMissingJson');
  });

  it('documents antibodies list --json', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('id, risk, intervention, active, confidence, hits, overrides, and safe action');
    expect(antibodiesSection).toContain('savestate antibodies list --json');
  });

  it('documents antibodies list --json when missing', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('found, total, shown');
    expect(antibodiesSection).toContain('savestate antibodies list --json');
    expect(antibodies).toContain('export function formatAntibodiesListMissingJson');
  });

  it('documents antibodies stats --json', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('counts plus per-rule hits and overrides');
    expect(antibodiesSection).toContain('savestate antibodies stats --json');
  });

  it('documents antibodies stats --json when missing', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('found, totalRules, activeRules, retiredRules, totalHits, totalOverrides');
    expect(antibodiesSection).toContain('savestate antibodies stats --json');
    expect(antibodies).toContain('export function formatAntibodiesStatsMissingJson');
  });

  it('documents antibodies add --json', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('id, risk, safe action, and confidence');
    expect(antibodiesSection).toContain('savestate antibodies add --tool write --error-code EACCES --risk high --safe-action check_permissions --json');
  });

  it('documents antibodies add --json when missing', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--json');
    expect(antibodiesSection).toContain('scripting');
    expect(antibodiesSection).toContain('found, added, id');
    expect(antibodiesSection).toContain('savestate antibodies add --json');
    expect(antibodies).toContain('export function formatAntibodiesAddMissingJson');
  });

  it('documents antibodies --tool as a single tool name', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--tool');
    expect(antibodiesSection).toContain('Must be a single non-empty tool name');
    expect(antibodies).toContain('export function parseAntibodiesTool');
  });

  it('documents antibodies --error-code as a single error code', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--error-code');
    expect(antibodiesSection).toContain('Must be a single non-empty error code');
    expect(antibodies).toContain('export function parseAntibodiesErrorCode');
  });

  it('documents antibodies --path-prefix as a single path prefix', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--path-prefix');
    expect(antibodiesSection).toContain('Must be a single non-empty path prefix');
    expect(antibodies).toContain('export function parseAntibodiesPathPrefix');
  });

  it('documents antibodies --path as a single path', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--path');
    expect(antibodiesSection).toContain('Must be a single non-empty path');
    expect(antibodies).toContain('export function parseAntibodiesPath');
  });

  it('documents antibodies --tags as one or more non-empty antibody tags', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--tags');
    expect(antibodiesSection).toContain('Must be one or more non-empty antibody tags (comma-separated)');
    expect(antibodies).toContain('export function parseAntibodiesTags');
  });

  it('documents antibodies --id as a single rule id', () => {
    const antibodiesSection = docs.slice(docs.indexOf('id="antibodies"'), docs.indexOf('id="schedule"'));
    expect(antibodiesSection).toContain('--id');
    expect(antibodiesSection).toContain('Must be a single non-empty rule id');
    expect(antibodies).toContain('export function parseAntibodiesId');
  });

  it('lists savestate schedule in the command overview', () => {
    expect(docs).toContain('id="schedule"');
    expect(docs).toContain('savestate schedule');
  });

  it('documents schedule --every, --disable, and --status', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    expect(scheduleSection).toContain('--every');
    expect(scheduleSection).toContain('--disable');
    expect(scheduleSection).toContain('--status');
    expect(scheduleSection).toContain('Pro or Team');
    expect(scheduleSection).toContain('snapshot --label auto');
  });

  it('documents schedule --every as a bounded duration', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    expect(scheduleSection).toContain('--every');
    expect(scheduleSection).toContain('duration like 1h, 6h, 12h, or 1d up to 7 days');
    expect(schedule).toContain('export function parseScheduleEvery');
  });

  it('registers --json on savestate schedule', () => {
    const scheduleBlock = cli.slice(cli.indexOf("command('schedule')"), cli.indexOf("command('migrate')"));
    expect(scheduleBlock).toContain(".option('--json'");
  });

  it('documents schedule --json', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    expect(scheduleSection).toContain('--json');
    expect(scheduleSection).toContain('scripting');
    expect(scheduleSection).toContain('savestate schedule --json');
  });

  it('documents schedule --json when missing', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    expect(scheduleSection).toContain('--json');
    expect(scheduleSection).toContain('scripting');
    expect(scheduleSection).toContain('found, enabled, running, supported');
    expect(scheduleSection).toContain('savestate schedule --json');
    expect(schedule).toContain('export function formatScheduleMissingJson');
  });

  it('documents schedule --limit as a bounded positive integer', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    const scheduleBlock = cli.slice(cli.indexOf("command('schedule')"), cli.indexOf("command('migrate')"));
    expect(scheduleSection).toContain('--limit');
    expect(scheduleSection).toContain('Must be a positive integer up to 1000');
    expect(scheduleSection).toContain('status field rows');
    expect(scheduleSection).toContain('savestate schedule --limit 5');
    expect(scheduleBlock).toContain(".option('--limit <n>'");
    expect(schedule).toContain('export function parseScheduleLimit');
  });

  it('documents schedule --offset as a bounded non-negative integer', () => {
    const scheduleSection = docs.slice(docs.indexOf('id="schedule"'), docs.indexOf('id="migrate"'));
    const scheduleBlock = cli.slice(cli.indexOf("command('schedule')"), cli.indexOf("command('migrate')"));
    expect(scheduleSection).toContain('--offset');
    expect(scheduleSection).toContain('Must be a non-negative integer up to 1000');
    expect(scheduleSection).toContain('savestate schedule --offset 10 --limit 5');
    expect(scheduleBlock).toContain(".option('--offset <n>'");
    expect(schedule).toContain('export function parseScheduleOffset');
  });

  it('lists savestate migrate in the command overview', () => {
    expect(docs).toContain('id="migrate"');
    expect(docs).toContain('savestate migrate');
  });

  it('documents migrate --from, --to, --list, and --dry-run', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--from');
    expect(migrateSection).toContain('--to');
    expect(migrateSection).toContain('--list');
    expect(migrateSection).toContain('--dry-run');
    expect(migrateSection).toContain('compatibility report');
  });

  it('registers --json on savestate migrate', () => {
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateBlock).toContain(".option('--json'");
  });

  it('documents migrate --json', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--json');
    expect(migrateSection).toContain('scripting');
    expect(migrateSection).toContain('savestate migrate --list --json');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --dry-run --json');
    expect(migrateSection).toContain('omits source refs');
  });

  it('documents migrate --json when missing', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--json');
    expect(migrateSection).toContain('scripting');
    expect(migrateSection).toContain('found, source, target, feasibility');
    expect(migrateSection).toContain('savestate migrate --json');
    expect(migrate).toContain('export function formatMigrateMissingJson');
  });

  it('documents migrate --review, --resume, --include, --force, --verbose, and --no-color', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--review');
    expect(migrateSection).toContain('--resume');
    expect(migrateSection).toContain('--include');
    expect(migrateSection).toContain('--force');
    expect(migrateSection).toContain('--verbose');
    expect(migrateSection).toContain('--no-color');
    expect(migrateSection).toContain('instructions');
    expect(migrateSection).toContain('memories');
    expect(migrateSection).toContain('conversations');
    expect(migrateSection).toContain('files');
    expect(migrateSection).toContain('customBots');
    expect(migrateSection).toContain('manual attention');
    expect(migrateSection).toContain('interrupted');
  });

  it('documents migrate --include as known migrate types', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--include');
    expect(migrateSection).toContain('Must be one or more of: instructions, memories, conversations, files, customBots');
    expect(migrate).toContain('export function parseMigrateInclude');
  });

  it('documents migrate --exclude as known migrate types', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--exclude');
    expect(migrateSection).toContain('Must be one or more of: instructions, memories, conversations, files, customBots');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --exclude conversations --force');
    expect(migrateBlock).toContain(".option('--exclude <types>'");
    expect(migrate).toContain('export function parseMigrateExclude');
  });

  it('documents migrate --from as a known platform', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--from');
    expect(migrateSection).toContain('Must be one of: chatgpt, claude, gemini, copilot');
    expect(migrate).toContain('export function parseMigrateFrom');
  });

  it('documents migrate --to as a known platform', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--to');
    expect(migrateSection).toContain('Must be one of: chatgpt, claude, gemini, copilot');
    expect(migrate).toContain('export function parseMigrateTo');
  });

  it('documents migrate --snapshot as a single snapshot id', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    expect(migrateSection).toContain('--snapshot');
    expect(migrateSection).toContain('Must be a single non-empty snapshot id');
    expect(migrate).toContain('export function parseMigrateSnapshot');
  });

  it('documents migrate --label as a single snapshot label', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--label');
    expect(migrateSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --label backup');
    expect(migrateBlock).toContain(".option('--label <label>'");
    expect(migrate).toContain('export function parseMigrateLabel');
  });

  it('documents migrate --tag as a single snapshot tag', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--tag');
    expect(migrateSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --tag work');
    expect(migrateBlock).toContain(".option('--tag <tag>'");
    expect(migrate).toContain('export function parseMigrateTag');
  });

  it('documents migrate --since as an ISO 8601 date', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--since');
    expect(migrateSection).toContain('Must be an ISO 8601 date');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --since 2026-04-01');
    expect(migrateBlock).toContain(".option('--since <date>'");
    expect(migrate).toContain('export function parseMigrateSince');
  });

  it('documents migrate --until as an ISO 8601 date', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--until');
    expect(migrateSection).toContain('Must be an ISO 8601 date');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --until 2026-06-01');
    expect(migrateBlock).toContain(".option('--until <date>'");
    expect(migrate).toContain('export function parseMigrateUntil');
  });

  it('documents migrate --adapter as a known adapter', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--adapter');
    expect(migrateSection).toContain('Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --adapter chatgpt');
    expect(migrateBlock).toContain(".option('--adapter <id>'");
    expect(migrate).toContain('export function parseMigrateAdapter');
  });

  it('documents migrate --limit as a bounded snapshot window', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--limit');
    expect(migrateSection).toContain('Must be a positive integer up to 1000');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --limit 5');
    expect(migrateBlock).toContain(".option('--limit <n>'");
    expect(migrate).toContain('export function parseMigrateLimit');
  });

  it('documents migrate --offset as a bounded non-negative integer', () => {
    const migrateSection = docs.slice(docs.indexOf('id="migrate"'), docs.indexOf('id="trust"'));
    const migrateBlock = cli.slice(cli.indexOf("command('migrate')"), cli.indexOf("command('cloud'"));
    expect(migrateSection).toContain('--offset');
    expect(migrateSection).toContain('Must be a non-negative integer up to 1000');
    expect(migrateSection).toContain('savestate migrate --from chatgpt --to claude --offset 10 --limit 5');
    expect(migrateBlock).toContain(".option('--offset <n>'");
    expect(migrate).toContain('export function parseMigrateOffset');
  });

  it('lists savestate trust in the command overview', () => {
    expect(docs).toContain('id="trust"');
    expect(docs).toContain('savestate trust');
  });

  it('documents trust status, audit, and deny', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('status');
    expect(trustSection).toContain('audit');
    expect(trustSection).toContain('deny');
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('--reason');
    expect(trustSection).toContain('WriteGate');
  });

  it('registers --json on savestate trust status', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const statusBlock = trustBlock.slice(
      trustBlock.indexOf("command('status')"),
      trustBlock.indexOf("command('audit')"),
    );
    expect(statusBlock).toContain(".option('--json'");
  });

  it('documents trust --json', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('savestate trust status --json');
  });

  it('registers --json on savestate trust deny remove', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const removeBlock = trustBlock.slice(
      trustBlock.indexOf("command('remove <pattern>')"),
      trustBlock.lastIndexOf("command('list')"),
    );
    expect(removeBlock).toContain(".option('--json'");
  });

  it('documents trust deny remove --json', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('pattern and removed count');
    expect(trustSection).toContain('savestate trust deny remove secret.env --json');
  });

  it('documents trust deny remove --json when missing', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('found, pattern, removed');
    expect(trustSection).toContain('savestate trust deny remove secret.env --json');
    expect(trust).toContain('export function formatTrustDenyRemoveMissingJson');
  });

  it('documents trust deny remove --limit as a bounded positive integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const removeBlock = trustBlock.slice(
      trustBlock.indexOf("command('remove <pattern>')"),
      trustBlock.lastIndexOf("command('list')"),
    );
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('Must be a positive integer up to 1000');
    expect(trustSection).toContain('savestate trust deny remove secret.env --limit 5');
    expect(removeBlock).toContain(".option('--limit <n>'");
    expect(trust).toContain('export function parseTrustDenyRemoveLimit');
  });

  it('documents trust deny remove --offset as a bounded non-negative integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const removeBlock = trustBlock.slice(
      trustBlock.indexOf("command('remove <pattern>')"),
      trustBlock.lastIndexOf("command('list')"),
    );
    expect(trustSection).toContain('savestate trust deny remove secret.env --offset 1 --limit 2');
    expect(removeBlock).toContain(".option('--offset <n>'");
    expect(trust).toContain('export function parseTrustDenyRemoveOffset');
  });

  it('registers --json on savestate trust deny list', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const listBlock = trustBlock.slice(trustBlock.lastIndexOf("command('list')"));
    expect(listBlock).toContain(".option('--json'");
  });

  it('documents trust deny list --json', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('pattern, reason, actor, and epoch');
    expect(trustSection).toContain('savestate trust deny list --json');
  });

  it('documents trust deny list --limit as a bounded positive integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const listBlock = trustBlock.slice(trustBlock.lastIndexOf("command('list')"));
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('Must be a positive integer up to 1000');
    expect(trustSection).toContain('savestate trust deny list --limit 5');
    expect(listBlock).toContain(".option('--limit <n>'");
    expect(trust).toContain('export function parseTrustDenyListLimit');
  });

  it('registers and documents trust deny list --page-size', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const listBlock = trustBlock.slice(trustBlock.lastIndexOf("command('list')"));
    expect(listBlock).toContain(".option('--page-size <n>'");
    expect(trustSection).toContain('savestate trust deny list --page-size 5');
    expect(trustSection).toContain('deny list</code>; use one page-size option at a time');
    expect(trust).toContain('export function resolveTrustDenyListLimit');
  });

  it('documents trust deny list --offset as a bounded non-negative integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const listBlock = trustBlock.slice(trustBlock.lastIndexOf("command('list')"));
    expect(trustSection).toContain('--offset');
    expect(trustSection).toContain('Must be a non-negative integer up to 1000');
    expect(trustSection).toContain('savestate trust deny list --offset 10 --limit 5');
    expect(listBlock).toContain(".option('--offset <n>'");
    expect(trust).toContain('export function parseTrustDenyListOffset');
  });

  it('documents trust status --limit as a bounded positive integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const statusBlock = trustBlock.slice(
      trustBlock.indexOf("command('status')"),
      trustBlock.indexOf("command('audit')"),
    );
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('Must be a positive integer up to 1000');
    expect(trustSection).toContain('or maximum state or scope metric rows on');
    expect(trustSection).toContain('savestate trust status --limit 5');
    expect(statusBlock).toContain(".option('--limit <n>'");
    expect(trust).toContain('export function parseTrustStatusLimit');
  });

  it('documents trust status --page-size as the readable limit alias', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const statusBlock = trustBlock.slice(
      trustBlock.indexOf("command('status')"),
      trustBlock.indexOf("command('audit')"),
    );
    expect(trustSection).toContain('savestate trust status --page-size 5');
    expect(statusBlock).toContain(".option('--page-size <n>'");
    expect(trust).toContain('resolveTrustStatusLimit');
  });

  it('documents trust status --offset as a bounded non-negative integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const statusBlock = trustBlock.slice(
      trustBlock.indexOf("command('status')"),
      trustBlock.indexOf("command('audit')"),
    );
    expect(trustSection).toContain('--offset');
    expect(trustSection).toContain('Must be a non-negative integer up to 1000');
    expect(trustSection).toContain('savestate trust status --offset 10 --limit 5');
    expect(statusBlock).toContain(".option('--offset <n>'");
    expect(trust).toContain('export function parseTrustStatusOffset');
  });

  it('documents trust status --fail-on-breach for monitoring', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const statusBlock = trustBlock.slice(
      trustBlock.indexOf("command('status')"),
      trustBlock.indexOf("command('audit')"),
    );
    expect(trustSection).toContain('--fail-on-breach');
    expect(trustSection).toContain('savestate trust status --json --fail-on-breach');
    expect(statusBlock).toContain(".option('--fail-on-breach'");
    expect(trust).toContain('trustStatusExitCode');
  });

  it('describes trust pagination inputs as decimal integers in CLI help', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    expect(trustBlock).toContain('positive decimal integer up to 1000');
    expect(trustBlock).toContain('non-negative decimal integer up to 1000');
    expect(trustBlock).toContain('default 50');
  });

  it('registers --json on savestate trust audit', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const auditBlock = trustBlock.slice(
      trustBlock.indexOf("command('audit')"),
      trustBlock.indexOf("command('deny')"),
    );
    expect(auditBlock).toContain(".option('--json'");
  });

  it('documents trust audit --json', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('entry id, states, actor, and reason');
    expect(trustSection).toContain('savestate trust audit --json');
  });

  it('documents trust audit --limit as a bounded positive integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('positive integer up to 1000');
    expect(trust).toContain('export function parseTrustAuditLimit');
  });

  it('documents trust audit --page-size as the readable limit alias', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const auditBlock = trustBlock.slice(
      trustBlock.indexOf("command('audit')"),
      trustBlock.indexOf("command('deny')"),
    );
    expect(trustSection).toContain('--page-size');
    expect(trustSection).toContain('readable alias for');
    expect(trustSection).toContain('savestate trust audit --page-size 20');
    expect(auditBlock).toContain(".option('--page-size <n>'");
    expect(trust).toContain('resolveTrustAuditLimit');
  });

  it('documents trust audit --offset as a bounded non-negative integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const auditBlock = trustBlock.slice(
      trustBlock.indexOf("command('audit')"),
      trustBlock.indexOf("command('deny')"),
    );
    expect(trustSection).toContain('--offset');
    expect(trustSection).toContain('Must be a non-negative integer up to 1000');
    expect(trustSection).toContain('savestate trust audit --offset 10 --limit 5');
    expect(auditBlock).toContain(".option('--offset <n>'");
    expect(trust).toContain('export function parseTrustAuditOffset');
  });

  it('documents trust JSON pagination metadata', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('pagination');
    expect(trustSection).toContain('nextOffset');
    expect(trustSection).toContain('Pass <code>nextOffset</code> back with <code>--offset</code>');
  });

  it('documents trust --reason as a non-empty reason', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--reason');
    expect(trustSection).toContain('Must be a non-empty reason');
    expect(trust).toContain('export function parseTrustReason');
  });

  it('documents trust --by as a single actor id', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--by');
    expect(trustSection).toContain('Must be a single non-empty actor id');
    expect(trust).toContain('export function parseTrustBy');
  });

  it('documents trust deny pattern as a single denylist pattern', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('&lt;pattern&gt;');
    expect(trustSection).toContain('Must be a single non-empty denylist pattern');
    expect(trust).toContain('export function parseTrustPattern');
  });

  it('registers --json on savestate trust deny add', () => {
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const addBlock = trustBlock.slice(
      trustBlock.indexOf("command('add <pattern>')"),
      trustBlock.indexOf("command('remove <pattern>')"),
    );
    expect(addBlock).toContain(".option('--json'");
  });

  it('documents trust deny add --json', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    expect(trustSection).toContain('--json');
    expect(trustSection).toContain('scripting');
    expect(trustSection).toContain('pattern, reason, and actor');
    expect(trustSection).toContain('savestate trust deny add secret.env --reason "contains credentials" --json');
  });

  it('documents trust deny add --limit as a bounded positive integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const addBlock = trustBlock.slice(
      trustBlock.indexOf("command('add <pattern>')"),
      trustBlock.indexOf("command('remove <pattern>')"),
    );
    expect(trustSection).toContain('--limit');
    expect(trustSection).toContain('Must be a positive integer up to 1000');
    expect(trustSection).toContain('savestate trust deny add secret.env --reason "contains credentials" --limit 5');
    expect(addBlock).toContain(".option('--limit <n>'");
    expect(trust).toContain('export function parseTrustDenyAddLimit');
  });

  it('documents trust deny add --offset as a bounded non-negative integer', () => {
    const trustSection = docs.slice(docs.indexOf('id="trust"'), docs.indexOf('id="team"'));
    const trustBlock = cli.slice(cli.indexOf("command('trust')"), cli.indexOf("command('prune')"));
    const addBlock = trustBlock.slice(
      trustBlock.indexOf("command('add <pattern>')"),
      trustBlock.indexOf("command('remove <pattern>')"),
    );
    expect(trustSection).toContain('savestate trust deny add secret.env --offset 1 --limit 2');
    expect(addBlock).toContain(".option('--offset <n>'");
    expect(trust).toContain('export function parseTrustDenyAddOffset');
  });

  it('lists savestate team in the command overview', () => {
    expect(docs).toContain('id="team"');
    expect(docs).toContain('savestate team');
  });

  it('documents team status, members, invite, and audit', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('status');
    expect(teamSection).toContain('members');
    expect(teamSection).toContain('invite');
    expect(teamSection).toContain('audit');
    expect(teamSection).toContain('--role');
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('--since');
    expect(teamSection).toContain('--until');
    expect(teamSection).toContain('--limit');
    expect(teamSection).toContain('--format');
    expect(teamSection).toContain('savestate login');
    expect(teamSection).toContain('admin');
    expect(teamSection).toContain('viewer');
  });

  it('documents team subcommand as a single team action', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('&lt;subcommand&gt;');
    expect(teamSection).toContain('Must be a single non-empty subcommand');
    expect(team).toContain('export function parseTeamSubcommand');
    expect(cli).toContain('single non-empty subcommand: status, members, invite, or audit');
  });

  it('registers --json on savestate team status', () => {
    const statusBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(statusBlock).toContain(".option('--json'");
  });

  it('documents team status --json', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('id, name, and role');
    expect(teamSection).toContain('savestate team status --json');
  });

  it('documents team status --json when missing', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('found, id, name, role');
    expect(teamSection).toContain('savestate team status --json');
    expect(team).toContain('export function formatTeamStatusMissingJson');
  });

  it('documents team status --limit as a bounded positive integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--limit');
    expect(teamSection).toContain('Must be a positive integer up to 1000');
    expect(teamSection).toContain('or status field rows on');
    expect(teamSection).toContain('savestate team status --limit 5');
    expect(teamBlock).toContain(".option('--limit <n>'");
    expect(team).toContain('export function parseTeamStatusLimit');
  });

  it('registers --json on savestate team members', () => {
    const membersBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(membersBlock).toContain(".option('--json'");
  });

  it('documents team members --json', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('email, role, and invite timestamps');
    expect(teamSection).toContain('savestate team members --json');
  });

  it('documents team members --limit as a bounded positive integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--limit');
    expect(teamSection).toContain('Must be a positive integer up to 1000');
    expect(teamSection).toContain('savestate team members --limit 5');
    expect(teamBlock).toContain(".option('--limit <n>'");
    expect(team).toContain('export function parseTeamMembersLimit');
  });

  it('documents team members --offset as a bounded non-negative integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--offset');
    expect(teamSection).toContain('Must be a non-negative integer up to 1000');
    expect(teamSection).toContain('savestate team members --offset 10 --limit 5');
    expect(teamBlock).toContain(".option('--offset <n>'");
    expect(team).toContain('export function parseTeamMembersOffset');
  });

  it('documents team members --json when missing', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('found, name, total, shown');
    expect(teamSection).toContain('savestate team members --json');
    expect(team).toContain('export function formatTeamMembersMissingJson');
  });

  it('registers --json on savestate team invite', () => {
    const inviteBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(inviteBlock).toContain(".option('--json'");
  });

  it('documents team invite --role as known invite roles', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--role');
    expect(teamSection).toContain('Must be one of: admin, member, viewer');
    expect(team).toContain('export function parseTeamInviteRole');
  });

  it('documents team invite email as a single email address', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('&lt;email&gt;');
    expect(teamSection).toContain('Must be a single non-empty email address');
    expect(team).toContain('export function parseTeamInviteEmail');
  });

  it('documents team invite --json', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('invited email, role, and invite timestamps');
    expect(teamSection).toContain('savestate team invite user@example.com --role viewer --json');
  });

  it('documents team invite --json when missing', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('found, email, role');
    expect(teamSection).toContain('savestate team invite user@example.com --role viewer --json');
    expect(team).toContain('export function formatTeamInviteMissingJson');
  });

  it('documents team invite --limit as a bounded positive integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--limit');
    expect(teamSection).toContain('Must be a positive integer up to 1000');
    expect(teamSection).toContain('savestate team invite user@example.com --limit 5');
    expect(teamBlock).toContain(".option('--limit <n>'");
    expect(team).toContain('export function parseTeamInviteLimit');
  });

  it('documents team audit --format as known audit formats', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--format');
    expect(teamSection).toContain('Must be one of: csv, json');
    expect(team).toContain('export function parseTeamAuditFormat');
  });

  it('documents team audit --since as an ISO 8601 date', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--since');
    expect(teamSection).toContain('Must be an ISO 8601 date');
    expect(team).toContain('export function parseTeamAuditSince');
  });

  it('documents team audit --until as an ISO 8601 date', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--until');
    expect(teamSection).toContain('Must be an ISO 8601 date');
    expect(team).toContain('export function parseTeamAuditUntil');
  });

  it('documents team audit --limit as a bounded positive integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--limit');
    expect(teamSection).toContain('Must be a positive integer up to 1000');
    expect(teamSection).toContain('savestate team audit --limit 20 --json');
    expect(teamBlock).toContain(".option('--limit <n>'");
    expect(team).toContain('export function parseTeamAuditLimit');
  });

  it('documents team audit --offset as a bounded non-negative integer', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    const teamBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(teamSection).toContain('--offset');
    expect(teamSection).toContain('Must be a non-negative integer up to 1000');
    expect(teamSection).toContain('savestate team audit --offset 10 --limit 5');
    expect(teamBlock).toContain(".option('--offset <n>'");
    expect(team).toContain('export function parseTeamAuditOffset');
  });

  it('registers --json on savestate team audit', () => {
    const auditBlock = cli.slice(
      cli.indexOf("command('team <subcommand> [args...]')"),
      cli.indexOf('registerTraceCommands(program)'),
    );
    expect(auditBlock).toContain(".option('--json'");
  });

  it('documents team audit --json', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('id, action, actor, resource, and timestamp');
    expect(teamSection).toContain('savestate team audit --json');
  });

  it('documents team audit --json when missing', () => {
    const teamSection = docs.slice(docs.indexOf('id="team"'), docs.indexOf('id="eval"'));
    expect(teamSection).toContain('--json');
    expect(teamSection).toContain('scripting');
    expect(teamSection).toContain('found, teamId, count, nextCursor');
    expect(teamSection).toContain('savestate team audit --json');
    expect(team).toContain('export function formatTeamAuditMissingJson');
  });

  it('lists savestate eval in the command overview', () => {
    expect(docs).toContain('id="eval"');
    expect(docs).toContain('savestate eval');
  });

  it('documents eval quality, report, and --threshold', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('quality');
    expect(evalSection).toContain('report');
    expect(evalSection).toContain('--threshold');
    expect(evalSection).toContain('--suite');
    expect(evalSection).toContain('--verbose');
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('0.7');
    expect(evalSection).toContain('.savestate/benchmarks/');
  });

  it('documents eval --threshold as a number between 0 and 1', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--threshold');
    expect(evalSection).toContain('number between 0 and 1');
    expect(evalSource).toContain('export function parseEvalThreshold');
  });

  it('documents eval --suite as a single non-empty name', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--suite');
    expect(evalSection).toContain('single non-empty name');
    expect(evalSource).toContain('export function parseEvalSuite');
  });

  it('documents eval --limit as a bounded positive integer', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalSection).toContain('--limit');
    expect(evalSection).toContain('Must be a positive integer up to 1000');
    expect(evalSection).toContain('savestate eval report --limit 5');
    expect(evalBlock).toContain(".option('--limit <n>'");
    expect(evalSource).toContain('export function parseEvalLimit');
  });

  it('documents eval report --limit as a bounded positive integer', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalSection).toContain('--limit');
    expect(evalSection).toContain('Must be a positive integer up to 1000');
    expect(evalSection).toContain('run on <code>quality</code> or show on <code>report</code>');
    expect(evalSection).toContain('savestate eval report --limit 5');
    expect(evalBlock).toContain(".option('--limit <n>'");
    expect(evalBlock).toContain(".option('--page-size <n>'");
    expect(evalSource).toContain('export function parseEvalReportLimit');
  });

  it('documents eval report --offset as a bounded non-negative integer', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalSection).toContain('--offset');
    expect(evalSection).toContain('Must be a non-negative integer up to 1000');
    expect(evalSection).toContain('savestate eval report --offset 10 --limit 5');
    expect(evalBlock).toContain(".option('--offset <n>'");
    expect(evalSource).toContain('export function parseEvalReportOffset');
  });

  it('documents eval quality --limit as a bounded positive integer', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalSection).toContain('--limit');
    expect(evalSection).toContain('Must be a positive integer up to 1000');
    expect(evalSection).toContain('run on <code>quality</code> or show on <code>report</code>');
    expect(evalSection).toContain('savestate eval quality --limit 5');
    expect(evalSection).toContain('savestate eval quality --page-size 5');
    expect(evalBlock).toContain(".option('--limit <n>'");
    expect(evalSource).toContain('export function parseEvalQualityLimit');
  });

  it('documents eval quality --offset as a bounded non-negative integer', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalSection).toContain('--offset');
    expect(evalSection).toContain('Must be a non-negative integer up to 1000');
    expect(evalSection).toContain('savestate eval quality --offset 10 --limit 5');
    expect(evalBlock).toContain(".option('--offset <n>'");
    expect(evalSource).toContain('export function parseEvalQualityOffset');
  });

  it('documents eval subcommand as a single eval action', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('&lt;subcommand&gt;');
    expect(evalSection).toContain('Must be a single non-empty subcommand');
    expect(evalSource).toContain('export function parseEvalSubcommand');
    expect(cli).toContain('single non-empty subcommand: quality or report');
  });

  it('registers --json on savestate eval', () => {
    const evalBlock = cli.slice(cli.indexOf("command('eval <subcommand>')"), cli.indexOf("command('search <query>')"));
    expect(evalBlock).toContain(".option('--json'");
  });

  it('documents eval --json', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('scripting');
    expect(evalSection).toContain('savestate eval report --json');
  });

  it('documents eval report --json when missing', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('scripting');
    expect(evalSection).toContain('found, suiteCount, passed, total, passRate');
    expect(evalSection).toContain('savestate eval report --json');
    expect(evalSource).toContain('export function formatEvalReportMissingJson');
  });

  it('documents eval quality --json when missing', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('scripting');
    expect(evalSection).toContain('found, suite, suiteCount, passed, total, passRate');
    expect(evalSection).toContain('savestate eval quality --suite recall --threshold 0.9 --json');
    expect(evalSource).toContain('export function formatEvalQualityMissingJson');
  });

  it('documents eval quality --json when SaveState is not initialized', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('scripting');
    expect(evalSection).toContain(
      'When SaveState is not initialized, <code>quality</code> emits a missing summary (found, suite, suiteCount, passed, total, passRate',
    );
    expect(evalSection).toContain('savestate eval quality --suite recall --threshold 0.9 --json');
    expect(evalSource).toContain('export function formatEvalQualityMissingJson');
    expect(evalSource).toContain("options.json && subcommand === 'quality'");
  });

  it('documents eval report --json when SaveState is not initialized', () => {
    const evalSection = docs.slice(docs.indexOf('id="eval"'), docs.indexOf('id="login"'));
    expect(evalSection).toContain('--json');
    expect(evalSection).toContain('scripting');
    expect(evalSection).toContain(
      'When SaveState is not initialized, <code>report</code> emits a missing summary (found, suiteCount, passed, total, passRate',
    );
    expect(evalSection).toContain('savestate eval report --json');
    expect(evalSource).toContain('export function formatEvalReportMissingJson');
    expect(evalSource).toContain("options.json && subcommand === 'report'");
  });

  it('lists savestate login and logout in the command overview', () => {
    expect(docs).toContain('id="login"');
    expect(docs).toContain('id="logout"');
    expect(docs).toContain('savestate login');
    expect(docs).toContain('savestate logout');
  });

  it('registers --json on savestate init', () => {
    const initBlock = cli.slice(cli.indexOf("command('init')"), cli.indexOf("command('snapshot')"));
    expect(initBlock).toContain(".option('--json'");
  });

  it('documents init --limit as a bounded positive integer', () => {
    const initSection = docs.slice(docs.indexOf('id="init"'), docs.indexOf('id="snapshot"'));
    const initBlock = cli.slice(cli.indexOf("command('init')"), cli.indexOf("command('snapshot')"));
    expect(initSection).toContain('--limit');
    expect(initSection).toContain('Must be a positive integer up to 1000');
    expect(initSection).toContain('savestate init --limit 5');
    expect(initBlock).toContain(".option('--limit <n>'");
    expect(init).toContain('export function parseInitLimit');
  });

  it('documents init --page-size as the readable limit alias', () => {
    const initSection = docs.slice(docs.indexOf('id="init"'), docs.indexOf('id="snapshot"'));
    const initBlock = cli.slice(cli.indexOf("command('init')"), cli.indexOf("command('snapshot')"));
    expect(initSection).toContain('--page-size');
    expect(initSection).toContain('savestate init --page-size 5');
    expect(initBlock).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(init).toContain('export function resolveInitLimit');
  });

  it('documents init --offset as a bounded non-negative integer', () => {
    const initSection = docs.slice(docs.indexOf('id="init"'), docs.indexOf('id="snapshot"'));
    const initBlock = cli.slice(cli.indexOf("command('init')"), cli.indexOf("command('snapshot')"));
    expect(initSection).toContain('--offset');
    expect(initSection).toContain('savestate init --offset 1 --limit 5');
    expect(initBlock).toContain(".option('--offset <n>'");
    expect(init).toContain('export function parseInitOffset');
  });

  it('documents init --json', () => {
    const initSection = docs.slice(docs.indexOf('id="init"'), docs.indexOf('id="snapshot"'));
    expect(initSection).toContain('--json');
    expect(initSection).toContain('Cannot be combined with');
    expect(initSection).toContain('scripting');
    expect(initSection).toContain('savestate init --json');
  });

  it('registers --json on savestate login', () => {
    const loginBlock = cli.slice(cli.indexOf("command('login')"), cli.indexOf("command('logout')"));
    expect(loginBlock).toContain(".option('--json'");
  });

  it('documents login --limit as a bounded positive integer', () => {
    const loginSection = docs.slice(docs.indexOf('id="login"'), docs.indexOf('id="logout"'));
    const loginBlock = cli.slice(cli.indexOf("command('login')"), cli.indexOf("command('logout')"));
    expect(loginSection).toContain('--limit');
    expect(loginSection).toContain('--page-size');
    expect(loginSection).toContain('Must be a positive integer up to 1000');
    expect(loginSection).toContain('savestate login --limit 5');
    expect(loginSection).toContain('savestate login --page-size 5');
    expect(loginBlock).toContain(".option('--limit <n>'");
    expect(loginBlock).toContain(".option('--page-size <n>'");
    expect(loginBlock).toContain(".option('--page <n>'");
    expect(loginBlock).toContain(".option('--offset <n>'");
    expect(loginSection).toContain('savestate login --page 2 --page-size 2');
    expect(login).toContain('export function parseLoginLimit');
  });

  it('documents login --json', () => {
    const loginSection = docs.slice(docs.indexOf('id="login"'), docs.indexOf('id="logout"'));
    expect(loginSection).toContain('--json');
    expect(loginSection).toContain('scripting');
    expect(loginSection).toContain('savestate login --key ss_live_... --json');
  });

  it('documents login --json when missing', () => {
    const loginSection = docs.slice(docs.indexOf('id="login"'), docs.indexOf('id="logout"'));
    expect(loginSection).toContain('--json');
    expect(loginSection).toContain('scripting');
    expect(loginSection).toContain('found, authenticated, email, tier');
    expect(loginSection).toContain('savestate login --json');
    expect(login).toContain('export function formatLoginMissingJson');
  });

  it('registers --json on savestate logout', () => {
    const logoutBlock = cli.slice(cli.indexOf("command('logout')"), cli.indexOf("command('schedule')"));
    expect(logoutBlock).toContain(".option('--json'");
  });

  it('documents logout --limit as a bounded positive integer', () => {
    const logoutSection = docs.slice(docs.indexOf('id="logout"'), docs.indexOf('id="cloud"'));
    const logoutBlock = cli.slice(cli.indexOf("command('logout')"), cli.indexOf("command('schedule')"));
    expect(logoutSection).toContain('--limit');
    expect(logoutSection).toContain('--page-size');
    expect(logoutSection).toContain('Must be a positive integer up to 1000');
    expect(logoutSection).toContain('savestate logout --limit 5');
    expect(logoutSection).toContain('savestate logout --page-size 5');
    expect(logoutBlock).toContain(".option('--limit <n>'");
    expect(logoutBlock).toContain(".option('--page-size <n>'");
    expect(logoutBlock).toContain(".option('--page <n>'");
    expect(logoutBlock).toContain(".option('--offset <n>'");
    expect(logoutSection).toContain('savestate logout --page 2 --page-size 2');
    expect(login).toContain('export function parseLogoutLimit');
  });

  it('documents logout --json', () => {
    const logoutSection = docs.slice(docs.indexOf('id="logout"'), docs.indexOf('id="cloud"'));
    expect(logoutSection).toContain('--json');
    expect(logoutSection).toContain('scripting');
    expect(logoutSection).toContain('savestate logout --json');
  });

  it('documents logout --json when missing', () => {
    const logoutSection = docs.slice(docs.indexOf('id="logout"'), docs.indexOf('id="cloud"'));
    expect(logoutSection).toContain('--json');
    expect(logoutSection).toContain('scripting');
    expect(logoutSection).toContain('found, loggedOut, hadKey');
    expect(logoutSection).toContain('savestate logout --json');
    expect(login).toContain('export function formatLogoutMissingJson');
  });

  it('documents login --key as a single API key', () => {
    const loginSection = docs.slice(docs.indexOf('id="login"'), docs.indexOf('id="logout"'));
    expect(loginSection).toContain('--key');
    expect(loginSection).toContain('Must be a single non-empty API key');
    expect(login).toContain('export function parseLoginKey');
  });

  it('documents login --key, ss_live_ keys, and logout removing the saved key', () => {
    const loginSection = docs.slice(docs.indexOf('id="login"'), docs.indexOf('id="logout"'));
    expect(loginSection).toContain('--key');
    expect(loginSection).toContain('ss_live_');
    expect(loginSection).toContain('savestate.dev/account');
    expect(loginSection).toContain('savestate init');
    const logoutSection = docs.slice(docs.indexOf('id="logout"'), docs.indexOf('id="cloud"'));
    expect(logoutSection).toContain('savestate logout');
    expect(logoutSection).toContain('saved cloud API key');
  });

  it('lists savestate cloud in the command overview', () => {
    expect(docs).toContain('id="cloud"');
    expect(docs).toContain('savestate cloud');
  });

  it('documents cloud push, pull, list, delete, and --force', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('push');
    expect(cloudSection).toContain('pull');
    expect(cloudSection).toContain('list');
    expect(cloudSection).toContain('delete');
    expect(cloudSection).toContain('--id');
    expect(cloudSection).toContain('--all');
    expect(cloudSection).toContain('--force');
    expect(cloudSection).toContain('Pro or Team');
    expect(cloudSection).toContain('savestate login');
    expect(cloudSection).toContain('.saf.enc');
  });

  it('documents cloud --id as a single snapshot id', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--id');
    expect(cloudSection).toContain('Must be a single non-empty snapshot id');
    expect(cloud).toContain('export function parseCloudId');
  });

  it('documents cloud --adapter as a known adapter', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--adapter');
    expect(cloudSection).toContain('Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf');
    expect(cloudSection).toContain('savestate cloud push --adapter chatgpt');
    expect(cloudBlock).toContain(".option('--adapter <id>'");
    expect(cloud).toContain('export function parseCloudAdapter');
  });

  it('documents cloud --since as an ISO 8601 date', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--since');
    expect(cloudSection).toContain('Must be an ISO 8601 date');
    expect(cloudSection).toContain('savestate cloud push --since 2026-04-01');
    expect(cloudBlock).toContain(".option('--since <date>'");
    expect(cloud).toContain('export function parseCloudSince');
  });

  it('documents cloud --until as an ISO 8601 date', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--until');
    expect(cloudSection).toContain('Must be an ISO 8601 date');
    expect(cloudSection).toContain('savestate cloud push --until 2026-06-01');
    expect(cloudBlock).toContain(".option('--until <date>'");
    expect(cloud).toContain('export function parseCloudUntil');
  });

  it('documents cloud --exclude as known adapters', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--exclude');
    expect(cloudSection).toContain('Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf');
    expect(cloudSection).toContain('savestate cloud push --exclude chatgpt');
    expect(cloudBlock).toContain(".option('--exclude <ids>'");
    expect(cloud).toContain('export function parseCloudExclude');
  });

  it('documents cloud --label as a single snapshot label', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--label');
    expect(cloudSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(cloudSection).toContain('savestate cloud push --label backup');
    expect(cloudBlock).toContain(".option('--label <label>'");
    expect(cloud).toContain('export function parseCloudLabel');
  });

  it('documents cloud --tag as a single snapshot tag', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--tag');
    expect(cloudSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(cloudSection).toContain('savestate cloud push --tag work');
    expect(cloudBlock).toContain(".option('--tag <tag>'");
    expect(cloud).toContain('export function parseCloudTag');
  });

  it('documents cloud --limit as a bounded snapshot cap', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--limit');
    expect(cloudSection).toContain('Must be a positive integer up to 1000');
    expect(cloudSection).toContain('savestate cloud push --limit 5');
    expect(cloudBlock).toContain(".option('--limit <n>'");
    expect(cloud).toContain('export function parseCloudLimit');
  });

  it('documents cloud --offset as a bounded non-negative integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--offset');
    expect(cloudSection).toContain('Must be a non-negative integer up to 1000');
    expect(cloudSection).toContain('savestate cloud push --offset 10 --limit 5');
    expect(cloudBlock).toContain(".option('--offset <n>'");
    expect(cloud).toContain('export function parseCloudOffset');
  });

  it('documents cloud list --limit as a bounded positive integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--limit');
    expect(cloudSection).toContain('Must be a positive integer up to 1000');
    expect(cloudSection).toContain('or show at most N cloud list rows');
    expect(cloudSection).toContain('savestate cloud list --limit 5');
    expect(cloudBlock).toContain(".option('--limit <n>'");
    expect(cloud).toContain('export function parseCloudListLimit');
  });

  it('documents cloud --page-size as the readable --limit alias', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('<code>--page-size &lt;n&gt;</code>');
    expect(cloudSection).toContain('savestate cloud list --offset 10 --page-size 5');
    expect(cloudSection).toContain('readable alias for <code>--limit</code>');
    expect(cloudBlock).toContain(".option('--page-size <n>'");
    expect(cloud).toContain('export function resolveCloudLimit');
  });

  it('documents cloud list --offset as a bounded non-negative integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('skip the first N cloud list rows');
    expect(cloudSection).toContain('savestate cloud list --offset 10 --limit 5');
    expect(cloudBlock).toContain(".option('--offset <n>'");
    expect(cloud).toContain('export function parseCloudListOffset');
  });

  it('documents cloud pull --limit as a bounded positive integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--limit');
    expect(cloudSection).toContain('Must be a positive integer up to 1000');
    expect(cloudSection).toContain('or pull at most N cloud snapshots');
    expect(cloudSection).toContain('savestate cloud pull --limit 5');
    expect(cloudBlock).toContain(".option('--limit <n>'");
    expect(cloud).toContain('export function parseCloudPullLimit');
  });

  it('documents cloud pull --offset as a bounded non-negative integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('skip the first N cloud list/pull rows');
    expect(cloudSection).toContain('savestate cloud pull --offset 10 --limit 5');
    expect(cloudBlock).toContain(".option('--offset <n>'");
    expect(cloud).toContain('parseCloudOffset(options.offset)');
  });

  it('documents cloud delete --limit as a bounded positive integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('--limit');
    expect(cloudSection).toContain('Must be a positive integer up to 1000');
    expect(cloudSection).toContain('or delete at most N cloud snapshots');
    expect(cloudSection).toContain('savestate cloud delete --id ss-2026-01-26 --limit 5');
    expect(cloudBlock).toContain(".option('--limit <n>'");
    expect(cloud).toContain('export function parseCloudDeleteLimit');
  });

  it('documents cloud delete --offset as a bounded non-negative integer', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudSection).toContain('matching cloud snapshots before applying');
    expect(cloudSection).toContain('savestate cloud delete --offset 10 --limit 5');
    expect(cloudBlock).toContain(".option('--offset <n>'");
    expect(cloud).toContain('export function parseCloudDeleteOffset');
  });

  it('documents cloud subcommand as a single cloud action', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('&lt;subcommand&gt;');
    expect(cloudSection).toContain('Must be a single non-empty subcommand');
    expect(cloud).toContain('export function parseCloudSubcommand');
    expect(cli).toContain('single non-empty subcommand: push, pull, list, or delete');
  });

  it('registers --json on savestate cloud', () => {
    const cloudBlock = cli.slice(cli.indexOf("command('cloud <subcommand>')"), cli.indexOf("command('team <subcommand> [args...]')"));
    expect(cloudBlock).toContain(".option('--json'");
  });

  it('documents cloud --json', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain('savestate cloud list --json');
    expect(cloudSection).toContain('savestate cloud pull --json');
    expect(cloudSection).toContain('savestate cloud delete --id ss-2026-01-26 --json');
  });

  it('documents cloud push --json', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain('uploaded count');
    expect(cloudSection).toContain('savestate cloud push --json');
  });

  it('documents cloud push --json when missing', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain('found, id, pushed, failed');
    expect(cloudSection).toContain('savestate cloud push --json');
    expect(cloud).toContain('export function formatCloudPushMissingJson');
  });

  it('documents cloud push --json when SaveState is not initialized', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain(
      'When SaveState is not initialized, <code>push</code> emits a missing summary (found, id, pushed, failed',
    );
    expect(cloudSection).toContain('savestate cloud push --json');
    expect(cloud).toContain('export function formatCloudPushMissingJson');
    expect(cloud).toContain("formatCloudPushMissingJson(id ?? '')");
  });

  it('documents cloud list --json when SaveState is not initialized', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain(
      'When SaveState is not initialized, <code>list</code> emits a missing summary (found, total, shown',
    );
    expect(cloudSection).toContain('savestate cloud list --json');
    expect(cloud).toContain('export function formatCloudListMissingJson');
    expect(cloud).toContain('formatCloudListMissingJson()');
  });

  it('documents found for initialized cloud list JSON', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('cloud list as JSON with <code>found</code>');
  });

  it('documents cloud pull --json when missing', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain('found, id, pulled, failed, skipped');
    expect(cloudSection).toContain('savestate cloud pull --json');
    expect(cloud).toContain('export function formatCloudPullMissingJson');
  });

  it('documents cloud pull --json when SaveState is not initialized', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain(
      'When SaveState is not initialized, <code>pull</code> emits a missing summary (found, id, pulled, failed, skipped',
    );
    expect(cloudSection).toContain('savestate cloud pull --json');
    expect(cloud).toContain('export function formatCloudPullMissingJson');
    expect(cloud).toContain("formatCloudPullMissingJson(id ?? '')");
  });

  it('documents cloud delete --json when missing', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain('found, id, deleted, failed');
    expect(cloudSection).toContain('savestate cloud delete --id ss-2026-01-26 --json');
    expect(cloud).toContain('export function formatCloudDeleteMissingJson');
  });

  it('documents cloud delete --json when SaveState is not initialized', () => {
    const cloudSection = docs.slice(docs.indexOf('id="cloud"'), docs.indexOf('id="mcp"'));
    expect(cloudSection).toContain('--json');
    expect(cloudSection).toContain('scripting');
    expect(cloudSection).toContain(
      'When SaveState is not initialized, <code>delete</code> emits a missing summary (found, id, deleted, failed',
    );
    expect(cloudSection).toContain('savestate cloud delete --id ss-2026-01-26 --json');
    expect(cloud).toContain('export function formatCloudDeleteMissingJson');
    expect(cloud).toContain("formatCloudDeleteMissingJson(id ?? '')");
  });

  it('lists savestate mcp in the command overview', () => {
    expect(docs).toContain('id="mcp"');
    expect(docs).toContain('savestate mcp');
  });

  it('documents mcp serve, status, export, and import', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('serve');
    expect(mcpSection).toContain('status');
    expect(mcpSection).toContain('export');
    expect(mcpSection).toContain('import');
    expect(mcpSection).toContain('--stdio');
    expect(mcpSection).toContain('--port');
    expect(mcpSection).toContain('--agent');
    expect(mcpSection).toContain('--output');
    expect(mcpSection).toContain('--input');
    expect(mcpSection).toContain('--include-snapshots');
    expect(mcpSection).toContain('--merge');
    expect(mcpSection).toContain('savestate init');
    expect(mcpSection).toContain('/docs/mcp.html');
  });

  it('documents mcp serve --port as a TCP port', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--port');
    expect(mcpSection).toContain('Must be an integer from 1 to 65535');
    expect(mcp).toContain('export function parseMcpPort');
  });

  it('documents mcp --agent as a single agent id', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--agent');
    expect(mcpSection).toContain('Must be a single non-empty agent id');
    expect(mcp).toContain('export function parseMcpAgent');
  });

  it('documents mcp --output as a single path', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--output');
    expect(mcpSection).toContain('Must be a single non-empty path');
    expect(mcp).toContain('export function parseMcpOutput');
  });

  it('documents mcp --input as a single path', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--input');
    expect(mcpSection).toContain('Must be a single non-empty path');
    expect(mcp).toContain('export function parseMcpInput');
  });

  it('registers --json on savestate mcp status', () => {
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpBlock).toContain(".option('--json'");
  });

  it('registers --json on savestate mcp import', () => {
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpBlock).toContain(".option('--json'");
  });

  it('registers --json on savestate mcp export', () => {
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpBlock).toContain(".option('--json'");
  });

  it('documents mcp subcommand as a single mcp action', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('&lt;subcommand&gt;');
    expect(mcpSection).toContain('Must be a single non-empty subcommand');
    expect(mcp).toContain('export function parseMcpSubcommand');
    expect(mcp).toContain('single non-empty subcommand: serve, status, export, or import');
  });

  it('documents mcp --json', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('pagination.tools');
    expect(mcpSection).toContain('pagination.resources');
    expect(mcpSection).toContain('nextOffset');
    expect(mcpSection).toContain('savestate mcp status --json');
  });

  it('documents mcp status --json when missing', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('found, initialized, enabled');
    expect(mcpSection).toContain('savestate mcp status --json');
    expect(mcp).toContain('export function formatMcpStatusMissingJson');
  });

  it('documents mcp import --json', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('memory/snapshot counts');
    expect(mcpSection).toContain('savestate mcp import --input passport.json --json');
  });

  it('documents mcp import --json when missing', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('found, input, importedMemories, totalMemories, snapshots');
    expect(mcpSection).toContain('savestate mcp import --input passport.json --json');
    expect(mcp).toContain('export function formatMcpImportMissingJson');
  });

  it('documents mcp export --limit as a bounded positive integer', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--limit');
    expect(mcpSection).toContain('Must be a positive integer up to 1000');
    expect(mcpSection).toContain('savestate mcp export --limit 5');
    expect(mcpBlock).toContain(".option('--limit <n>'");
    expect(mcp).toContain('export function parseMcpExportLimit');
  });

  it('documents mcp import --limit as a bounded positive integer', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--limit');
    expect(mcpSection).toContain('Must be a positive integer up to 1000');
    expect(mcpSection).toContain('savestate mcp import --input passport.json --limit 5');
    expect(mcpBlock).toContain(".option('--limit <n>'");
    expect(mcp).toContain('export function parseMcpImportLimit');
  });

  it('documents mcp export and import --offset as bounded pagination', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('savestate mcp export --offset 10 --limit 5');
    expect(mcpSection).toContain('savestate mcp import --input passport.json --offset 10 --limit 5');
    expect(mcpBlock).toContain('snapshot metadata on export');
    expect(mcp).toContain('export function parseMcpExportOffset');
    expect(mcp).toContain('export function parseMcpImportOffset');
  });

  it('documents mcp status --limit as a bounded positive integer', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--limit');
    expect(mcpSection).toContain('Must be a positive integer up to 1000');
    expect(mcpSection).toContain('savestate mcp status --limit 5');
    expect(mcpBlock).toContain(".option('--limit <n>'");
    expect(mcp).toContain('export function parseMcpStatusLimit');
  });

  it('documents mcp status --offset as a bounded non-negative integer', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--offset');
    expect(mcpSection).toContain('Must be a non-negative integer up to 1000');
    expect(mcpSection).toContain('savestate mcp status --offset 10 --limit 5');
    expect(mcpBlock).toContain(".option('--offset <n>'");
    expect(mcp).toContain('export function parseMcpStatusOffset');
  });

  it('documents mcp serve --limit as a bounded positive integer', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--limit');
    expect(mcpSection).toContain('Must be a positive integer up to 1000');
    expect(mcpSection).toContain('or serve status field rows on');
    expect(mcpSection).toContain('savestate mcp serve --limit 5');
    expect(mcpSection).toContain('savestate mcp serve --page-size 5');
    expect(mcpBlock).toContain(".option('--limit <n>'");
    expect(mcp).toContain('export function parseMcpServeLimit');
  });

  it('documents mcp --page-size as the readable --limit alias', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const mcpBlock = mcp.slice(mcp.indexOf("command('mcp [subcommand]')"));
    expect(mcpSection).toContain('--page-size');
    expect(mcpSection).toContain('savestate mcp status --page-size 5');
    expect(mcpSection).toContain('readable alias for');
    expect(mcpBlock).toContain(".option('--page-size <n>'");
    expect(mcp).toContain('export function resolveMcpLimit');
  });

  it('surfaces the mcp page-size alias in the setup guide', () => {
    expect(mcpGuide).toContain('savestate mcp status --page-size 5');
    expect(mcpGuide).toContain('<code>--page-size</code> is an alias for <code>--limit</code>');
    expect(mcpGuide).toContain('combine it with <code>--offset</code>');
    expect(mcpGuide).toContain('href="/docs/cli.html#mcp"');
  });

  it('documents mcp export --json', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('memory/snapshot counts');
    expect(mcpSection).toContain('savestate mcp export --agent my-agent --json');
  });

  it('documents mcp export --json when missing', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain('found, agent, output, memories, snapshots, written');
    expect(mcpSection).toContain('savestate mcp export --agent my-agent --json');
    expect(mcp).toContain('export function formatMcpExportMissingJson');
  });

  it('documents mcp export --json when SaveState is not initialized', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const exportBlock = mcp.slice(mcp.indexOf('async function mcpExportCommand'), mcp.indexOf('async function mcpImportCommand'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain(
      'When SaveState is not initialized, <code>export</code> emits a missing summary (found, agent, output, memories, snapshots, written',
    );
    expect(mcpSection).toContain('savestate mcp export --agent my-agent --json');
    expect(mcp).toContain('export function formatMcpExportMissingJson');
    expect(exportBlock).toContain('if (!isInitialized())');
    expect(exportBlock).toContain('if (options.json)');
    expect(exportBlock).toContain("formatMcpExportMissingJson(agentId, output ?? '')");
  });

  it('documents mcp import --json when SaveState is not initialized', () => {
    const mcpSection = docs.slice(docs.indexOf('id="mcp"'), docs.indexOf('id="context"'));
    const importBlock = mcp.slice(mcp.indexOf('async function mcpImportCommand'), mcp.indexOf('export function registerMCPCommands'));
    expect(mcpSection).toContain('--json');
    expect(mcpSection).toContain('scripting');
    expect(mcpSection).toContain(
      'When SaveState is not initialized, <code>import</code> emits a missing summary (found, input, importedMemories, totalMemories, snapshots',
    );
    expect(mcpSection).toContain('savestate mcp import --input passport.json --json');
    expect(mcp).toContain('export function formatMcpImportMissingJson');
    expect(importBlock).toContain('if (!isInitialized())');
    expect(importBlock).toContain('if (options.json)');
    expect(importBlock).toContain("formatMcpImportMissingJson(input ?? '')");
  });

  it('lists savestate context in the command overview', () => {
    expect(docs).toContain('id="context"');
    expect(docs).toContain('savestate context');
  });

  it('documents context compile, explain, validate, and config', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('compile');
    expect(contextSection).toContain('explain');
    expect(contextSection).toContain('validate');
    expect(contextSection).toContain('config');
    expect(contextSection).toContain('--agent');
    expect(contextSection).toContain('--task');
    expect(contextSection).toContain('--budget');
    expect(contextSection).toContain('--file');
    expect(contextSection).toContain('--weights');
    expect(contextSection).toContain('--json');
    expect(contextSection).toContain('4000');
    expect(contextSection).toContain('RunBrief');
  });

  it('documents context compile --budget as a bounded positive integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--budget');
    expect(contextSection).toContain('positive integer up to 1000000');
    expect(context).toContain('export function parseContextBudget');
  });

  it('documents context --agent as a single agent id', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--agent');
    expect(contextSection).toContain('Must be a single non-empty agent id');
    expect(context).toContain('export function parseContextAgent');
  });

  it('documents context --task as a non-empty task intent', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--task');
    expect(contextSection).toContain('Must be a non-empty task intent');
    expect(context).toContain('export function parseContextTask');
  });

  it('documents context --file as a single path', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--file');
    expect(contextSection).toContain('Must be a single non-empty path');
    expect(context).toContain('export function parseContextFile');
  });

  it('documents context explain run-id as a single run id', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('&lt;run-id&gt;');
    expect(contextSection).toContain('Must be a single non-empty run id');
    expect(context).toContain('export function parseContextRunId');
    expect(context).toContain('single non-empty run id');
  });

  it('registers --json on savestate context compile', () => {
    const compileBlock = context.slice(context.indexOf("command('compile')"), context.indexOf("command('explain"));
    expect(compileBlock).toContain(".option('--json'");
  });

  it('registers --json on savestate context explain', () => {
    const explainBlock = context.slice(context.indexOf("command('explain"), context.indexOf("command('validate"));
    expect(explainBlock).toContain(".option('--json'");
  });

  it('documents context explain --limit as a bounded positive integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const explainBlock = context.slice(context.indexOf("command('explain"), context.indexOf("command('validate"));
    expect(contextSection).toContain('--limit');
    expect(contextSection).toContain('Must be a positive integer up to 1000');
    expect(contextSection).toContain('savestate context explain run_abc123 --limit 5');
    expect(explainBlock).toContain(".option('--limit <n>'");
    expect(context).toContain('export function parseContextLimit');
  });

  it('documents context explain --offset as a bounded non-negative integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const explainBlock = context.slice(context.indexOf("command('explain"), context.indexOf("command('validate"));
    expect(contextSection).toContain('--offset');
    expect(contextSection).toContain('Must be a non-negative integer up to 1000');
    expect(explainBlock).toContain(".option('--offset <n>'");
    expect(context).toContain('export function parseContextOffset');
  });

  it('documents context explain --page as bounded page navigation', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const explainBlock = context.slice(context.indexOf("command('explain"), context.indexOf("command('validate"));
    expect(contextSection).toContain('savestate context explain run_abc123 --page 2 --page-size 5');
    expect(contextSection).toContain('1-based candidate page');
    expect(contextSection).toContain('page</code> and <code>totalPages</code>');
    expect(readme).toContain('context explain --json` uses a page-size option');
    expect(explainBlock).toContain(".option('--page <n>'");
    expect(context).toContain('export function parseContextPage');
    expect(context).toContain('export function resolveContextExplainOffset');
  });

  it('documents context validate --limit as a bounded positive integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const validateBlock = context.slice(context.indexOf("command('validate')"), context.indexOf("command('config')"));
    expect(contextSection).toContain('--limit');
    expect(contextSection).toContain('Must be a positive integer up to 1000');
    expect(contextSection).toContain('or validation errors and warnings');
    expect(contextSection).toContain('savestate context validate --file brief.json --limit 5');
    expect(contextSection).toContain('savestate context validate --file brief.json --page 2 --page-size 5');
    expect(validateBlock).toContain(".option('--limit <n>'");
    expect(validateBlock).toContain(".option('--page <n>'");
    expect(context).toContain('export function parseContextValidateLimit');
    expect(context).toContain('export function parseContextValidatePage');
  });

  it('documents context validate --offset as a bounded non-negative integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const validateBlock = context.slice(context.indexOf("command('validate')"), context.indexOf("command('config')"));
    expect(contextSection).toContain('validation errors and warnings');
    expect(contextSection).toContain('savestate context validate --file brief.json --offset 5 --limit 5');
    expect(validateBlock).toContain(".option('--offset <n>'");
    expect(context).toContain('export function parseContextValidateOffset');
  });

  it('registers --json on savestate context validate', () => {
    const validateBlock = context.slice(context.indexOf("command('validate')"), context.indexOf("command('config')"));
    expect(validateBlock).toContain(".option('--json'");
  });

  it('documents context config --limit as a bounded positive integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const configBlock = context.slice(context.indexOf("command('config')"));
    expect(contextSection).toContain('--limit');
    expect(contextSection).toContain('Must be a positive integer up to 1000');
    expect(contextSection).toContain('or scoring weight or budget allocation rows on');
    expect(contextSection).toContain('savestate context config --limit 5');
    expect(contextSection).toContain('savestate context config --offset 2 --limit 5');
    expect(contextSection).toContain('--page 2 --page-size 5');
    expect(contextSection).toContain('config</code> shows scoring weights and budget allocation, with <code>--offset</code> skipping rows before <code>--limit</code>');
    expect(contextSection).toContain('or scoring weight and budget allocation rows');
    expect(configBlock).toContain(".option('--limit <n>'");
    expect(configBlock).toContain(".option('--offset <n>'");
    expect(configBlock).toContain(".option('--page <n>'");
    expect(context).toContain('export function parseContextConfigLimit');
    expect(context).toContain('export function parseContextConfigOffset');
  });

  it('documents context compile --limit as a bounded positive integer', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    const compileBlock = context.slice(context.indexOf("command('compile')"), context.indexOf("command('explain"));
    expect(contextSection).toContain('--limit');
    expect(contextSection).toContain('Must be a positive integer up to 1000');
    expect(contextSection).toContain('or RunBrief section rows on');
    expect(contextSection).toContain('savestate context compile --agent my-agent --task "summarize inbox" --limit 5');
    expect(compileBlock).toContain(".option('--limit <n>'");
    expect(context).toContain('export function parseContextCompileLimit');
  });

  it('documents context --json', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--json');
    expect(contextSection).toContain('scripting');
    expect(contextSection).toContain('score breakdowns');
    expect(contextSection).toContain('savestate context compile --agent my-agent --task "summarize inbox" --json');
    expect(contextSection).toContain('savestate context explain run_abc123 --json');
  });

  it('documents context validate --json', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--json');
    expect(contextSection).toContain('scripting');
    expect(contextSection).toContain('valid flag');
    expect(contextSection).toContain('hasMore');
    expect(contextSection).toContain('nextOffset');
    expect(contextSection).toContain('previousOffset');
    expect(contextSection).toContain('suggestedOffset');
    expect(contextSection).toContain('savestate context validate --file brief.json --json');
  });

  it('documents context validate --json when missing', () => {
    const contextSection = docs.slice(docs.indexOf('id="context"'), docs.indexOf('id="memory"'));
    expect(contextSection).toContain('--json');
    expect(contextSection).toContain('scripting');
    expect(contextSection).toContain('found, file, valid, errors, warnings');
    expect(contextSection).toContain('savestate context validate --file brief.json --json');
    expect(context).toContain('export function formatContextValidateMissingJson');
  });

  it('lists savestate memory in the command overview', () => {
    expect(docs).toContain('id="memory"');
    expect(docs).toContain('savestate memory');
  });

  it('documents memory list, promote, expire, and log', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('list');
    expect(memorySection).toContain('promote');
    expect(memorySection).toContain('demote');
    expect(memorySection).toContain('pin');
    expect(memorySection).toContain('explain');
    expect(memorySection).toContain('expire');
    expect(memorySection).toContain('log');
    expect(memorySection).toContain('--tier');
    expect(memorySection).toContain('--snapshot');
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('--dry-run');
    expect(memorySection).toContain('--reason');
    expect(memorySection).toContain('--namespace');
    expect(memorySection).toContain('--freshness');
    expect(memorySection).toContain('needs_confirmation');
    expect(memorySection).toContain('L1/L2/L3');
    expect(memorySection).toContain('savestate init');
    expect(memoryCli).toContain('savestate memory list --limit 20 --offset 20');
  });

  it('documents memory list pin filters, page-size aliases, and promote --to', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--pinned');
    expect(memorySection).toContain('--unpinned');
    expect(memoryCli).toContain(".option('-u, --unpinned'");
    expect(memorySection).toContain('mutually exclusive');
    expect(memorySection).toContain('--limit');
    expect(memoryCli).toContain(".option('--page-size <n>'");
    expect(memorySection).toContain('--page-size');
    expect(memorySection).toContain('--to');
    expect(memorySection).toContain('20');
    expect(memorySection).toContain('pinned memories');
    expect(memorySection).toContain('Target tier');
    expect(memorySection).toContain('savestate memory list --limit 20 --offset 20');
  });

  it('documents the complete memory list JSON summary contract', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const summaryRow = memorySection.slice(memorySection.indexOf('<code>--json-summary</code>'));
    expect(summaryRow).toContain('normalized filters');
    expect(summaryRow).toContain('<code>filterSummary</code>');
    expect(summaryRow).toContain('source/namespace/tag/freshness aggregates');
    expect(summaryRow).toContain('contentIncluded: false');
  });

  it('documents memory list --min-importance', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--min-importance');
    expect(memorySection).toContain('default score of 0.5');
    expect(memorySection).toContain('savestate memory list --min-importance 0.8 --json');
    expect(listBlock).toContain(".option('--min-importance <n>'");
    expect(memoryCli).toContain('export function parseMemoryMinImportance');
  });

  it('documents memory list --max-importance', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--max-importance');
    expect(memorySection).toContain('savestate memory list --max-importance 0.5 --json');
    expect(listBlock).toContain(".option('--max-importance <n>'");
    expect(memoryCli).toContain('export function parseMemoryMaxImportance');
  });

  it('shows the importance range in memory command examples', () => {
    expect(memoryCli).toContain(
      'savestate memory list --min-importance 0.8 --max-importance 1 --json',
    );
    expect(readme).toContain(
      'Memories without a valid score use the default `0.5` value',
    );
  });

  it('documents memory explain criticality bounds', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('--min-criticality');
    expect(memorySection).toContain('--max-criticality');
    expect(memorySection).toContain('task criticality');
    expect(explainBlock).toContain(".option('--min-criticality <n>'");
    expect(explainBlock).toContain(".option('--max-criticality <n>'");
    expect(memoryCli).toContain('export function parseMemoryMinCriticality');
    expect(memoryCli).toContain('export function parseMemoryMaxCriticality');
  });

  it('documents memory list --oldest-first ordering', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--oldest-first');
    expect(memorySection).toContain('--reverse');
    expect(memorySection).toContain('oldest to newest');
    expect(memorySection).toContain('savestate memory list --oldest-first --limit 5');
    expect(memorySection).toContain('savestate memory list --reverse --limit 5');
    expect(memoryCli).toContain(".option('--oldest-first'");
    expect(memoryCli).toContain(".option('--reverse'");
  });

  it('documents memory list --important-first ordering', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--important-first');
    expect(memorySection).toContain('highest-importance memories first');
    expect(memorySection).toContain('savestate memory list --important-first --limit 5');
    expect(listBlock).toContain(".option('--important-first'");
    expect(readme).toContain('savestate memory list --important-first --limit 5');
  });

  it('documents updated memory list ordering and its alias', () => {
    expect(readme).toContain('--sort newest|latest|recent|most recent|most-recent|most_recent|most recent first|most-recent-first|most_recent_first|oldest|earliest|important|importance|priority|important-first|important_first|important first|most important first|updated|modified|edited|changed|last updated|last-updated|last edited|last-edited|last changed|last-changed|last modified|last-modified|recently updated|recently-updated|recently_updated|newly updated|newly-updated|newly_updated|most recently updated|most-recently-updated|most_recently_updated|recently edited|recently-edited|recently_edited|most recently edited|most-recently-edited|most_recently_edited|recently changed|recently-changed|recently_changed|recently changed first|recently-changed-first|recently_changed_first|most recently changed|most-recently-changed|most_recently_changed|most recently changed first|most-recently-changed-first|most_recently_changed_first|recently modified|recently-modified|recently_modified|newly modified|newly-modified|newly_modified|most recently modified|most-recently-modified|most_recently_modified|freshness|attention|needs-confirmation|needs_confirmation|needs-attention|needs_attention|needs attention|needs confirmation|needs attention first|needs confirmation first|needs-confirmation-first|needs_confirmation_first');
    expect(readme).toContain('`latest`, `recent`, `most recent`, `most-recent`, `most_recent`, `most recent first`, `most-recent-first`, and `most_recent_first` are aliases for `newest`');
    expect(readme).toContain('`modified`, `edited`, `changed`, `last updated`, `last-updated`, `last edited`, `last-edited`, `last changed`, `last-changed`, `last modified`, `last-modified`, `recently updated`, `recently-updated`, `recently_updated`, `newly updated`, `newly-updated`, `newly_updated`, `most recently updated`, `most-recently-updated`, `most_recently_updated`, `recently edited`, `recently-edited`, `recently_edited`, `most recently edited`, `most-recently-edited`, `most_recently_edited`, `recently changed`, `recently-changed`, `recently_changed`, `recently changed first`, `recently-changed-first`, `recently_changed_first`, `most recently changed`, `most-recently-changed`, `most_recently_changed`, `most recently changed first`, `most-recently-changed-first`, `most_recently_changed_first`, `recently modified`, `recently-modified`, `recently_modified`, `newly modified`, `newly-modified`, `newly_modified`, `most recently modified`, `most-recently-modified`, and `most_recently_modified` are aliases for `updated`');
    expect(readme).toContain('`importance`, `priority`, `important-first`,\n`important_first`, `important first`, `most important`, `most important first`, `high priority`,\n`highest priority`, `high priority first`, `highest priority first`, `top priority`, `top priority first`, `high_priority`, `high_priority_first`, `highest_priority`, `highest_priority_first`, `high-priority`, `high-priority-first`, `top-priority`, `top-priority-first`, `top_priority`, `top_priority_first`, `highest-priority`, and `highest-priority-first` are aliases for `important`');
    expect(readme).toContain('`attention`, `needs-confirmation`, `needs_confirmation`, `needs-attention`, `needs_attention`, `needs attention`, `needs confirmation`, `needs attention first`, `needs confirmation first`, `needs-confirmation-first`, and `needs_confirmation_first` are aliases for `freshness`');
    expect(readme).toContain('`most recently changed first`, `most-recently-changed-first`, and `most_recently_changed_first` spellings are aliases for `updated` as well');
    expect(readme).toContain('updated ordering surfaces recently edited memories first');
    expect(docs).toContain('<code>oldest</code>/<code>earliest</code>/<code>earliest-first</code>/<code>earliest_first</code>/<code>earliest first</code>');
    expect(docs).toContain('<code>important</code>/<code>importance</code>/<code>priority</code>/<code>most important</code>/<code>most important first</code>');
    expect(docs).toContain('<code>changed</code>');
    expect(docs).toContain('<code>recently-changed-first</code>/<code>recently_changed_first</code>');
    expect(docs).toContain('<code>--sort "most-recently-changed-first"</code>');
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(listBlock).toContain('savestate memory list --sort edited --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "recently changed" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "recently changed first" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "most recently changed first" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "recently modified" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "last edited" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "last changed" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "last modified" --limit 20');
    expect(listBlock).toContain('savestate memory list --sort "most-recently-updated" --limit 20');
    expect(docs).toContain('savestate memory list --sort edited --limit 5');
  });

  it('documents the phrase-style freshness filter alias', () => {
    expect(readme).toContain('`needs-confirmation` and\n`needs confirmation` for the last state');
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(listBlock).toContain('needs_confirmation/needs-confirmation/needs confirmation');
    expect(docs).toContain('phrase-style <code>"needs confirmation"</code> spelling');
  });

  it('documents memory --snapshot as a single snapshot id', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--snapshot');
    expect(memorySection).toContain('Must be a single non-empty snapshot id');
    expect(memoryCli).toContain('export function parseMemorySnapshot');
  });

  it('documents memory memory-id as a single memory id', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('&lt;memory-id&gt;');
    expect(memorySection).toContain('Must be a single non-empty memory id');
    expect(memoryCli).toContain('export function parseMemoryId');
  });

  it('documents memory explain query as non-empty', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('&lt;query&gt;');
    expect(memorySection).toContain('Must be a non-empty query');
    expect(memoryCli).toContain('export function parseMemoryQuery');
  });

  it('documents memory explain historical snapshot selection', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('archive used by <code>explain</code>');
    expect(memorySection).toContain('memory explain "inbox preference" --snapshot ss-2026-10-18 --json');
    expect(explainBlock).toContain(".option('-s, --snapshot <id>'");
    expect(explainBlock).toContain('snapshotId: parseMemorySnapshot(options.snapshot)');
  });

  it('documents the resolved snapshot in memory explain output', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('resolved archive <code>snapshot</code> ID');
  });

  it('documents memory --reason as a non-empty reason', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--reason');
    expect(memorySection).toContain('Must be a non-empty reason');
    expect(memoryCli).toContain('export function parseMemoryReason');
  });

  it('documents memory --content as non-empty memory content', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--content');
    expect(memorySection).toContain('Repeated whitespace and line breaks are normalized');
    expect(memorySection).toContain('Must be non-empty memory content');
    expect(memoryCli).toContain('export function parseMemoryContent');
  });

  it('documents memory promote --to as L1 or L2', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--to');
    expect(memorySection).toContain('Promote must be one of: L1, L2');
    expect(memoryCli).toContain('export function parseMemoryPromoteTo');
  });

  it('documents memory edit --content, --importance, --actor, and rollback --version', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--content');
    expect(memorySection).toContain('--importance');
    expect(memorySection).toContain('--actor');
    expect(memorySection).toContain('--version');
    expect(memorySection).toContain('0-1');
    expect(memorySection).toContain('cli-user');
    expect(memorySection).toContain('rollback');
  });

  it('documents memory rollback --version as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--version');
    expect(memorySection).toContain('positive integer up to 1000');
    expect(memoryCli).toContain('export function parseMemoryVersion');
  });

  it('documents memory edit --importance as a number between 0 and 1', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--importance');
    expect(memorySection).toContain('number between 0 and 1');
    expect(memorySection).toContain('inclusive');
    expect(memoryCli).toContain('export function parseMemoryImportance');
  });

  it('documents memory --tags as one or more non-empty memory tags', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--tags');
    expect(memorySection).toContain('Must be one or more non-empty memory tags (comma-separated)');
    expect(memoryCli).toContain('export function parseMemoryTags');
  });

  it('documents memory list --source as a source id filter', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--source');
    expect(memorySection).toContain('source id');
    expect(memorySection).toContain('matching is case-insensitive');
    expect(memorySection).toContain('savestate memory list --source chatgpt');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --source claude-code --json');
    expect(memoryCli).toContain('export function parseMemorySource');
    expect(memoryCli).toContain('savestate memory list --source chatgpt');
    expect(memoryCli).toContain('savestate memory explain "preferred editor" --source claude-code --json');
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(explainBlock).toContain(".option('--source <id>'");
    expect(memoryCli).toContain('source: parseMemorySource(options.source)');
  });

  it('documents case-insensitive memory namespace matching', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('namespace matches');
    expect(memorySection).toContain('matching is case-insensitive after trimming');
    expect(listBlock).toContain('matching is case-insensitive');
    expect(readme).toContain('savestate memory list --namespace ORG:APP:AGENT --json-summary');
  });

  it('shows source-scoped memory workflows in the README', () => {
    expect(readme).toContain('savestate memory list --source chatgpt --json');
    expect(readme).toContain('savestate memory explain "inbox preference" --source claude-code --json');
    expect(readme).toContain('case-insensitive');
    expect(readme).toContain('filter applies before pagination');
    expect(readme).toContain('source-scoped page');
  });

  it('documents memory explain --content as a content filter', () => {
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(explainBlock).toContain(".option('--content <text>'");
    expect(memoryCli).toContain('content: parseMemoryContentFilter(options.content)');
  });

  it('documents memory list --tags as an all-tags filter', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--tags');
    expect(memorySection).toContain('every requested metadata tag');
    expect(memorySection).toContain('normalized tags');
    expect(memorySection).toContain('filters.tags');
    expect(memorySection).toContain('savestate memory list --tags work,urgent');
    expect(listBlock).toContain(".option('--tags <tags>'");
    expect(memoryCli).toContain('parseMemoryTags(options.tags)');
  });

  it('documents memory list --until as an ISO-8601 creation cutoff', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--until');
    expect(memorySection).toContain('full UTC day');
    expect(memorySection).toContain('savestate memory list --until 2026-10-01');
    expect(memoryCli).toContain(".option('--until <date>'");
    expect(memoryCli).toContain('ISO-8601 date or timestamp');
    expect(memoryCli).toContain('export function parseMemoryListUntil');
  });

  it('documents memory --actor as a single actor id', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--actor');
    expect(memorySection).toContain('Must be a single non-empty actor id');
    expect(memoryCli).toContain('export function parseMemoryActor');
  });

  it('documents memory --namespace as a single namespace', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--namespace');
    expect(memorySection).toContain('Must be a single non-empty namespace');
    expect(memoryCli).toContain('export function parseMemoryNamespace');
  });

  it('documents memory log --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('Omits previous content');
    expect(memorySection).toContain('savestate memory log mem-123 --json');
    expect(memorySection).toContain('emptyReason');
    expect(memorySection).toContain('suggestedOffset');
  });

  it('documents memory log --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, events');
    expect(memorySection).toContain('savestate memory log mem-123 --json');
    expect(memoryLifecycle).toContain('export function formatMemoryLogMissingJson');
  });

  it('documents memory list missing snapshots as page-compatible JSON', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('page-compatible missing summary');
    expect(memorySection).toContain('requested <code>offset</code>/<code>limit</code>');
    expect(memorySection).toContain('empty <code>entries</code> array');
    expect(memorySection).toContain('<code>nextPage: null</code>');
    expect(memorySection).toContain('<code>contentIncluded</code>');
  });

  it('documents memory log --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const logBlock = memoryCli.slice(memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory log mem-123 --limit 5');
    expect(logBlock).toContain(".option('--limit <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryLogLimit');
  });

  it('documents memory log --page-size as a limit alias', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const logBlock = memoryCli.slice(memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('savestate memory log mem-123 --page-size 5');
    expect(memorySection).toContain('savestate memory log mem-123 --page 2 --json');
    expect(memoryCli).toContain('savestate memory log <memory-id> --page 2');
    expect(logBlock).toContain(".option('--page-size <n>'");
  });

  it('documents memory log --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const logBlock = memoryCli.slice(memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory log mem-123 --offset 10 --limit 5');
    expect(logBlock).toContain(".option('--offset <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryLogOffset');
  });

  it('documents memory log --action filters', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const logBlock = memoryCli.slice(memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('--action');
    expect(memorySection).toContain('edited,rollback');
    expect(logBlock).toContain(".option('--action <names>'");
    expect(memoryLifecycle).toContain('export function parseMemoryLogActions');
  });

  it('documents memory log actor and inclusive date filters', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const logBlock = memoryCli.slice(memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('savestate memory log mem-123 --actor editor-1 --since 2026-10-01 --until 2026-10-31 --json');
    expect(memorySection).toContain('inclusive ISO-8601 audit timestamps');
    expect(logBlock).toContain(".option('--actor <id>'");
    expect(logBlock).toContain(".option('--since <date>'");
    expect(logBlock).toContain(".option('--until <date>'");
    expect(memoryLifecycle).toContain('export function parseMemoryLogActor');
    expect(memoryLifecycle).toContain('export function parseMemoryLogSince');
    expect(memoryLifecycle).toContain('export function parseMemoryLogUntil');
  });

  it('documents memory expire --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const expireBlock = memoryCli.slice(memoryCli.indexOf("command('expire')"), memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory expire --namespace org:app:agent --limit 5');
    expect(expireBlock).toContain(".option('--limit <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryExpireLimit');
  });

  it('documents memory expire --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const expireBlock = memoryCli.slice(memoryCli.indexOf("command('expire')"), memoryCli.indexOf("command('log"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory expire --namespace org:app:agent --offset 10 --limit 5');
    expect(expireBlock).toContain(".option('--offset <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryExpireOffset');
  });

  it('registers --json on savestate memory list', () => {
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(listBlock).toContain(".option('--json'");
    expect(listBlock).toContain(".option('--json-summary, --summary'");
  });

  it('documents memory --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('savestate memory list --json');
    expect(memorySection).toContain('savestate memory list --json-summary');
    expect(memorySection).toContain('--json-summary');
    expect(memorySection).toContain("omitting each entry's");
    expect(memorySection).toContain('contentIncluded');
    expect(memorySection).toContain('guidance');
    expect(memorySection).toContain('recommended <code>offset</code>');
    expect(memoryCli).toContain('savestate memory list --summary');
  });

  it('documents pinned percentages in memory list JSON summaries', () => {
    const memorySection = docs.slice(docs.indexOf('<h2 id="memory">'));

    expect(memorySection).toContain('pinnedPercentage');
    expect(memorySection).toContain('shownPinnedPercentage');
    expect(memorySection).toContain('Percentage fields are numeric');
  });

  it('documents memory list --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('page-compatible missing summary');
    expect(memorySection).toContain('requested <code>offset</code>/<code>limit</code>');
    expect(memorySection).toContain('savestate memory list --snapshot ss-missing --json');
    expect(memory).toContain('export function formatMemoryListMissingJson');
  });

  it('registers --json on savestate memory config', () => {
    const configBlock = memoryCli.slice(memoryCli.indexOf("command('config')"), memoryCli.indexOf("command('explain"));
    expect(configBlock).toContain(".option('--json'");
  });

  it('documents memory config --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('tier limits and policy names');
    expect(memorySection).toContain('savestate memory config --json');
  });

  it('documents memory config --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, snapshot, version, defaultTier');
    expect(memorySection).toContain('savestate memory config --snapshot ss-missing --json');
    expect(memory).toContain('export function formatMemoryConfigMissingJson');
  });

  it('documents memory config --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const configBlock = memoryCli.slice(memoryCli.indexOf("command('config')"), memoryCli.indexOf("command('explain"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('or maximum configuration setting rows to show on');
    expect(memorySection).toContain('savestate memory config --limit 5');
    expect(configBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryConfigLimit');
  });

  it('documents memory list --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory list --offset 10 --limit 5');
    expect(listBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryListOffset');
  });

  it('documents memory list --since as a creation cutoff', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const listBlock = memoryCli.slice(memoryCli.indexOf("command('list')"), memoryCli.indexOf("command('promote"));
    expect(memorySection).toContain('--since');
    expect(memorySection).toContain('on or after');
    expect(memorySection).toContain('savestate memory list --since 2026-10-01');
    expect(listBlock).toContain(".option('--since <date>'");
    expect(memoryCli).toContain('ISO-8601 date or timestamp');
    expect(memoryCli).toContain('date-only values start at 00:00 UTC');
    expect(memoryCli).toContain('export function parseMemoryListSince');
  });

  it('documents memory config --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const configBlock = memoryCli.slice(memoryCli.indexOf("command('config')"), memoryCli.indexOf("command('explain"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory config --offset 10 --limit 5');
    expect(configBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryConfigOffset');
  });

  it('registers --json on savestate memory promote', () => {
    const promoteBlock = memoryCli.slice(memoryCli.indexOf("command('promote"), memoryCli.indexOf("command('demote"));
    expect(promoteBlock).toContain(".option('--json'");
  });

  it('documents memory promote --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const promoteBlock = memoryCli.slice(memoryCli.indexOf("command('promote"), memoryCli.indexOf("command('demote"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory promote mem-123 --limit 5');
    expect(promoteBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryPromoteLimit');
  });

  it('documents memory promote --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const promoteBlock = memoryCli.slice(memoryCli.indexOf("command('promote"), memoryCli.indexOf("command('demote"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory promote mem-123 --offset 10 --limit 5');
    expect(promoteBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryPromoteOffset');
  });

  it('documents memory promote --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('from/to tiers');
    expect(memorySection).toContain('savestate memory promote mem-123 --to L1 --json');
  });

  it('documents memory promote --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, from, to');
    expect(memorySection).toContain('savestate memory promote mem-123 --to L1 --json');
    expect(memory).toContain('export function formatMemoryPromoteMissingJson');
  });

  it('documents memory demote --to as L2 or L3', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--to');
    expect(memorySection).toContain('Must be one of: L2, L3');
    expect(memoryCli).toContain('export function parseMemoryDemoteTo');
  });

  it('documents memory demote --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const demoteBlock = memoryCli.slice(memoryCli.indexOf("command('demote"), memoryCli.indexOf("command('pin"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory demote mem-123 --limit 5');
    expect(demoteBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryDemoteLimit');
  });

  it('documents memory demote --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const demoteBlock = memoryCli.slice(memoryCli.indexOf("command('demote"), memoryCli.indexOf("command('pin"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory demote mem-123 --offset 10 --limit 5');
    expect(demoteBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryDemoteOffset');
  });

  it('registers --json on savestate memory demote', () => {
    const demoteBlock = memoryCli.slice(memoryCli.indexOf("command('demote"), memoryCli.indexOf("command('pin"));
    expect(demoteBlock).toContain(".option('--json'");
  });

  it('documents memory demote --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('from/to tiers');
    expect(memorySection).toContain('savestate memory demote mem-123 --to L3 --json');
  });

  it('documents memory demote --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, from, to');
    expect(memorySection).toContain('savestate memory demote mem-123 --to L3 --json');
    expect(memory).toContain('export function formatMemoryDemoteMissingJson');
  });

  it('registers --json on savestate memory pin', () => {
    const pinBlock = memoryCli.slice(memoryCli.indexOf("command('pin"), memoryCli.indexOf("command('unpin"));
    expect(pinBlock).toContain(".option('--json'");
  });

  it('documents memory pin --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const pinBlock = memoryCli.slice(memoryCli.indexOf("command('pin"), memoryCli.indexOf("command('unpin"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory pin mem-123 --limit 5');
    expect(pinBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryPinLimit');
  });

  it('documents memory pin --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const pinBlock = memoryCli.slice(memoryCli.indexOf("command('pin"), memoryCli.indexOf("command('unpin"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory pin mem-123 --offset 10 --limit 5');
    expect(pinBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryPinOffset');
  });

  it('documents memory pin --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('pinned status');
    expect(memorySection).toContain('savestate memory pin mem-123 --json');
  });

  it('documents memory pin --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, pinned');
    expect(memorySection).toContain('savestate memory pin mem-123 --json');
    expect(memory).toContain('export function formatMemoryPinMissingJson');
  });

  it('registers --json on savestate memory unpin', () => {
    const unpinBlock = memoryCli.slice(memoryCli.indexOf("command('unpin"), memoryCli.indexOf("command('apply-policies"));
    expect(unpinBlock).toContain(".option('--json'");
  });

  it('documents memory unpin --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('pinned status');
    expect(memorySection).toContain('savestate memory unpin mem-123 --json');
  });

  it('documents memory unpin --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, pinned');
    expect(memorySection).toContain('savestate memory unpin mem-123 --json');
    expect(memory).toContain('export function formatMemoryUnpinMissingJson');
  });

  it('documents memory unpin --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const unpinBlock = memoryCli.slice(memoryCli.indexOf("command('unpin"), memoryCli.indexOf("command('apply-policies"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory unpin mem-123 --limit 5');
    expect(unpinBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryUnpinLimit');
  });

  it('documents memory unpin --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const unpinBlock = memoryCli.slice(memoryCli.indexOf("command('unpin"), memoryCli.indexOf("command('apply-policies"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory unpin mem-123 --offset 10 --limit 5');
    expect(unpinBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryUnpinOffset');
  });

  it('registers --json on savestate memory apply-policies', () => {
    const applyBlock = memoryCli.slice(memoryCli.indexOf("command('apply-policies')"), memoryCli.indexOf("command('config')"));
    expect(applyBlock).toContain(".option('--json'");
  });

  it('documents memory apply-policies --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const applyBlock = memoryCli.slice(memoryCli.indexOf("command('apply-policies')"), memoryCli.indexOf("command('config')"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory apply-policies --limit 5');
    expect(applyBlock).toContain(".option('--limit <n>'");
    expect(memory).toContain('export function parseMemoryApplyPoliciesLimit');
  });

  it('documents memory apply-policies --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const applyBlock = memoryCli.slice(memoryCli.indexOf("command('apply-policies')"), memoryCli.indexOf("command('config')"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory apply-policies --offset 10 --limit 5');
    expect(applyBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryApplyPoliciesOffset');
  });

  it('documents memory apply-policies --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('from/to tiers');
    expect(memorySection).toContain('savestate memory apply-policies --json');
  });

  it('documents memory apply-policies --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, snapshot, applied, changeCount');
    expect(memorySection).toContain('savestate memory apply-policies --snapshot ss-missing --json');
    expect(memory).toContain('export function formatMemoryApplyPoliciesMissingJson');
  });

  it('registers --json on savestate memory edit', () => {
    const editBlock = memoryCli.slice(memoryCli.indexOf("command('edit"), memoryCli.indexOf("command('delete"));
    expect(editBlock).toContain(".option('--json'");
  });

  it('documents memory edit --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('edited version');
    expect(memorySection).toContain('savestate memory edit mem-123 --content "Updated preference" --importance 0.9 --reason "correction" --json');
  });

  it('documents memory edit --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const editBlock = memoryCli.slice(memoryCli.indexOf("command('edit"), memoryCli.indexOf("command('delete"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory edit mem-123 --content "Updated preference" --limit 5');
    expect(memorySection).toContain('savestate memory edit mem-123 --content "Updated preference" --page-size 5');
    expect(editBlock).toContain(".option('--limit <n>'");
    expect(editBlock).toContain(".option('--page-size <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryEditLimit');
  });

  it('documents memory edit --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const editBlock = memoryCli.slice(memoryCli.indexOf("command('edit"), memoryCli.indexOf("command('delete"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory edit mem-123 --content "Updated preference" --offset 10 --limit 5');
    expect(editBlock).toContain(".option('--offset <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryEditOffset');
  });

  it('documents memory edit --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, version');
    expect(memorySection).toContain('savestate memory edit mem-123 --content "Updated preference" --importance 0.9 --reason "correction" --json');
    expect(memoryLifecycle).toContain('export function formatMemoryEditMissingJson');
  });

  it('registers --json on savestate memory delete', () => {
    const deleteBlock = memoryCli.slice(memoryCli.indexOf("command('delete"), memoryCli.indexOf("command('rollback"));
    expect(deleteBlock).toContain(".option('--json'");
  });

  it('documents memory delete --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('deleted status');
    expect(memorySection).toContain('savestate memory delete mem-123 --reason "stale" --json');
  });

  it('documents memory delete --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, deleted');
    expect(memorySection).toContain('savestate memory delete mem-123 --reason "stale" --json');
    expect(memoryLifecycle).toContain('export function formatMemoryDeleteMissingJson');
  });

  it('documents memory delete --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const deleteBlock = memoryCli.slice(memoryCli.indexOf("command('delete"), memoryCli.indexOf("command('rollback"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory delete mem-123 --reason "stale" --limit 5');
    expect(deleteBlock).toContain(".option('--limit <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryDeleteLimit');
  });

  it('documents memory delete --page-size as a limit alias', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const deleteBlock = memoryCli.slice(memoryCli.indexOf("command('delete"), memoryCli.indexOf("command('rollback"));
    expect(memorySection).toContain('savestate memory delete mem-123 --reason "stale" --page-size 5');
    expect(deleteBlock).toContain(".option('--page-size <n>'");
    expect(memoryLifecycle).toContain('export function resolveMemoryDeleteLimit');
  });

  it('documents memory delete --offset as a bounded skip count', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const deleteBlock = memoryCli.slice(memoryCli.indexOf("command('delete"), memoryCli.indexOf("command('rollback"));
    expect(memorySection).toContain('Skip the first N');
    expect(memorySection).toContain('savestate memory delete mem-123 --reason "stale" --offset 1 --limit 5');
    expect(deleteBlock).toContain(".option('--offset <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryDeleteOffset');
  });

  it('documents memory rollback --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const rollbackBlock = memoryCli.slice(memoryCli.indexOf("command('rollback"), memoryCli.indexOf("command('expire"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('savestate memory rollback mem-123 --version 2 --limit 5');
    expect(rollbackBlock).toContain(".option('--limit <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryRollbackLimit');
  });

  it('documents memory rollback --page-size as the limit alias', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const rollbackBlock = memoryCli.slice(memoryCli.indexOf("command('rollback"), memoryCli.indexOf("command('expire"));
    expect(memorySection).toContain('savestate memory rollback mem-123 --version 2 --page-size 5');
    expect(rollbackBlock).toContain(".option('--page-size <n>'");
  });

  it('registers --json on savestate memory rollback', () => {
    const rollbackBlock = memoryCli.slice(memoryCli.indexOf("command('rollback"), memoryCli.indexOf("command('expire"));
    expect(rollbackBlock).toContain(".option('--json'");
  });

  it('documents memory rollback --offset as a bounded skip count', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const rollbackBlock = memoryCli.slice(memoryCli.indexOf("command('rollback"), memoryCli.indexOf("command('expire"));
    expect(memorySection).toContain('Skip the first N');
    expect(memorySection).toContain('savestate memory rollback mem-123 --version 2 --offset 1 --limit 5');
    expect(rollbackBlock).toContain(".option('--offset <n>'");
    expect(memoryLifecycle).toContain('export function parseMemoryRollbackOffset');
  });

  it('documents memory rollback --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('rolled-back status');
    expect(memorySection).toContain('savestate memory rollback mem-123 --version 2 --json');
  });

  it('documents memory rollback --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, id, rolledBack');
    expect(memorySection).toContain('savestate memory rollback mem-123 --version 2 --json');
    expect(memoryLifecycle).toContain('export function formatMemoryRollbackMissingJson');
  });

  it('registers --json on savestate memory expire', () => {
    const expireBlock = memoryCli.slice(memoryCli.indexOf("command('expire')"), memoryCli.indexOf("command('log"));
    expect(expireBlock).toContain(".option('--json'");
  });

  it('documents memory expire --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('expired count');
    expect(memorySection).toContain('savestate memory expire --namespace org:app:agent --json');
  });

  it('documents memory expire --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('found, namespace, applied, expiredCount');
    expect(memorySection).toContain('savestate memory expire --namespace org:missing --json');
    expect(memoryLifecycle).toContain('export function formatMemoryExpireMissingJson');
  });

  it('registers --json on savestate memory explain', () => {
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(explainBlock).toContain(".option('--json'");
  });

  it('keeps memory explain short flags unambiguous', () => {
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(explainBlock).toContain(".option('-t, --tier <tier>'");
    expect(explainBlock).toContain(".option('--tags <tags>'");
    expect(explainBlock).not.toContain(".option('-t, --tags <tags>'");
  });

  it('documents memory explain --json', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scope retrievals by tier with <code>--tier</code>');
    expect(memorySection).toContain('source with <code>--source</code>, content with <code>--content</code>, tags with <code>--tags</code>');
    expect(memorySection).toContain('pin state with <code>--pinned</code> or <code>--unpinned</code>, freshness with <code>--freshness</code>');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('retrieval scores');
    expect(memorySection).toContain('Explain success envelopes include <code>found: true</code>');
    expect(memorySection).toContain('an <code>empty</code> boolean');
    expect(memorySection).toContain('<code>emptyReason</code>');
    expect(memorySection).toContain('<code>emptyReason: page</code>');
    expect(memorySection).toContain('<code>suggestedOffset</code>');
    expect(memorySection).toContain('<code>createdAt</code>');
    expect(memorySection).toContain("each result's <code>pinned</code> state");
    expect(memorySection).toContain("each result's current <code>freshness</code> state");
    expect(memorySection).toContain("With <code>--json</code>, results also include effective <code>importance</code> and <code>criticality</code> scores, normalized <code>source</code>, non-empty normalized <code>tags</code>, <code>pinned</code> state, and <code>tier</code>");
    expect(memorySection).toContain("active filters (including tier, pinned/unpinned, importance, criticality, and creation-date scope)");
    expect(memorySection).toContain('<code>freshnessClass</code>');
    expect(memorySection).toContain('<code>lastVerifiedAt</code>');
    expect(memorySection).toContain('normalized <code>source</code>');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --json');
  });

  it('documents memory explain pin filters', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('scope retrieval explanations to pinned memories');
    expect(memorySection).toContain('scope retrieval explanations to unpinned memories');
    expect(explainBlock).toContain(".option('-p, --pinned'");
    expect(explainBlock).toContain(".option('-u, --unpinned'");
    expect(memoryCli).toContain('parseMemoryPinnedFilter(options.pinned, options.unpinned)');
  });

  it('documents memory explain --json when missing', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('--json');
    expect(memorySection).toContain('scripting');
    expect(memorySection).toContain('<code>found: false</code>');
    expect(memorySection).toContain('<code>emptyReason: collection</code>');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --json');
    expect(memory).toContain('export function formatMemoryExplainMissingJson');
  });

  it('documents memory explain --limit as a bounded positive integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('--limit');
    expect(memorySection).toContain('Must be a positive integer up to 1000');
    expect(memorySection).toContain('or maximum retrieval results to show on');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --limit 5');
    expect(explainBlock).toContain(".option('-l, --limit <n>'");
    expect(memory).toContain('export function parseMemoryExplainLimit');
  });

  it('documents memory explain importance filters', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('--min-importance');
    expect(memorySection).toContain('--max-importance');
    expect(memorySection).toContain('importance');
    expect(memorySection).toContain('list</code> or <code>explain</code> memories');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --min-importance 0.8');
    expect(explainBlock).toContain(".option('--min-importance <n>'");
    expect(explainBlock).toContain(".option('--max-importance <n>'");
    expect(memoryCli).toContain('const minImportance = parseMemoryMinImportance(options.minImportance)');
    expect(memoryCli).toContain('const maxImportance = parseMemoryMaxImportance(options.maxImportance)');
    expect(memoryCli).toContain('validateMemoryImportanceRange(minImportance, maxImportance)');
  });

  it('documents the effective importance in memory explain JSON results', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('effective <code>importance</code>');
    expect(memory).toContain('importance: getMemoryListImportance(entry)');
  });

  it('documents the effective criticality in memory explain JSON results', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('importance</code> and <code>criticality</code> scores');
    expect(memory).toContain('criticality: getMemoryExplainCriticality(r.entry)');
  });

  it('documents memory explain namespace aggregates', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('byNamespace</code>/<code>shownByNamespace');
    expect(memorySection).toContain('unassignedNamespaceCount');
    expect(memory).toContain('byNamespace: countByNamespace(sorted.map((r) => r.entry))');
    expect(memory).toContain('formatMemoryExplainPrettyNamespaceSummary');
  });

  it('documents memory explain --offset as a bounded non-negative integer', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('--offset');
    expect(memorySection).toContain('Must be a non-negative integer up to 1000');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --offset 10 --limit 5');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --page-size 10');
    expect(memorySection).toContain('stable 1-based <code>rank</code>');
    expect(memorySection).toContain('<code>pagination.remaining</code>');
    expect(memorySection).toContain('explain <code>pagination</code> object also includes <code>suggestedOffset</code>');
    expect(memorySection).toContain('Filters are applied before pagination');
    expect(memorySection).toContain('pass <code>--snapshot</code> to inspect a historical archive');
    expect(explainBlock).toContain(".option('--offset <n>'");
    expect(memory).toContain('export function parseMemoryExplainOffset');
  });

  it('documents strict decimal pagination for memory config', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    expect(memorySection).toContain('config --limit');
    expect(memorySection).toContain('decimal integers only');
    expect(memorySection).toContain('surrounding whitespace is allowed');
  });

  it('documents memory explain creation-date filters', () => {
    const memorySection = docs.slice(docs.indexOf('id="memory"'), docs.indexOf('id="slo"'));
    const explainBlock = memoryCli.slice(memoryCli.indexOf("command('explain"), memoryCli.indexOf("command('edit"));
    expect(memorySection).toContain('on <code>list</code> or <code>explain</code>');
    expect(memorySection).toContain('savestate memory explain "inbox preference" --since 2026-10-01 --until 2026-10-18');
    expect(explainBlock).toContain(".option('--since <date>'");
    expect(explainBlock).toContain(".option('--until <date>'");
    expect(memoryCli).toContain('validateMemoryListDateRange(since, until)');
  });

  it('lists savestate slo in the command overview', () => {
    expect(docs).toContain('id="slo"');
    expect(docs).toContain('savestate slo');
  });

  it('documents slo status, report, and config', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('status');
    expect(sloSection).toContain('report');
    expect(sloSection).toContain('config');
    expect(sloSection).toContain('--namespace');
    expect(sloSection).toContain('--period');
    expect(sloSection).toContain('--set');
    expect(sloSection).toContain('--json');
    expect(sloSection).toContain('enabled=true');
    expect(sloSection).toContain('freshness.max_age_hours');
  });

  it('documents slo subcommand as a single slo action', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('&lt;subcommand&gt;');
    expect(sloSection).toContain('Must be a single non-empty subcommand');
    expect(slo).toContain('export function parseSloSubcommand');
    expect(slo).toContain('single non-empty subcommand: status, report, or config');
  });

  it('documents slo report --period as a bounded duration', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--period');
    expect(sloSection).toContain('duration like 24h, 7d, or 1w up to 365 days');
    expect(slo).toContain('export function parseSloPeriod');
  });

  it('documents slo report --limit as a bounded positive integer', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    const sloBlock = slo.slice(slo.indexOf("command('slo"));
    expect(sloSection).toContain('--limit');
    expect(sloSection).toContain('Must be a positive integer up to 1000');
    expect(sloSection).toContain('savestate slo report --limit 5');
    expect(sloBlock).toContain(".option('--limit <n>'");
    expect(slo).toContain('export function parseSloReportLimit');
  });

  it('documents slo status --limit as a bounded positive integer', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    const sloBlock = slo.slice(slo.indexOf("command('slo"));
    expect(sloSection).toContain('--limit');
    expect(sloSection).toContain('Must be a positive integer up to 1000');
    expect(sloSection).toContain('or status violations');
    expect(sloSection).toContain('savestate slo status --limit 5');
    expect(sloBlock).toContain(".option('--limit <n>'");
    expect(slo).toContain('export function parseSloStatusLimit');
  });

  it('documents slo config --limit as a bounded positive integer', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    const sloBlock = slo.slice(slo.indexOf("command('slo"));
    expect(sloSection).toContain('--limit');
    expect(sloSection).toContain('Must be a positive integer up to 1000');
    expect(sloSection).toContain('or configuration setting rows on');
    expect(sloSection).toContain('savestate slo config --limit 5');
    expect(sloBlock).toContain(".option('--limit <n>'");
    expect(slo).toContain('export function parseSloConfigLimit');
  });

  it('documents slo --offset as a bounded non-negative integer', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    const sloBlock = slo.slice(slo.indexOf("command('slo"));
    expect(sloSection).toContain('--offset');
    expect(sloSection).toContain('Must be a non-negative integer up to 1000');
    expect(sloSection).toContain('savestate slo report --offset 10 --limit 5');
    expect(sloBlock).toContain(".option('--offset <n>', 'Skip namespace rows, status violations, or configuration setting rows before applying --limit or --page-size')");
    expect(slo).toContain('export function parseSloOffset');
  });

  it('documents slo --namespace as a single namespace', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--namespace');
    expect(sloSection).toContain('Must be a single non-empty namespace');
    expect(slo).toContain('export function parseSloNamespace');
  });

  it('documents slo --set as a non-empty key=value pair', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--set');
    expect(sloSection).toContain('Must be a non-empty key=value pair');
    expect(slo).toContain('export function parseSloSet');
  });

  it('registers --json on savestate slo', () => {
    const sloBlock = slo.slice(slo.indexOf("command('slo"));
    expect(sloBlock).toContain(".option('--json'");
  });

  it('documents slo --json', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--json');
    expect(sloSection).toContain('scripting');
    expect(sloSection).toContain('savestate slo status --json');
  });

  it('documents slo report --json when missing', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--json');
    expect(sloSection).toContain('scripting');
    expect(sloSection).toContain('found, enabled, reportId, totalQueries, namespaces');
    expect(sloSection).toContain('savestate slo report --json');
    expect(slo).toContain('export function formatSloReportMissingJson');
  });

  it('documents slo status --json when missing', () => {
    const sloSection = docs.slice(docs.indexOf('id="slo"'), docs.indexOf('id="acl"'));
    expect(sloSection).toContain('--json');
    expect(sloSection).toContain('scripting');
    expect(sloSection).toContain('found, enabled, namespace, compliant, violations');
    expect(sloSection).toContain('savestate slo status --namespace org:missing --json');
    expect(slo).toContain('export function formatSloStatusMissingJson');
  });

  it('lists savestate acl in the command overview', () => {
    expect(docs).toContain('id="acl"');
    expect(docs).toContain('savestate acl');
  });

  it('documents acl propose, verify, gate, and list', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('propose');
    expect(aclSection).toContain('verify');
    expect(aclSection).toContain('gate');
    expect(aclSection).toContain('list');
    expect(aclSection).toContain('--type');
    expect(aclSection).toContain('--criticality');
    expect(aclSection).toContain('--description');
    expect(aclSection).toContain('--proposer');
    expect(aclSection).toContain('--expires-in');
    expect(aclSection).toContain('--id');
    expect(aclSection).toContain('--verifier');
    expect(aclSection).toContain('--approve');
    expect(aclSection).toContain('--action');
    expect(aclSection).toContain('--offset');
    expect(aclSection).toContain('--state');
    expect(aclSection).toContain('type filter for <code>list</code>');
    expect(aclSection).toContain('criticality filter for <code>list</code>');
    expect(aclSection).toContain('proposer filter for <code>list</code>');
    expect(aclSection).toContain('verifier filter for <code>list</code>');
    expect(aclSection).toContain('customer_promise');
    expect(aclSection).toContain('Active Commitment Layer');
  });

  it('registers --json on savestate acl list', () => {
    const listBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(listBlock).toContain(".option('--json'");
    expect(listBlock).toContain(".option('--offset <n>'");
    expect(listBlock).toContain(".option('--state <state>'");
    expect(listBlock).toContain(".option('-t, --type <type>'");
  });

  it('documents acl subcommand as a single acl action', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('&lt;subcommand&gt;');
    expect(aclSection).toContain('Must be a single non-empty subcommand');
    expect(acl).toContain('export function parseAclSubcommand');
    expect(acl).toContain('single non-empty subcommand: propose, verify, gate, or list');
  });

  it('documents acl --json', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--json');
    expect(aclSection).toContain('scripting');
    expect(aclSection).toContain('savestate acl list --json');
  });

  it('documents acl list --json-summary pagination metadata', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    const aclBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(aclSection).toContain('--json-summary');
    expect(aclSection).toContain('remaining');
    expect(aclSection).toContain('maxOffset');
    expect(aclSection).toContain('suggestedOffset');
    expect(aclSection).toContain('nearest available offset');
    expect(aclSection).toContain('savestate acl list --offset 10 --limit 5 --json-summary');
    expect(aclSection).toContain('savestate acl list --proposer agent-1 --json-summary');
    expect(aclSection).toContain('savestate acl list --verifier reviewer-1 --json-summary');
    expect(aclSection).toContain('savestate acl list --state active --summary');
    expect(aclBlock).toContain(".option('--json-summary, --summary'");
    expect(aclSection).toContain('short <code>--summary</code> alias');
    expect(acl).toContain('export function formatAclListJsonSummary');
  });

  it('documents acl verify --json when missing', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--json');
    expect(aclSection).toContain('scripting');
    expect(aclSection).toContain('found, id, state, verifier');
    expect(aclSection).toContain('savestate acl verify --id cmt-missing --verifier reviewer-1 --json');
    expect(acl).toContain('export function formatAclVerifyMissingJson');
  });

  it('documents acl --id as a single commitment id', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--id');
    expect(aclSection).toContain('Must be a single non-empty commitment id');
    expect(acl).toContain('export function parseAclId');
  });

  it('documents acl --verifier as a single verifier id', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--verifier');
    expect(aclSection).toContain('Must be a single non-empty verifier id');
    expect(acl).toContain('export function parseAclVerifier');
  });

  it('documents acl --proposer as a single proposer id', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--proposer');
    expect(aclSection).toContain('Must be a single non-empty proposer id');
    expect(acl).toContain('export function parseAclProposer');
  });

  it('documents acl --description as a non-empty commitment description', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--description');
    expect(aclSection).toContain('Must be a non-empty, single-line commitment description');
    expect(acl).toContain('export function parseAclDescription');
  });

  it('documents acl propose --expires-in as a bounded positive integer', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--expires-in');
    expect(aclSection).toContain('positive integer up to 10080');
    expect(acl).toContain('export function parseAclExpiresIn');
  });

  it('documents acl propose --criticality as known criticality levels', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--criticality');
    expect(aclSection).toContain('Must be one of: c1, c2, c3');
    expect(acl).toContain('export function parseAclCriticality');
  });

  it('documents acl propose --type as known commitment types', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--type');
    expect(aclSection).toContain('Must be one of: customer_promise, ticket_status_change, escalation_closure, account_tool_write');
    expect(acl).toContain('export function parseAclType');
  });

  it('documents acl gate --action as known commitment types', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    expect(aclSection).toContain('--action');
    expect(aclSection).toContain('Must be one of: customer_promise, ticket_status_change, escalation_closure, account_tool_write');
    expect(acl).toContain('export function parseAclAction');
  });

  it('documents acl --limit as a bounded positive integer', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    const listBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(aclSection).toContain('--limit');
    expect(aclSection).toContain('Must be a positive integer up to 1000');
    expect(aclSection).toContain('savestate acl list --limit 5');
    expect(listBlock).toContain(".option('--limit <n>'");
    expect(acl).toContain('export function parseAclLimit');
  });

  it('documents acl verify --limit as a bounded positive integer', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    const listBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(aclSection).toContain('--limit');
    expect(aclSection).toContain('Must be a positive integer up to 1000');
    expect(aclSection).toContain('or status field rows on');
    expect(aclSection).toContain('savestate acl verify --id &lt;commitment-id&gt; --verifier reviewer-1 --approve --limit 5');
    expect(listBlock).toContain(".option('--limit <n>'");
    expect(acl).toContain('export function parseAclVerifyLimit');
  });

  it('documents acl gate --limit as a bounded positive integer', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    const listBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(aclSection).toContain('--limit');
    expect(aclSection).toContain('Must be a positive integer up to 1000');
    expect(aclSection).toContain('or status field rows on');
    expect(aclSection).toContain('savestate acl gate --action customer_promise --limit 5');
    expect(listBlock).toContain(".option('--limit <n>'");
    expect(acl).toContain('export function parseAclGateLimit');
  });

  it('documents acl propose --limit as a bounded positive integer', () => {
    const aclSection = docs.slice(docs.indexOf('id="acl"'), docs.indexOf('id="identity"'));
    const listBlock = acl.slice(acl.indexOf("command('acl <subcommand>')"));
    expect(aclSection).toContain('--limit');
    expect(aclSection).toContain('Must be a positive integer up to 1000');
    expect(aclSection).toContain('or status field rows on');
    expect(aclSection).toContain('savestate acl propose --type customer_promise --criticality c3 --description "Refund within 24h" --proposer agent-1 --limit 5');
    expect(listBlock).toContain(".option('--limit <n>'");
    expect(acl).toContain('export function parseAclProposeLimit');
  });

  it('registers savestate identity on the CLI', () => {
    expect(cli).toContain("command('identity <subcommand> [args...]')");
    expect(cli).toContain('identityCommand');
  });

  it('lists savestate identity in the command overview', () => {
    expect(docs).toContain('id="identity"');
    expect(docs).toContain('savestate identity');
  });

  it('documents identity show, init, set, and schema', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('show');
    expect(identitySection).toContain('init');
    expect(identitySection).toContain('set');
    expect(identitySection).toContain('schema');
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('.savestate/identity.json');
    expect(identitySection).toContain('metadata.');
    expect(identitySection).toContain('savestate init');
  });

  it('registers --json on savestate identity', () => {
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identityBlock).toContain(".option('--json'");
  });

  it('documents identity show --limit as a bounded positive integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--limit');
    expect(identitySection).toContain('Must be a positive integer up to 1000');
    expect(identitySection).toContain('savestate identity show --limit 5');
    expect(identityBlock).toContain(".option('--limit <n>'");
    expect(identity).toContain('export function parseIdentityShowLimit');
  });

  it('documents identity show --offset as a bounded non-negative integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--offset');
    expect(identitySection).toContain('Must be a non-negative integer up to 1000');
    expect(identitySection).toContain('savestate identity show --offset 5 --limit 5');
    expect(identityBlock).toContain(".option('--offset <n>'");
    expect(identity).toContain('export function parseIdentityShowOffset');
  });

  it('documents identity init --limit as a bounded positive integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--limit');
    expect(identitySection).toContain('Must be a positive integer up to 1000');
    expect(identitySection).toContain('or status field rows on');
    expect(identitySection).toContain('savestate identity init MyAgent --limit 5');
    expect(identityBlock).toContain(".option('--limit <n>'");
    expect(identity).toContain('export function parseIdentityInitLimit');
  });

  it('documents identity --json', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('savestate identity show --json');
  });

  it('documents identity set --json', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('updated, field, name, version');
    expect(identitySection).toContain('omits tool config');
    expect(identitySection).toContain('savestate identity set tone professional --json');
    expect(identity).toContain('export function formatIdentitySetJson');
  });

  it('documents identity set --limit as a bounded positive integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--limit');
    expect(identitySection).toContain('Must be a positive integer up to 1000');
    expect(identitySection).toContain('savestate identity set tone professional --limit 5');
    expect(identityBlock).toContain(".option('--limit <n>'");
    expect(identity).toContain('export function parseIdentitySetLimit');
  });

  it('documents identity set --offset as a bounded non-negative integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('field rows on <code>set</code>');
    expect(identitySection).toContain('savestate identity set tone professional --offset 1 --limit 2');
    expect(identityBlock).toContain(".option('--offset <n>'");
    expect(identity).toContain('export function parseIdentitySetOffset');
  });

  it('documents identity schema --limit as a bounded positive integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--limit');
    expect(identitySection).toContain('Must be a positive integer up to 1000');
    expect(identitySection).toContain('savestate identity schema --limit 5');
    expect(identityBlock).toContain(".option('--limit <n>'");
    expect(identity).toContain('export function parseIdentitySchemaLimit');
  });

  it('documents identity schema --offset as a bounded non-negative integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('--offset');
    expect(identitySection).toContain('savestate identity schema --offset 5 --limit 5');
    expect(identityBlock).toContain(".option('--offset <n>'");
    expect(identity).toContain('export function parseIdentitySchemaOffset');
  });

  it('documents identity init --offset as a bounded non-negative integer', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    const identityBlock = cli.slice(
      cli.indexOf("command('identity <subcommand> [args...]')"),
      cli.indexOf('program.parse()'),
    );
    expect(identitySection).toContain('status field rows on <code>init</code>');
    expect(identitySection).toContain('savestate identity init MyAgent --offset 1 --limit 2');
    expect(identityBlock).toContain(".option('--offset <n>'");
    expect(identity).toContain('export function parseIdentityInitOffset');
  });

  it('documents identity schema --json', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('omits descriptions and nested tool config');
    expect(identitySection).toContain('savestate identity schema --json');
    expect(identity).toContain('export function formatIdentitySchemaJson');
  });

  it('documents identity schema --json when missing', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('found, id, title, type');
    expect(identitySection).toContain('savestate identity schema --json');
    expect(identity).toContain('export function formatIdentitySchemaMissingJson');
  });

  it('documents identity show --json when missing', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('found, name, version, schemaVersion');
    expect(identitySection).toContain('savestate identity show --json');
    expect(identity).toContain('export function formatIdentityShowMissingJson');
  });

  it('documents identity show --json when SaveState is not initialized', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain(
      'When SaveState is not initialized, <code>show</code> emits a missing summary (found, name, version, schemaVersion',
    );
    expect(identitySection).toContain('savestate identity show --json');
    expect(identity).toContain('export function formatIdentityShowMissingJson');
    expect(identity).toContain("options?.json && subcommand === 'show'");
  });

  it('documents identity set --json when missing', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('found, updated, field, name, version');
    expect(identitySection).toContain('savestate identity set tone professional --json');
    expect(identity).toContain('export function formatIdentitySetMissingJson');
  });

  it('documents identity set --json when SaveState is not initialized', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain(
      'When SaveState is not initialized, <code>set</code> emits a missing summary (found, updated, field, name, version',
    );
    expect(identitySection).toContain('savestate identity set tone professional --json');
    expect(identity).toContain('export function formatIdentitySetMissingJson');
    expect(identity).toContain("options?.json && subcommand === 'set'");
  });

  it('documents identity subcommand as a single identity action', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('&lt;subcommand&gt;');
    expect(identitySection).toContain('Must be a single non-empty subcommand');
    expect(identity).toContain('export function parseIdentitySubcommand');
    expect(cli).toContain('single non-empty subcommand: show, init, set, or schema');
  });

  it('documents identity init name as a single identity name', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('&lt;name&gt;');
    expect(identitySection).toContain('Must be a single non-empty identity name');
    expect(identity).toContain('export function parseIdentityName');
    expect(cli).toContain('init requires a single non-empty identity name');
  });

  it('documents identity set field as a single identity field', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('&lt;field&gt;');
    expect(identitySection).toContain('Must be a single non-empty identity field');
    expect(identity).toContain('export function parseIdentityField');
    expect(cli).toContain('set requires a single non-empty identity field');
  });

  it('documents identity set value as a non-empty identity value', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('&lt;value&gt;');
    expect(identitySection).toContain('Must be a non-empty identity value');
    expect(identity).toContain('export function parseIdentityValue');
    expect(cli).toContain('a non-empty identity value');
  });

  it('documents identity init --json', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('created, alreadyExists, path, name, version');
    expect(identitySection).toContain('omits tool config');
    expect(identitySection).toContain('savestate identity init MyAgent --json');
    expect(identity).toContain('export function formatIdentityInitJson');
  });

  it('documents identity init --json when missing', () => {
    const identitySection = docs.slice(docs.indexOf('id="identity"'), docs.indexOf('id="integrity"'));
    expect(identitySection).toContain('--json');
    expect(identitySection).toContain('scripting');
    expect(identitySection).toContain('found, created, alreadyExists, path, name, version');
    expect(identitySection).toContain('savestate identity init MyAgent --json');
    expect(identity).toContain('export function formatIdentityInitMissingJson');
  });

  it('registers savestate integrity on the CLI', () => {
    expect(cli).toContain('registerIntegrityCommands');
  });

  it('lists savestate integrity in the command overview', () => {
    expect(docs).toContain('id="integrity"');
    expect(docs).toContain('savestate integrity');
  });

  it('documents integrity status, seed, incidents, and quarantine', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('status');
    expect(integritySection).toContain('seed');
    expect(integritySection).toContain('incidents');
    expect(integritySection).toContain('quarantine');
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('--tenant');
    expect(integritySection).toContain('--count');
    expect(integritySection).toContain('--force');
    expect(integritySection).toContain('honeyfact');
    expect(integritySection).toContain('savestate init');
  });

  it('documents integrity subcommand as a single integrity action', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('&lt;subcommand&gt;');
    expect(integritySection).toContain('Must be a single non-empty subcommand');
    expect(integrity).toContain('export function parseIntegritySubcommand');
    expect(integrity).toContain('single non-empty subcommand: status, seed, rotate, incidents, incident, quarantine, release, config, test, or clear');
  });

  it('documents integrity incident id as a single incident id', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('&lt;id&gt;');
    expect(integritySection).toContain('Must be a single non-empty incident id');
    expect(integrity).toContain('export function parseIntegrityIncidentId');
    expect(integrity).toContain('single non-empty incident id');
  });

  it('documents integrity quarantine id as a single memory or agent id', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('&lt;memory_id|agent_id&gt;');
    expect(integritySection).toContain('Must be a single non-empty memory or agent id');
    expect(integrity).toContain('export function parseIntegrityTargetId');
    expect(integrity).toContain('quarantine and release require a single non-empty memory or agent id');
  });

  it('documents integrity test input as non-empty text', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('&lt;text&gt;');
    expect(integritySection).toContain('Must be a non-empty text to check');
    expect(integrity).toContain('export function parseIntegrityTestInput');
    expect(integrity).toContain('test requires a non-empty text to check');
  });

  it('documents integrity --user on quarantine and release', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--user');
    expect(integritySection).toContain('quarantine');
    expect(integritySection).toContain('release');
    expect(integritySection).toContain('cli');
    expect(integritySection).toContain('--user reviewer-1');
  });

  it('documents integrity --user as a single user id', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--user');
    expect(integritySection).toContain('Must be a single non-empty user id');
    expect(integrity).toContain('export function parseIntegrityUser');
  });

  it('documents integrity --reason as a non-empty reason', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--reason');
    expect(integritySection).toContain('Must be a non-empty reason');
    expect(integrity).toContain('export function parseIntegrityReason');
  });

  it('registers --json on savestate integrity', () => {
    const integrityBlock = integrity.slice(integrity.indexOf("command('integrity <subcommand> [args...]')"));
    expect(integrityBlock).toContain(".option('--json'");
  });

  it('documents integrity --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity incidents --json');
  });

  it('documents integrity status --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('enabled, policy, honeyfact counts, incident counts, and containment counts');
    expect(integritySection).toContain('savestate integrity status --json');
    expect(integrity).toContain('export function formatIntegrityStatusJson');
  });

  it('documents integrity status --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, enabled, policy, honeyfacts, incidents');
    expect(integritySection).toContain('savestate integrity status --json');
    expect(integrity).toContain('export function formatIntegrityStatusMissingJson');
  });

  it('documents integrity rotate --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity rotate --json');
    expect(integrity).toContain('export function formatIntegrityRotateJson');
  });

  it('documents integrity rotate --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, rotated, valid, createdCount, retiredCount');
    expect(integritySection).toContain('savestate integrity rotate --json');
    expect(integrity).toContain('export function formatIntegrityRotateMissingJson');
  });

  it('documents integrity seed --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity seed --count 10 --json');
    expect(integrity).toContain('export function formatIntegritySeedJson');
  });

  it('documents integrity seed --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, count');
    expect(integritySection).toContain('savestate integrity seed --count 10 --json');
    expect(integrity).toContain('export function formatIntegritySeedMissingJson');
  });

  it('documents integrity --count as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--count');
    expect(integritySection).toContain('positive integer up to 1000');
    expect(integrity).toContain('export function parseIntegrityCount');
  });

  it('documents integrity --tenant as a single tenant id', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--tenant');
    expect(integritySection).toContain('Must be a single non-empty tenant id');
    expect(integrity).toContain('export function parseIntegrityTenant');
  });

  it('documents integrity config honeyfact.ttl_days as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('honeyfact.ttl_days');
    expect(integritySection).toContain('positive integer up to 365');
    expect(integrity).toContain('export function parseIntegrityTtlDays');
  });

  it('documents integrity config honeyfact.count as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('honeyfact.count');
    expect(integritySection).toContain('positive integer up to 1000');
    expect(integrity).toContain('export function parseIntegrityHoneyfactCount');
  });

  it('documents integrity config tripwire.threshold as a bounded 0-1 number', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('tripwire.threshold');
    expect(integritySection).toContain('number between 0 and 1');
    expect(integrity).toContain('export function parseIntegrityTripwireThreshold');
  });

  it('documents integrity incidents --status as a known incident status', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--status');
    expect(integritySection).toContain('open, investigating, contained, resolved, false_positive');
    expect(integrity).toContain('export function parseIntegrityIncidentStatus');
  });

  it('documents integrity incidents --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('savestate integrity incidents --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityLimit');
  });

  it('documents integrity --page-size as a readable limit alias', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--page-size');
    expect(integritySection).toContain('readable alias for <code>--limit</code>');
    expect(integritySection).toContain('savestate integrity incidents --page-size 5');
    expect(integrity).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(integrity).toContain('export function resolveIntegrityPageSize');
  });

  it('documents integrity incident pagination hints for human output', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('reports next/previous offsets in human-readable output');
    expect(integritySection).toContain('defaults offset-only pages to 20 incidents');
  });

  it('documents the paged integrity incident JSON envelope', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('without pagination flags it remains the legacy incident array');
    expect(integritySection).toContain('emptyReason');
    expect(integritySection).toContain('previousOffset');
  });

  it('documents integrity config --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('configuration setting rows on');
    expect(integritySection).toContain('savestate integrity config --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityConfigLimit');
  });

  it('documents integrity status --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or honeyfact, incident, and containment metric rows on');
    expect(integritySection).toContain('savestate integrity status --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityStatusLimit');
  });

  it('documents integrity quarantine --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or quarantine status field rows');
    expect(integritySection).toContain('savestate integrity quarantine mem-123 --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityQuarantineLimit');
  });

  it('documents integrity release --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or release status field rows');
    expect(integritySection).toContain('savestate integrity release mem-123 --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityReleaseLimit');
  });

  it('documents integrity incident --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or event rows on');
    expect(integritySection).toContain('savestate integrity incident inc-123 --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityIncidentLimit');
  });

  it('documents integrity test --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or event rows on <code>test</code>');
    expect(integritySection).toContain('savestate integrity test "canary text" --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityTestLimit');
  });

  it('documents integrity rotate --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or rotate status field rows on <code>rotate</code>');
    expect(integritySection).toContain('savestate integrity rotate --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityRotateLimit');
  });

  it('documents integrity seed --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or category rows on <code>seed</code>');
    expect(integritySection).toContain('savestate integrity seed --count 10 --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegritySeedLimit');
  });

  it('documents integrity clear --limit as a bounded positive integer', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--limit');
    expect(integritySection).toContain('Must be a positive integer up to 1000');
    expect(integritySection).toContain('or clear status field rows on <code>clear</code>');
    expect(integritySection).toContain('savestate integrity clear --force --limit 5');
    expect(integrity).toContain(".option('--limit <n>'");
    expect(integrity).toContain('export function parseIntegrityClearLimit');
  });

  it('documents integrity --policy as a known containment policy', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--policy');
    expect(integritySection).toContain('observe, approve, auto');
    expect(integrity).toContain('export function parseIntegrityPolicy');
  });

  it('documents integrity config setting as a non-empty key=value pair', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('&lt;key&gt;=&lt;value&gt;');
    expect(integritySection).toContain('Must be a non-empty key=value pair');
    expect(integrity).toContain('export function parseIntegrityConfigSet');
  });

  it('documents integrity config enabled as a true/false boolean', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('enabled');
    expect(integritySection).toContain('Must be true or false');
    expect(integrity).toContain('export function parseIntegrityEnabled');
  });

  it('documents integrity config tripwire.fuzzy_enabled as a true/false boolean', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('tripwire.fuzzy_enabled');
    expect(integritySection).toContain('Must be true or false');
    expect(integrity).toContain('export function parseIntegrityFuzzyEnabled');
  });

  it('documents integrity config containment.auto_escalate as a true/false boolean', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('containment.auto_escalate');
    expect(integritySection).toContain('Must be true or false');
    expect(integrity).toContain('export function parseIntegrityAutoEscalate');
  });

  it('documents integrity quarantine --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity quarantine mem-123 --json');
    expect(integrity).toContain('export function formatIntegrityQuarantineJson');
  });

  it('documents integrity quarantine --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, success, eventId');
    expect(integritySection).toContain('savestate integrity quarantine mem-123 --json');
    expect(integrity).toContain('export function formatIntegrityQuarantineMissingJson');
  });

  it('documents integrity release --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity release mem-123 --json');
    expect(integrity).toContain('export function formatIntegrityReleaseJson');
  });

  it('documents integrity release --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, targetId, success, eventId');
    expect(integritySection).toContain('savestate integrity release mem-123 --json');
    expect(integrity).toContain('export function formatIntegrityReleaseMissingJson');
  });

  it('documents integrity release --json when SaveState is not initialized', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain(
      'When SaveState is not initialized, <code>release</code> emits a missing summary (found, targetId, success, eventId',
    );
    expect(integritySection).toContain('savestate integrity release mem-123 --json');
    expect(integrity).toContain('export function formatIntegrityReleaseMissingJson');
    expect(integrity).toContain("options.json && subcommand === 'release'");
  });

  it('documents integrity clear --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('savestate integrity clear --force --json');
    expect(integrity).toContain('export function formatIntegrityClearJson');
  });

  it('documents integrity clear --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, cleared');
    expect(integritySection).toContain('savestate integrity clear --force --json');
    expect(integrity).toContain('export function formatIntegrityClearMissingJson');
  });

  it('documents integrity config --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('honeyfact count/TTL');
    expect(integritySection).toContain('savestate integrity config --json');
    expect(integrity).toContain('export function formatIntegrityConfigJson');
  });

  it('documents integrity config --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, enabled');
    expect(integritySection).toContain('savestate integrity config --json');
    expect(integrity).toContain('export function formatIntegrityConfigMissingJson');
  });

  it('documents integrity test --json', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('omits matched content');
    expect(integritySection).toContain('savestate integrity test "canary text" --json');
    expect(integrity).toContain('export function formatIntegrityTestJson');
  });

  it('documents integrity test --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, triggered, eventCount, incidentId');
    expect(integritySection).toContain('savestate integrity test "canary text" --json');
    expect(integrity).toContain('export function formatIntegrityTestMissingJson');
  });

  it('documents integrity incidents --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, total, shown');
    expect(integritySection).toContain('savestate integrity incidents --json');
    expect(integrity).toContain('export function formatIntegrityIncidentsMissingJson');
  });

  it('documents integrity incident --json when missing', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain('found, id, status, eventCount');
    expect(integritySection).toContain('savestate integrity incident inc-123 --json');
    expect(integrity).toContain('export function formatIntegrityIncidentMissingJson');
  });

  it('documents integrity incident --json when SaveState is not initialized', () => {
    const integritySection = docs.slice(docs.indexOf('id="integrity"'), docs.indexOf('id="trace"'));
    expect(integritySection).toContain('--json');
    expect(integritySection).toContain('scripting');
    expect(integritySection).toContain(
      'When SaveState is not initialized, <code>incident</code> emits a missing summary (found, id, status, eventCount',
    );
    expect(integritySection).toContain('savestate integrity incident inc-123 --json');
    expect(integrity).toContain('export function formatIntegrityIncidentMissingJson');
    expect(integrity).toContain("options.json && subcommand === 'incident'");
  });

  it('lists savestate trace in the command overview', () => {
    expect(docs).toContain('id="trace"');
    expect(docs).toContain('savestate trace');
  });

  it('documents trace list, show, and export', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('list');
    expect(traceSection).toContain('show');
    expect(traceSection).toContain('export');
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('--format');
    expect(traceSection).toContain('--run');
    expect(traceSection).toContain('jsonl');
    expect(traceSection).toContain('.savestate/traces');
    expect(traceSection).toContain('savestate init');
    expect(traceSection).toContain('Askable Echoes');
  });

  it('documents trace export --format as known export formats', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--format');
    expect(traceSection).toContain('Must be one of: jsonl');
    expect(trace).toContain('export function parseTraceExportFormat');
  });

  it('documents trace export --run as a single run id', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--run');
    expect(traceSection).toContain('Must be a single non-empty run id');
    expect(trace).toContain('export function parseTraceRun');
  });

  it('documents trace show run_id as a single run id', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('&lt;run_id&gt;');
    expect(traceSection).toContain('Must be a single non-empty run id');
    expect(trace).toContain('export function parseTraceShowRunId');
    expect(trace).toContain('single non-empty run id');
  });

  it('registers --json on savestate trace list', () => {
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceBlock).toContain(".option('--json'");
  });

  it('documents trace list --limit as a bounded positive integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('--limit');
    expect(traceSection).toContain('Must be a positive integer up to 1000');
    expect(traceSection).toContain('savestate trace list --limit 5');
    expect(traceBlock).toContain(".option('--limit <n>'");
    expect(trace).toContain('export function parseTraceListLimit');
  });

  it('documents trace page-size as the readable limit alias', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('--page-size');
    expect(traceSection).toContain('readable alias for <code>--limit</code>');
    expect(traceSection).toContain('do not combine them');
    expect(traceSection).toContain('savestate trace list --page-size 5');
    expect(traceBlock).toContain(".option('--page-size <n>'");
    expect(trace).toContain('export function resolveTracePageSize');
  });

  it('documents trace list --offset as a bounded non-negative integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('--offset');
    expect(traceSection).toContain('Must be a non-negative integer up to 1000');
    expect(traceSection).toContain('savestate trace list --offset 5 --limit 5');
    expect(traceBlock).toContain(".option('--offset <n>'");
    expect(trace).toContain('export function parseTraceListOffset');
  });

  it('documents trace show --limit as a bounded positive integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('--limit');
    expect(traceSection).toContain('Must be a positive integer up to 1000');
    expect(traceSection).toContain('savestate trace show run-123 --limit 5');
    expect(traceBlock).toContain(".option('--limit <n>'");
    expect(trace).toContain('export function parseTraceShowLimit');
  });

  it('documents trace show --offset as a bounded non-negative integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('savestate trace show run-123 --offset 5 --limit 5');
    expect(traceSection).toContain('or <code>export</code>, or events on <code>show</code>, before applying');
    expect(traceBlock).toContain(".option('--offset <n>'");
    expect(trace).toContain('export function parseTraceShowOffset');
  });

  it('documents trace export --limit as a bounded positive integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('--limit');
    expect(traceSection).toContain('Must be a positive integer up to 1000');
    expect(traceSection).toContain('or runs to export');
    expect(traceSection).toContain('savestate trace export --limit 5');
    expect(traceBlock).toContain(".option('--limit <n>'");
    expect(trace).toContain('export function parseTraceExportLimit');
  });

  it('documents trace export --offset as a bounded non-negative integer', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceSection).toContain('savestate trace export --offset 5 --limit 5');
    expect(traceSection).toContain('or <code>export</code>, or events on <code>show</code>, before applying');
    expect(traceBlock).toContain('export cannot combine with --run');
    expect(trace).toContain('export function parseTraceExportOffset');
  });

  it('documents trace subcommand as a single trace action', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('&lt;subcommand&gt;');
    expect(traceSection).toContain('Must be a single non-empty subcommand');
    expect(trace).toContain('export function parseTraceSubcommand');
    expect(trace).toContain('single non-empty subcommand: list, show, or export');
  });

  it('documents trace --json', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain('savestate trace list --json');
  });

  it('registers --json on savestate trace export', () => {
    const traceBlock = trace.slice(trace.indexOf("command('trace"));
    expect(traceBlock).toContain(".option('--json'");
    expect(traceBlock).toContain(".option('--json-summary, --summary'");
  });

  it('documents trace export --json', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain('omits event payloads and on-disk file paths');
    expect(traceSection).toContain('maxOffset');
    expect(traceSection).toContain('savestate trace export --json');
    expect(trace).toContain('export function formatTraceExportJson');
  });

  it('documents trace export --json-summary as an alias', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('On <code>export</code>, it aliases the export summary');
    expect(trace).toContain('jsonSummary?: boolean');
    expect(trace).toContain('wantsJsonSummary');
    expect(traceSection).toContain('<code>--summary</code> is the short alias');
  });

  it('documents trace export --json when missing', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain('found, format, run, runCount, eventCount, pagination metadata');
    expect(traceSection).toContain('savestate trace export --run run-123 --json');
    expect(trace).toContain('export function formatTraceExportMissingJson');
  });

  it('documents trace export --json when SaveState is not initialized', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const exportBlock = trace.slice(
      trace.indexOf('export async function traceExportCommand'),
    );
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain(
      'When SaveState is not initialized, <code>export</code> emits a missing summary (found, format, run, runCount, eventCount, pagination metadata',
    );
    expect(traceSection).toContain('savestate trace export --json');
    expect(trace).toContain('export function formatTraceExportMissingJson');
    expect(exportBlock).toContain('if (!isInitialized())');
    expect(exportBlock).toContain('if (wantsJsonSummary)');
    expect(exportBlock).toContain('formatTraceExportMissingJson(');
  });

  it('documents trace list --json when SaveState is not initialized', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const listBlock = trace.slice(
      trace.indexOf('export async function traceListCommand'),
      trace.indexOf('export async function traceShowCommand'),
    );
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain(
      'When SaveState is not initialized, <code>list</code> emits a missing summary (found, total, shown',
    );
    expect(traceSection).toContain('savestate trace list --json');
    expect(trace).toContain('export function formatTraceListMissingJson');
    expect(listBlock).toContain('if (!isInitialized())');
    expect(listBlock).toContain('if (options.json)');
    expect(listBlock).toContain('formatTraceListMissingJson()');
  });

  it('documents trace show --json when missing', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain('found, runId, adapter, eventCount');
    expect(traceSection).toContain('savestate trace show run-123 --json');
    expect(trace).toContain('export function formatTraceShowMissingJson');
  });

  it('documents trace show --json when SaveState is not initialized', () => {
    const traceSection = docs.slice(docs.indexOf('id="trace"'), docs.indexOf('id="container"'));
    const showBlock = trace.slice(
      trace.indexOf('export async function traceShowCommand'),
      trace.indexOf('export async function traceExportCommand'),
    );
    expect(traceSection).toContain('--json');
    expect(traceSection).toContain('scripting');
    expect(traceSection).toContain(
      'When SaveState is not initialized, <code>show</code> emits a missing summary (found, runId, adapter, eventCount',
    );
    expect(traceSection).toContain('savestate trace show run-123 --json');
    expect(trace).toContain('export function formatTraceShowMissingJson');
    expect(showBlock).toContain('if (!isInitialized())');
    expect(showBlock).toContain('if (options.json)');
    expect(showBlock).toContain('formatTraceShowMissingJson(runId)');
  });

  it('registers savestate container on the CLI', () => {
    expect(cli).toContain('registerContainerCommands');
  });

  it('lists savestate container in the command overview', () => {
    expect(docs).toContain('id="container"');
    expect(docs).toContain('savestate container');
  });

  it('documents container export and import', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(containerSection).toContain('export');
    expect(containerSection).toContain('import');
    expect(containerSection).toContain('--out');
    expect(containerSection).toContain('--in');
    expect(containerSection).toContain('--agent');
    expect(containerSection).toContain('--dry-run');
    expect(containerSection).toContain('--force');
    expect(containerSection).toContain('--include');
    expect(containerSection).toContain('--exclude');
    expect(containerSection).toContain('--target');
    expect(containerSection).toContain('--merge');
    expect(containerSection).toContain('--replace');
    expect(containerSection).toContain('--description');
    expect(containerSection).toContain('conversation_history');
    expect(containerSection).toContain('savestate export');
    expect(containerSection).toContain('savestate import');
  });

  it('registers --json on savestate container', () => {
    const containerBlock = container.slice(container.indexOf(".command('container')"));
    expect(containerBlock).toContain(".option('--json'");
  });

  it('documents container --json', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(containerSection).toContain('--json');
    expect(containerSection).toContain('scripting');
    expect(containerSection).toContain('savestate container export -a my-agent -o agent.savestate --json --dry-run');
  });

  it('documents container export --limit as a bounded positive integer', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    const containerBlock = container.slice(container.indexOf(".command('container')"));
    expect(containerSection).toContain('--limit');
    expect(containerSection).toContain('Must be a positive integer up to 1000');
    expect(containerSection).toContain('savestate container export -a my-agent -o agent.savestate --limit 5');
    expect(containerBlock).toContain(".option('--limit <n>'");
    expect(container).toContain('export function parseContainerExportLimit');
  });

  it('documents container export --page-size as a readable limit alias', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    const containerBlock = container.slice(container.indexOf("command('export')"), container.indexOf("command('import')"));
    expect(containerSection).toContain('--page-size');
    expect(containerSection).toContain('savestate container export -a my-agent -o agent.savestate --page-size 5');
    expect(containerBlock).toContain(".option('--page-size <n>'");
    expect(container).toContain('resolveContainerExportLimit(opts.limit, opts.pageSize)');
  });

  it('documents container export --offset as a bounded non-negative integer', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    const containerBlock = container.slice(container.indexOf("command('export')"), container.indexOf("command('import')"));
    expect(containerSection).toContain('--offset');
    expect(containerSection).toContain('before applying');
    expect(containerSection).toContain('savestate container export -a my-agent -o agent.savestate --offset 10 --limit 5');
    expect(containerBlock).toContain(".option('--offset <n>'");
    expect(container).toContain('export function parseContainerExportOffset');
  });

  it('documents container import --limit as a bounded positive integer', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    const containerBlock = container.slice(container.indexOf(".command('container')"));
    expect(containerSection).toContain('--limit');
    expect(containerSection).toContain('Must be a positive integer up to 1000');
    expect(containerSection).toContain('savestate container import --in agent.savestate --limit 5');
    expect(containerBlock).toContain(".option('--limit <n>'");
    expect(container).toContain('export function parseContainerImportLimit');
  });

  it('documents container import --offset as a bounded non-negative integer', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    const containerBlock = container.slice(container.indexOf(".command('container')"));
    expect(containerSection).toContain('--offset');
    expect(containerSection).toContain('savestate container import --in agent.savestate --offset 10 --limit 5');
    expect(containerBlock).toContain(".option('--offset <n>'");
    expect(container).toContain('parseImportOffset(opts.offset)');
  });

  it('documents container --agent as a single agent id', () => {
    const containerSection = docs.slice(docs.indexOf('id="container"'));
    expect(containerSection).toContain('--agent');
    expect(containerSection).toContain('Must be a single non-empty agent id');
    expect(container).toContain('export function parseContainerAgent');
  });

  it('lists savestate stats in the command overview', () => {
    expect(docs).toContain('id="stats"');
    expect(docs).toContain('savestate stats');
  });

  it('documents stats --json without decrypting archives', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    expect(statsSection).toContain('--json');
    expect(statsSection).toContain('does not decrypt');
  });

  it('registers --json on savestate stats', () => {
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsBlock).toContain(".option('--json'");
  });

  it('documents stats --json', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    expect(statsSection).toContain('--json');
    expect(statsSection).toContain('scripting');
    expect(statsSection).toContain('savestate stats --json');
    expect(statsSection).toContain('found');
  });

  it('documents stats --json when missing', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    expect(statsSection).toContain('--json');
    expect(statsSection).toContain('scripting');
    expect(statsSection).toContain('stable schema with zero values');
    expect(statsSection).toContain('storage: null');
    expect(statsSection).toContain('savestate stats --json');
    expect(stats).toContain('export function formatStatsMissingJson');
  });

  it('documents stats --page-size as the limit alias', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--page-size');
    expect(statsSection).toContain('Readable alias for <code>--limit</code>');
    expect(statsBlock).toContain(".option('--page-size <n>'");
    expect(stats).toContain('export function resolveStatsLimit');
  });

  it('documents stats --adapter as a known adapter', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--adapter');
    expect(statsSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(statsSection).toContain('savestate stats --adapter chatgpt');
    expect(statsBlock).toContain(".option('--adapter <id>'");
    expect(stats).toContain('export function parseStatsAdapter');
  });

  it('documents stats --exclude as known adapters', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--exclude');
    expect(statsSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(statsSection).toContain('savestate stats --exclude chatgpt');
    expect(statsBlock).toContain(".option('--exclude <ids>'");
    expect(stats).toContain('export function parseStatsExclude');
  });

  it('documents stats --snapshot as a single snapshot id', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--snapshot');
    expect(statsSection).toContain('Must be a single non-empty snapshot id');
    expect(statsSection).toContain('savestate stats --snapshot ss-2026-09-13T12-00-00-ab12cd');
    expect(statsBlock).toContain(".option('--snapshot <id>'");
    expect(stats).toContain('export function parseStatsSnapshot');
  });

  it('documents stats --since as an ISO 8601 date', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--since');
    expect(statsSection).toContain('Must be an ISO 8601 date');
    expect(statsSection).toContain('savestate stats --since 2026-04-01');
    expect(statsBlock).toContain(".option('--since <date>'");
    expect(stats).toContain('export function parseStatsSince');
  });

  it('documents stats --until as an ISO 8601 date', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--until');
    expect(statsSection).toContain('Must be an ISO 8601 date');
    expect(statsSection).toContain('savestate stats --until 2026-04-01');
    expect(statsBlock).toContain(".option('--until <date>'");
    expect(stats).toContain('export function parseStatsUntil');
  });

  it('documents stats --tag as a single snapshot tag', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--tag');
    expect(statsSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(statsSection).toContain('savestate stats --tag work');
    expect(statsBlock).toContain(".option('--tag <tag>'");
    expect(stats).toContain('export function parseStatsTag');
  });

  it('documents stats --label as a single snapshot label', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--label');
    expect(statsSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(statsSection).toContain('savestate stats --label "Pre-update backup"');
    expect(statsBlock).toContain(".option('--label <label>'");
    expect(stats).toContain('export function parseStatsLabel');
  });

  it('documents stats --limit as a bounded positive integer', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--limit');
    expect(statsSection).toContain('positive integer up to 1000');
    expect(statsSection).toContain('savestate stats --limit 5');
    expect(statsBlock).toContain(".option('--limit <n>'");
    expect(stats).toContain('export function parseStatsLimit');
  });

  it('documents stats --offset as a bounded non-negative integer', () => {
    const statsSection = docs.slice(docs.indexOf('id="stats"'), docs.indexOf('id="doctor"'));
    const statsBlock = cli.slice(cli.indexOf("command('stats')"), cli.indexOf("command('doctor')"));
    expect(statsSection).toContain('--offset');
    expect(statsSection).toContain('Must be a non-negative integer up to 1000');
    expect(statsSection).toContain('savestate stats --offset 10 --limit 5');
    expect(statsBlock).toContain(".option('--offset <n>'");
    expect(stats).toContain('export function parseStatsOffset');
  });

  it('lists savestate doctor in the command overview', () => {
    expect(docs).toContain('id="doctor"');
    expect(docs).toContain('savestate doctor');
  });

  it('documents doctor --json, --adapter, --exclude, --snapshot, --since, --until, --tag, --label, --limit, --page-size, and --offset', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('--json');
    expect(doctorSection).toContain('--adapter');
    expect(doctorSection).toContain('--exclude');
    expect(doctorSection).toContain('--snapshot');
    expect(doctorSection).toContain('--since');
    expect(doctorSection).toContain('--until');
    expect(doctorSection).toContain('--tag');
    expect(doctorSection).toContain('--label');
    expect(doctorSection).toContain('--limit');
    expect(doctorSection).toContain('--page-size');
    expect(doctorSection).toContain('--offset');
    expect(doctorSection).toContain('checksums');
    expect(doctorSection).toContain('incremental chains');
  });

  it('documents doctor --limit as a bounded positive integer', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('--limit');
    expect(doctorSection).toContain('positive integer up to 1000');
    expect(doctor).toContain('export function parseDoctorLimit');
  });

  it('documents doctor --page-size as a readable limit alias', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--page-size');
    expect(doctorSection).toContain('readable alias for');
    expect(doctorBlock).toContain(".option('--page-size <n>'");
    expect(doctor).toContain('export function resolveDoctorLimit');
  });

  it('documents doctor --offset as a bounded non-negative integer', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--offset');
    expect(doctorSection).toContain('Must be a non-negative integer up to 1000');
    expect(doctorSection).toContain('savestate doctor --offset 10 --limit 5');
    expect(doctorBlock).toContain(".option('--offset <n>'");
    expect(doctor).toContain('export function parseDoctorOffset');
  });

  it('documents doctor --adapter as a known adapter', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('--adapter');
    expect(doctorSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(doctor).toContain('export function parseDoctorAdapter');
  });

  it('documents doctor --exclude as known adapters', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--exclude');
    expect(doctorSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(doctorSection).toContain('savestate doctor --exclude chatgpt');
    expect(doctorBlock).toContain(".option('--exclude <ids>'");
    expect(doctor).toContain('export function parseDoctorExclude');
  });

  it('documents doctor --snapshot as a single snapshot id', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--snapshot');
    expect(doctorSection).toContain('Must be a single non-empty snapshot id');
    expect(doctorSection).toContain('savestate doctor --snapshot ss-2026-09-13T12-00-00-ab12cd');
    expect(doctorBlock).toContain(".option('--snapshot <id>'");
    expect(doctor).toContain('export function parseDoctorSnapshot');
  });

  it('documents doctor --since as an ISO 8601 date', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--since');
    expect(doctorSection).toContain('Must be an ISO 8601 date');
    expect(doctorSection).toContain('savestate doctor --since 2026-04-01');
    expect(doctorBlock).toContain(".option('--since <date>'");
    expect(doctor).toContain('export function parseDoctorSince');
  });

  it('documents doctor --until as an ISO 8601 date', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--until');
    expect(doctorSection).toContain('Must be an ISO 8601 date');
    expect(doctorSection).toContain('savestate doctor --until 2026-04-01');
    expect(doctorBlock).toContain(".option('--until <date>'");
    expect(doctor).toContain('export function parseDoctorUntil');
  });

  it('documents doctor --tag as a single snapshot tag', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--tag');
    expect(doctorSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(doctorSection).toContain('savestate doctor --tag work --json');
    expect(doctorBlock).toContain(".option('--tag <tag>'");
    expect(doctor).toContain('export function parseDoctorTag');
  });

  it('documents doctor --label as a single snapshot label', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorSection).toContain('--label');
    expect(doctorSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(doctorSection).toContain('savestate doctor --label backup --json');
    expect(doctorBlock).toContain(".option('--label <label>'");
    expect(doctor).toContain('export function parseDoctorLabel');
  });

  it('registers --json on savestate doctor', () => {
    const doctorBlock = cli.slice(cli.indexOf("command('doctor')"), cli.indexOf("command('inspect <snapshot-id>')"));
    expect(doctorBlock).toContain(".option('--json'");
  });

  it('documents doctor --json', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('--json');
    expect(doctorSection).toContain('scripting');
    expect(doctorSection).toContain('savestate doctor --json');
  });

  it('documents doctor --json when missing', () => {
    const doctorSection = docs.slice(docs.indexOf('id="doctor"'), docs.indexOf('id="inspect"'));
    expect(doctorSection).toContain('--json');
    expect(doctorSection).toContain('scripting');
    expect(doctorSection).toContain('found, total, healthy, unhealthy');
    expect(doctorSection).toContain('savestate doctor --json');
    expect(doctor).toContain('export function formatDoctorMissingJson');
  });

  it('registers savestate inspect on the CLI', () => {
    expect(cli).toContain("command('inspect <snapshot-id>')");
    expect(cli).toContain(".option('--json'");
  });

  it('registers --json on savestate inspect', () => {
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectBlock).toContain(".option('--json'");
  });

  it('lists savestate inspect in the command overview', () => {
    expect(docs).toContain('id="inspect"');
    expect(docs).toContain('savestate inspect');
  });

  it('documents inspect --json and latest without restoring', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    expect(inspectSection).toContain('--json');
    expect(inspectSection).toContain('latest');
    expect(inspectSection).toContain('without restoring');
    expect(inspectSection).toContain('savestate init');
    expect(inspectSection).toContain('passphrase');
  });

  it('documents inspect --json', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    expect(inspectSection).toContain('--json');
    expect(inspectSection).toContain('found: true');
    expect(inspectSection).toContain('scripting');
    expect(inspectSection).toContain('savestate inspect latest --json');
  });

  it('documents inspect --json when missing', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    expect(inspectSection).toContain('--json');
    expect(inspectSection).toContain('scripting');
    expect(inspectSection).toContain('found, id, timestamp, platform, hasIdentity');
    expect(inspectSection).toContain('savestate inspect latest --json');
    expect(inspect).toContain('export function formatInspectMissingJson');
  });

  it('documents inspect --json when SaveState is not initialized', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    expect(inspectSection).toContain('--json');
    expect(inspectSection).toContain('scripting');
    expect(inspectSection).toContain(
      'When SaveState is not initialized, emits a missing summary (found, id, timestamp, platform, hasIdentity',
    );
    expect(inspectSection).toContain('savestate inspect latest --json');
    expect(inspect).toContain('export function formatInspectMissingJson');
    expect(inspect).toContain('formatInspectMissingJson(snapshotId)');
  });

  it('documents inspect snapshot-id as a single snapshot id', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    expect(inspectSection).toContain('&lt;snapshot-id&gt;');
    expect(inspectSection).toContain('Must be a single non-empty snapshot id');
    expect(inspect).toContain('export function parseInspectId');
  });

  it('documents inspect --label as a single snapshot label', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--label');
    expect(inspectSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(inspectSection).toContain('savestate inspect latest --label backup');
    expect(inspectBlock).toContain(".option('--label <label>'");
    expect(inspect).toContain('export function parseInspectLabel');
  });

  it('documents inspect --tag as a single snapshot tag', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--tag');
    expect(inspectSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(inspectSection).toContain('savestate inspect latest --tag work');
    expect(inspectBlock).toContain(".option('--tag <tag>'");
    expect(inspect).toContain('export function parseInspectTag');
  });

  it('documents inspect --since as an ISO 8601 date', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--since');
    expect(inspectSection).toContain('Must be an ISO 8601 date');
    expect(inspectSection).toContain('savestate inspect latest --since 2026-04-01');
    expect(inspectBlock).toContain(".option('--since <date>'");
    expect(inspect).toContain('export function parseInspectSince');
  });

  it('documents inspect --until as an ISO 8601 date', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--until');
    expect(inspectSection).toContain('Must be an ISO 8601 date');
    expect(inspectSection).toContain('savestate inspect latest --until 2026-06-01');
    expect(inspectBlock).toContain(".option('--until <date>'");
    expect(inspect).toContain('export function parseInspectUntil');
  });

  it('documents inspect --adapter as a known adapter', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--adapter');
    expect(inspectSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(inspectSection).toContain('savestate inspect latest --adapter chatgpt');
    expect(inspectBlock).toContain(".option('--adapter <id>'");
    expect(inspect).toContain('export function parseInspectAdapter');
  });

  it('documents inspect --exclude as known adapters', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--exclude');
    expect(inspectSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(inspectSection).toContain('savestate inspect latest --exclude chatgpt');
    expect(inspectBlock).toContain(".option('--exclude <ids>'");
    expect(inspect).toContain('export function parseInspectExclude');
  });

  it('documents inspect --limit as a bounded positive integer', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--limit');
    expect(inspectSection).toContain('Must be a positive integer up to 1000');
    expect(inspectSection).toContain('savestate inspect latest --limit 5');
    expect(inspectBlock).toContain(".option('--limit <n>'");
    expect(inspect).toContain('export function parseInspectLimit');
  });

  it('documents inspect --page-size as a readable limit alias', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('<code>--limit &lt;n&gt;</code>, <code>--page-size &lt;n&gt;</code>');
    expect(inspectSection).toContain('readable alias for <code>--limit</code>');
    expect(inspectBlock).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(inspect).toContain('export function resolveInspectLimit');
  });

  it('documents inspect --offset as a bounded non-negative integer', () => {
    const inspectSection = docs.slice(docs.indexOf('id="inspect"'), docs.indexOf('id="diff"'));
    const inspectBlock = cli.slice(cli.indexOf("command('inspect <snapshot-id>')"), cli.indexOf("command('trust')"));
    expect(inspectSection).toContain('--offset');
    expect(inspectSection).toContain('Must be a non-negative integer up to 1000');
    expect(inspectSection).toContain('savestate inspect latest --offset 10 --limit 5');
    expect(inspectBlock).toContain(".option('--offset <n>'");
    expect(inspect).toContain('export function parseInspectOffset');
  });

  it('lists savestate list in the command overview', () => {
    expect(docs).toContain('id="list"');
    expect(docs).toContain('savestate list');
  });

  it('documents list --offset as a bounded non-negative integer', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--offset');
    expect(listSection).toContain('Must be a non-negative integer up to 1000');
    expect(listSection).toContain('savestate list --offset 10 --limit 5');
    expect(listBlock).toContain(".option('--offset <n>'");
    expect(listBlock).toContain(".option('--limit <n>, --page-size <n>'");
    expect(listSource).toContain('export function parseListOffset');
  });

  it('documents list --since, --until, --adapter, --exclude, and --tag', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--json');
    expect(listSection).toContain('(implies <code>--json</code>)');
    expect(listSection).toContain('--limit');
    expect(listSection).toContain('--page-size');
    expect(listSection).toContain('savestate list --offset 10 --page-size 5');
    expect(listSection).toContain('--since');
    expect(listSection).toContain('--until');
    expect(listSection).toContain('--adapter');
    expect(listSection).toContain('--exclude');
    expect(listSection).toContain('--tag');
    expect(listSection).toContain('50');
    expect(listSection).toContain('ISO 8601');
    expect(listSection).toContain('savestate init');
  });

  it('documents list ordering flags for table and JSON output', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--oldest-first');
    expect(listSection).toContain('--reverse');
    expect(listSection).toContain('savestate list --oldest-first --limit 5');
    expect(listBlock).toContain(".option('--oldest-first'");
    expect(listBlock).toContain(".option('--reverse'");
  });

  it('documents list --since as an ISO 8601 date', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--since');
    expect(listSection).toContain('Must be an ISO 8601 date');
    expect(listSource).toContain('export function parseListSince');
  });

  it('documents list --until as an ISO 8601 date', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--until');
    expect(listSection).toContain('Must be an ISO 8601 date');
    expect(listSource).toContain('export function parseListUntil');
  });

  it('documents list --adapter as a known adapter', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--adapter');
    expect(listSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(listSource).toContain('export function parseListAdapter');
  });

  it('documents list --exclude as known adapters', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--exclude');
    expect(listSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(listSection).toContain('savestate list --exclude chatgpt');
    expect(listBlock).toContain(".option('--exclude <ids>'");
    expect(listSource).toContain('export function parseListExclude');
  });

  it('documents list --tag as a single snapshot tag', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--tag');
    expect(listSection).toContain('Only snapshots with this tag');
    expect(listSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(listBlock).toContain(".option('--tag <tag>', 'Only snapshots with this tag");
    expect(listSource).toContain('export function parseListTag');
  });

  it('documents list --label as a single snapshot label', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--label');
    expect(listSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(listSection).toContain('savestate list --label "Pre-update backup"');
    expect(listBlock).toContain(".option('--label <label>'");
    expect(listSource).toContain('export function parseListLabel');
  });

  it('documents list --snapshot as a single snapshot id', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listSection).toContain('--snapshot');
    expect(listSection).toContain('Must be a single non-empty snapshot id');
    expect(listSection).toContain('savestate list --snapshot ss-2026-09-13T12-00-00-ab12cd');
    expect(listBlock).toContain(".option('--snapshot <id>'");
    expect(listSource).toContain('export function parseListSnapshot');
  });

  it('registers --json on savestate list', () => {
    const listBlock = cli.slice(cli.indexOf("command('list')"), cli.indexOf("command('stats')"));
    expect(listBlock).toContain(".option('--json'");
    expect(listBlock).toContain(".option('--json-summary, --summary'");
  });

  it('documents list --json', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--json');
    expect(listSection).toContain('scripting');
    expect(listSection).toContain('savestate list --json');
    expect(listSection).toContain('<code>found</code>');
    expect(listSection).toContain('<code>page</code>/<code>pageSize</code>/<code>totalPages</code>');
    expect(listSection).toContain('<code>guidance</code>');
    expect(listSection).toContain('<code>action</code> is <code>next</code>, <code>previous</code>, <code>retry</code>, or <code>none</code>');
    expect(listSection).toContain("savestate ls --tag weekly --json | jq '.entries[0]'");
    expect(listSection).not.toContain("savestate ls --tag weekly --json | jq '.[0]'");
  });

  it('documents list --json when missing', () => {
    const listSection = docs.slice(docs.indexOf('id="list"'), docs.indexOf('id="stats"'));
    expect(listSection).toContain('--json');
    expect(listSection).toContain('scripting');
    expect(listSection).toContain('found, total, shown');
    expect(listSection).toContain('emptyReason');
    expect(listSection).toContain('entries');
    expect(listSection).toContain('savestate list --json');
    expect(listSource).toContain('export function formatListMissingJson');
  });

  it('lists savestate search in the command overview', () => {
    expect(docs).toContain('id="search"');
    expect(docs).toContain('savestate search');
  });

  it('documents restore snapshot-id as a single snapshot id', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('[snapshot-id]');
    expect(restoreSection).toContain('Must be a single non-empty snapshot id');
    expect(restore).toContain('export function parseRestoreId');
  });

  it('documents restore --include as known restore categories', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('--include');
    expect(restoreSection).toContain('Must be one or more of: identity, memory, conversations');
    expect(restore).toContain('export function parseRestoreInclude');
  });

  it('documents restore --exclude as known restore categories', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--exclude');
    expect(restoreSection).toContain('Must be one or more of: identity, memory, conversations');
    expect(restoreSection).toContain('savestate restore latest --exclude conversations');
    expect(restoreBlock).toContain(".option('--exclude <categories>'");
    expect(restore).toContain('export function parseRestoreExclude');
  });

  it('documents restore --since as an ISO 8601 date', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--since');
    expect(restoreSection).toContain('Must be an ISO 8601 date');
    expect(restoreSection).toContain('savestate restore --since 2026-04-01');
    expect(restoreBlock).toContain(".option('--since <date>'");
    expect(restore).toContain('export function parseRestoreSince');
  });

  it('documents restore --until as an ISO 8601 date', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--until');
    expect(restoreSection).toContain('Must be an ISO 8601 date');
    expect(restoreSection).toContain('savestate restore --until 2026-06-01');
    expect(restoreBlock).toContain(".option('--until <date>'");
    expect(restore).toContain('export function parseRestoreUntil');
  });

  it('documents restore --adapter as a known adapter', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--adapter');
    expect(restoreSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(restoreSection).toContain('savestate restore --adapter chatgpt');
    expect(restoreBlock).toContain(".option('--adapter <id>'");
    expect(restore).toContain('export function parseRestoreAdapter');
  });

  it('documents restore --tag as a single snapshot tag', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--tag');
    expect(restoreSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(restoreSection).toContain('savestate restore --tag work');
    expect(restoreBlock).toContain(".option('--tag <tag>'");
    expect(restore).toContain('export function parseRestoreTag');
  });

  it('documents restore --to as a known adapter', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('--to');
    expect(restoreSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(restore).toContain('export function parseRestoreTo');
  });

  it('documents restore --label as a single snapshot label', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--label');
    expect(restoreSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(restoreSection).toContain('savestate restore --label backup');
    expect(restoreBlock).toContain(".option('--label <label>'");
    expect(restore).toContain('export function parseRestoreLabel');
  });

  it('documents restore --limit as a bounded positive integer', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--limit');
    expect(restoreSection).toContain('Must be a positive integer up to 1000');
    expect(restoreSection).toContain('savestate restore --limit 5');
    expect(restoreBlock).toContain(".option('--limit <n>'");
    expect(restore).toContain('export function parseRestoreLimit');
  });

  it('documents restore --page-size as the readable limit alias', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--page-size');
    expect(restoreSection).toContain('savestate restore --page-size 5');
    expect(restoreBlock).toContain(".option('--page-size <n>'");
    expect(restoreBlock).toContain('before applying --limit or --page-size');
    expect(restore).toContain('export function resolveRestoreLimit');
  });

  it('documents restore --offset as a bounded non-negative integer', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreSection).toContain('--offset');
    expect(restoreSection).toContain('Must be a non-negative integer up to 1000');
    expect(restoreSection).toContain('savestate restore --offset 10 --limit 5');
    expect(restoreBlock).toContain(".option('--offset <n>'");
    expect(restore).toContain('export function parseRestoreOffset');
  });

  it('keeps restore CLI help aligned with its documented date and pagination bounds', () => {
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreBlock).toContain("ISO 8601 date");
    expect(restoreBlock).toContain("positive integer up to 1000");
    expect(restoreBlock).toContain("before applying --limit");
  });

  it('registers --json on savestate restore', () => {
    const restoreBlock = cli.slice(cli.indexOf("command('restore [snapshot-id]')"), cli.indexOf("command('list')"));
    expect(restoreBlock).toContain(".option('--json'");
  });

  it('documents restore --json', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('--json');
    expect(restoreSection).toContain('found: true');
    expect(restoreSection).toContain('Decrypts the archive');
    expect(restoreSection).toContain('savestate restore latest --json --dry-run');
  });

  it('documents restore --json when missing', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('--json');
    expect(restoreSection).toContain('scripting');
    expect(restoreSection).toContain('found, snapshotId, timestamp, platform, hasIdentity');
    expect(restoreSection).toContain('savestate restore latest --json');
    expect(restore).toContain('export function formatRestoreMissingJson');
  });

  it('documents restore --json when SaveState is not initialized', () => {
    const restoreSection = docs.slice(docs.indexOf('id="restore"'), docs.indexOf('id="list"'));
    expect(restoreSection).toContain('--json');
    expect(restoreSection).toContain('scripting');
    expect(restoreSection).toContain(
      'When SaveState is not initialized, emits a missing summary (found, snapshotId, timestamp, platform, hasIdentity',
    );
    expect(restoreSection).toContain('savestate restore latest --json');
    expect(restore).toContain('export function formatRestoreMissingJson');
    expect(restore).toContain('formatRestoreMissingJson(resolvedId)');
  });

  it('registers --json on savestate snapshot', () => {
    const snapshotBlock = cli.slice(cli.indexOf("command('snapshot')"), cli.indexOf("command('restore"));
    expect(snapshotBlock).toContain(".option('--json'");
  });

  it('documents snapshot --json', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--json');
    expect(snapshotSection).toContain('found: true');
    expect(snapshotSection).toContain('Encrypts the archive');
    expect(snapshotSection).toContain('savestate snapshot --json --full');
  });

  it('documents snapshot --limit as a bounded positive integer', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    const snapshotBlock = cli.slice(cli.indexOf("command('snapshot')"), cli.indexOf("command('restore"));
    expect(snapshotSection).toContain('--limit');
    expect(snapshotSection).toContain('Must be a positive integer up to 1000');
    expect(snapshotSection).toContain('savestate snapshot --limit 5');
    expect(snapshotBlock).toContain(".option('--limit <n>'");
    expect(snapshot).toContain('export function parseSnapshotLimit');
  });

  it('documents snapshot --page-size as the readable limit alias', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    const snapshotBlock = cli.slice(cli.indexOf("command('snapshot')"), cli.indexOf("command('restore"));
    expect(snapshotSection).toContain('--page-size');
    expect(snapshotSection).toContain('savestate snapshot --page-size 5');
    expect(snapshotBlock).toContain(".option('--page-size <n>', 'Readable alias for --limit')");
    expect(snapshot).toContain('export function resolveSnapshotLimit');
  });

  it('documents snapshot JSON pagination restrictions', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('Cannot be combined with <code>--limit</code>, <code>--page-size</code>, or <code>--offset</code>');
    expect(snapshot).toContain('export function validateSnapshotOutputOptions');
  });

  it('documents snapshot --offset as a bounded non-negative integer', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    const snapshotBlock = cli.slice(cli.indexOf("command('snapshot')"), cli.indexOf("command('restore"));
    expect(snapshotSection).toContain('--offset');
    expect(snapshotSection).toContain('Must be a non-negative integer up to 1000');
    expect(snapshotSection).toContain('savestate snapshot --offset 10 --limit 5');
    expect(snapshotBlock).toContain(".option('--offset <n>'");
    expect(snapshot).toContain('export function parseSnapshotOffset');
  });

  it('documents snapshot --adapter as a known adapter', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--adapter');
    expect(snapshotSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(snapshot).toContain('export function parseSnapshotAdapter');
  });

  it('documents snapshot --json when missing', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--json');
    expect(snapshotSection).toContain('scripting');
    expect(snapshotSection).toContain('found, adapter, snapshotId, timestamp, platform');
    expect(snapshotSection).toContain('savestate snapshot --json');
    expect(snapshot).toContain('export function formatSnapshotMissingJson');
  });

  it('documents snapshot --json when SaveState is not initialized', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--json');
    expect(snapshotSection).toContain('scripting');
    expect(snapshotSection).toContain(
      'When SaveState is not initialized, emits a missing summary (found, adapter, snapshotId, timestamp, platform',
    );
    expect(snapshotSection).toContain('savestate snapshot --json --full');
    expect(snapshot).toContain('export function formatSnapshotMissingJson');
    expect(snapshot).toContain("formatSnapshotMissingJson(adapterId ?? '')");
  });

  it('documents snapshot --label as a single snapshot label', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--label');
    expect(snapshotSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(snapshot).toContain('export function parseSnapshotLabel');
  });

  it('documents snapshot --tags as one or more non-empty snapshot tags', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--tags');
    expect(snapshotSection).toContain('Must be one or more non-empty snapshot tags (comma-separated)');
    expect(snapshot).toContain('export function parseSnapshotTags');
  });

  it('documents snapshot --schedule as a duration up to 7 days', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--schedule');
    expect(snapshotSection).toContain('Must be a duration like <code>1h</code>, <code>6h</code>, <code>12h</code>, or <code>1d</code> up to 7 days');
    expect(snapshot).toContain('export function parseSnapshotSchedule');
  });

  it('documents snapshot --tag and --meta state entries', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--tag');
    expect(snapshotSection).toContain('--meta');
    expect(snapshotSection).toContain('type:key=value');
    expect(snapshotSection).toContain('key=value');
    expect(snapshotSection).toContain('decision');
    expect(snapshotSection).toContain('preference');
    expect(snapshotSection).toContain('error');
    expect(snapshotSection).toContain('api_response');
    expect(snapshotSection).toContain('custom');
    expect(snapshotSection).toContain('decision:api_provider=openai');
    expect(cli).toContain('--tag <entry...>');
    expect(cli).toContain('--meta <entry...>');
  });

  it('documents snapshot --tag as type:key=value with a known type', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--tag');
    expect(snapshotSection).toContain('Must be type:key=value with type one of: decision, preference, error, api_response, custom');
    expect(snapshot).toContain('export function parseSnapshotTag');
  });

  it('documents snapshot --meta as key=value with a non-empty key and value', () => {
    const snapshotSection = docs.slice(docs.indexOf('id="snapshot"'), docs.indexOf('id="restore"'));
    expect(snapshotSection).toContain('--meta');
    expect(snapshotSection).toContain('Must be key=value with a non-empty key and value');
    expect(snapshot).toContain('export function parseSnapshotMeta');
  });

  it('registers --json on savestate search', () => {
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchBlock).toContain(".option('--json'");
  });

  it('explains search pagination defaults in the CLI help', () => {
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchBlock).toContain("Maximum results (default: 20; positive integer up to 1000)");
    expect(searchBlock).toContain("1-based page number (requires --limit or --page-size; use instead of --offset)");
    expect(searchBlock).toContain("Output paginated JSON with navigation metadata (implies --json)");
  });

  it('documents search --until as an ISO 8601 date', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--until');
    expect(searchSection).toContain('Must be an ISO 8601 date');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --until 2026-04-01',
    );
    expect(searchBlock).toContain(".option('--until <date>'");
    expect(search).toContain('export function parseSearchUntil');
  });

  it('describes inclusive search date boundaries in CLI help', () => {
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchBlock).toContain('on or after this date (ISO 8601)');
    expect(searchBlock).toContain('on or before this date (date-only values include the full UTC day)');
  });

  it('documents search --type, --limit, --snapshot, and --json', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('--type');
    expect(searchSection).toContain('--limit');
    expect(searchSection).toContain('--snapshot');
    expect(searchSection).toContain('--json');
    expect(searchSection).toContain('<code>--json-summary</code>, <code>--summary</code>');
    expect(searchSection).toContain('memory');
    expect(searchSection).toContain('conversation');
    expect(searchSection).toContain('identity');
    expect(searchSection).toContain('knowledge');
    expect(searchSection).toContain('20');
    expect(searchSection).toContain('savestate init');
  });

  it('documents the search summary maximum offset', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('<code>maxOffset</code> (1000)');
  });

  it('documents search --exclude as known search types', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--exclude');
    expect(searchSection).toContain('Must be one or more of: memory, conversation, identity, knowledge');
    expect(searchSection).toContain('savestate search <span class="code-string">"cocktail recommendations"</span> --exclude conversation');
    expect(searchBlock).toContain(".option('--exclude <types>'");
    expect(search).toContain('export function parseSearchExclude');
  });

  it('documents search --since as an ISO 8601 date', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--since');
    expect(searchSection).toContain('Must be an ISO 8601 date');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --since 2026-04-01',
    );
    expect(searchBlock).toContain(".option('--since <date>'");
    expect(search).toContain('export function parseSearchSince');
  });

  it('documents search --json when missing', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('--json');
    expect(searchSection).toContain('scripting');
    expect(searchSection).toContain('found, query, snapshot, count');
    expect(searchSection).toContain('--snapshot missing --json');
    expect(search).toContain('export function formatSearchMissingJson');
  });

  it('documents search --json when SaveState is not initialized', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('--json');
    expect(searchSection).toContain('scripting');
    expect(searchSection).toContain(
      'When SaveState is not initialized, emits a missing summary (found, query, snapshot, count',
    );
    expect(searchSection).toContain('savestate search');
    expect(search).toContain('export function formatSearchMissingJson');
    expect(search).toContain("formatSearchMissingJson(query, snapshotId ?? '')");
  });

  it('documents search --limit as a bounded positive integer', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('--limit');
    expect(searchSection).toContain('positive integer up to 1000');
    expect(search).toContain('export function parseSearchLimit');
  });

  it('documents search --page as one-based page navigation', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('<code>--page &lt;n&gt;</code>');
    expect(searchSection).toContain('one-based result page');
    expect(searchSection).toContain('savestate search <span class="code-string">"cocktail recommendations"</span> --page 3 --page-size 5');
    expect(searchBlock).toContain(".option('--page <n>'");
    expect(search).toContain('export function parseSearchPage');
  });

  it('documents search --offset as a bounded non-negative integer', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--offset');
    expect(searchSection).toContain('Must be a non-negative integer up to 1000');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --offset 10 --limit 5',
    );
    expect(searchBlock).toContain(".option('--offset <n>'");
    expect(search).toContain('export function parseSearchOffset');
  });

  it('keeps the README search help free of duplicate page flags', () => {
    const searchSection = readme.slice(readme.indexOf('savestate search <query>'), readme.indexOf('Search results are ranked consistently'));
    expect(searchSection.match(/--page <n>/g)).toHaveLength(1);
    expect(searchSection).toContain('--page-size <n>                    Readable alias for --limit');
    expect(readme).toContain('savestate search "cocktail recommendations" --page 2 --page-size 10 --json-summary');
  });

  it('documents search --json-summary recovery metadata', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('--json-summary');
    expect(searchSection).toContain('<code>page</code>');
    expect(searchSection).toContain('<code>pageSize</code>');
    expect(searchSection).toContain('<code>totalPages</code>');
    expect(searchSection).toContain('<code>lastPageOffset</code>');
    expect(searchSection).toContain('<code>isLastPage</code>');
    expect(searchSection).toContain('<code>nextPage</code>');
    expect(searchSection).toContain('<code>previousPage</code>');
    expect(searchSection).toContain('<code>suggestedOffset</code>');
    expect(searchSection).toContain('nearest earlier page to retry');
    expect(searchSection).toContain('any empty later page');
    expect(searchSection).toContain('including a missing snapshot or uninitialized state');
    expect(search).toContain('formatSearchResultsSummaryJson');
  });

  it('documents the search summary short alias with a copy-paste example', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('Concise scriptable summary (short alias)');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --summary --limit 20',
    );
  });

  it('documents search --adapter as a known adapter', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--adapter');
    expect(searchSection).toContain('matching is case-insensitive');
    expect(searchSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(searchSection).toContain('--adapter chatgpt');
    expect(searchBlock).toContain(".option('--adapter <id>'");
    expect(search).toContain('export function parseSearchAdapter');
  });

  it('documents search --tag as a single snapshot tag', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--tag');
    expect(searchSection).toContain('matching is case-insensitive and trims legacy surrounding whitespace');
    expect(searchSection).toContain('filter output is normalized to lowercase');
    expect(searchSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --tag work',
    );
    expect(searchBlock).toContain(".option('--tag <tag>'");
    expect(search).toContain('export function parseSearchTag');
  });

  it('documents search --label as a single snapshot label', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    const searchBlock = cli.slice(cli.indexOf("command('search <query>')"), cli.indexOf("command('login')"));
    expect(searchSection).toContain('--label');
    expect(searchSection).toContain('matching is case-insensitive and trims legacy surrounding whitespace');
    expect(searchSection).toContain('filter output is normalized to lowercase');
    expect(searchSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(searchSection).toContain(
      'savestate search <span class="code-string">"cocktail recommendations"</span> --label backup',
    );
    expect(searchBlock).toContain(".option('--label <label>'");
    expect(search).toContain('export function parseSearchLabel');
  });

  it('documents search query as non-empty', () => {
    const searchSection = docs.slice(docs.indexOf('id="search"'), docs.indexOf('id="config"'));
    expect(searchSection).toContain('&lt;query&gt;');
    expect(searchSection).toContain('Must be a non-empty query');
    expect(search).toContain('export function parseSearchQuery');
  });

  it('registers --json on savestate config', () => {
    const configBlock = cli.slice(cli.indexOf("command('config')"), cli.indexOf("command('adapters')"));
    expect(configBlock).toContain(".option('--json'");
  });

  it('documents config --json', () => {
    const configSection = docs.slice(docs.indexOf('id="config"'), docs.indexOf('id="adapters"'));
    expect(configSection).toContain('--json');
    expect(configSection).toContain('scripting');
    expect(configSection).toContain('savestate config --json');
  });

  it('documents config --set as a non-empty key=value pair', () => {
    const configSection = docs.slice(docs.indexOf('id="config"'), docs.indexOf('id="adapters"'));
    expect(configSection).toContain('--set');
    expect(configSection).toContain('Must be a non-empty key=value pair');
    expect(configSource).toContain('export function parseConfigSet');
  });

  it('documents config --json when missing', () => {
    const configSection = docs.slice(docs.indexOf('id="config"'), docs.indexOf('id="adapters"'));
    expect(configSection).toContain('--json');
    expect(configSection).toContain('scripting');
    expect(configSection).toContain('found, version, storage, defaultAdapter');
    expect(configSection).toContain('savestate config --json');
    expect(configSource).toContain('export function formatConfigMissingJson');
  });

  it('documents config --limit as a bounded positive integer', () => {
    const configSection = docs.slice(docs.indexOf('id="config"'), docs.indexOf('id="adapters"'));
    const configBlock = cli.slice(cli.indexOf("command('config')"), cli.indexOf("command('adapters')"));
    expect(configSection).toContain('--limit');
    expect(configSection).toContain('Must be a positive integer up to 1000');
    expect(configSection).toContain('savestate config --limit 5');
    expect(configBlock).toContain(".option('--limit <n>'");
    expect(configSource).toContain('export function parseConfigLimit');
  });

  it('documents config --offset as a bounded non-negative integer', () => {
    const configSection = docs.slice(docs.indexOf('id="config"'), docs.indexOf('id="adapters"'));
    const configBlock = cli.slice(cli.indexOf("command('config')"), cli.indexOf("command('adapters')"));
    expect(configSection).toContain('--offset');
    expect(configSection).toContain('Must be a non-negative integer up to 1000');
    expect(configSection).toContain('savestate config --offset 10 --limit 5');
    expect(configBlock).toContain(".option('--offset <n>'");
    expect(configSource).toContain('export function parseConfigOffset');
  });

  it('registers --json on savestate adapters', () => {
    const adaptersBlock = cli.slice(cli.indexOf("command('adapters')"), cli.indexOf("command('antibodies"));
    expect(adaptersBlock).toContain(".option('--json'");
    expect(adaptersBlock).toContain(".option('--json-summary, --summary'");
  });

  it('documents adapters --limit as a bounded positive integer', () => {
    const adaptersSection = docs.slice(docs.indexOf('id="adapters"'), docs.indexOf('id="export"'));
    const adaptersBlock = cli.slice(cli.indexOf("command('adapters')"), cli.indexOf("command('antibodies"));
    expect(adaptersSection).toContain('--limit');
    expect(adaptersSection).toContain('Must be a positive integer up to 1000');
    expect(adaptersSection).toContain('savestate adapters --limit 5');
    expect(adaptersBlock).toContain(".option('--limit <n>'");
    expect(adaptersBlock).toContain(".option('--page-size <n>'");
    expect(adapters).toContain('export function parseAdaptersLimit');
  });

  it('accepts adapters --page-size as a readable limit alias', () => {
    const adaptersBlock = cli.slice(cli.indexOf("command('adapters')"), cli.indexOf("command('antibodies"));
    expect(adaptersBlock).toContain(".option('--page-size <n>'");
  });

  it('documents adapters --offset as a bounded non-negative integer', () => {
    const adaptersSection = docs.slice(docs.indexOf('id="adapters"'), docs.indexOf('id="export"'));
    const adaptersBlock = cli.slice(cli.indexOf("command('adapters')"), cli.indexOf("command('antibodies"));
    expect(adaptersSection).toContain('--offset');
    expect(adaptersSection).toContain('Must be a non-negative integer up to 1000');
    expect(adaptersSection).toContain('savestate adapters --offset 10 --limit 5');
    expect(adaptersBlock).toContain(".option('--offset <n>'");
    expect(adapters).toContain('export function parseAdaptersOffset');
  });

  it('documents adapters --platform filtering', () => {
    const adaptersSection = docs.slice(docs.indexOf('id="adapters"'), docs.indexOf('id="export"'));
    const adaptersBlock = cli.slice(cli.indexOf("command('adapters')"), cli.indexOf("command('antibodies"));
    expect(adaptersSection).toContain('--platform &lt;id&gt;');
    expect(adaptersSection).toContain('Matching is case-insensitive and ignores surrounding whitespace');
    expect(adaptersSection).toContain('one non-empty platform ID with no spaces or commas');
    expect(adaptersSection).toContain('savestate adapters --platform claude-code');
    expect(adaptersBlock).toContain(".option('--platform <id>'");
  });

  it('lists savestate adapters in the command overview', () => {
    expect(docs).toContain('id="adapters"');
    expect(docs).toContain('savestate adapters');
  });

  it('documents adapters --json', () => {
    const adaptersSection = docs.slice(docs.indexOf('id="adapters"'), docs.indexOf('id="export"'));
    expect(adaptersSection).toContain('--json');
    expect(adaptersSection).toContain('scripting');
    expect(adaptersSection).toContain('/docs/adapters.html');
  });

  it('documents adapters --json when missing', () => {
    const adaptersSection = docs.slice(docs.indexOf('id="adapters"'), docs.indexOf('id="export"'));
    expect(adaptersSection).toContain('--json');
    expect(adaptersSection).toContain('scripting');
    expect(adaptersSection).toContain('found, total');
    expect(adaptersSection).toContain('savestate adapters --json');
    expect(adapters).toContain('export function formatAdaptersMissingJson');
  });

  it('registers --json on savestate diff', () => {
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffBlock).toContain(".option('--json'");
  });

  it('documents diff --adapter as a known adapter', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--adapter');
    expect(diffSection).toContain(
      'Must be one of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --adapter chatgpt');
    expect(diffBlock).toContain(".option('--adapter <id>'");
    expect(diff).toContain('export function parseDiffAdapter');
  });

  it('documents diff --exclude as known adapters', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--exclude');
    expect(diffSection).toContain(
      'Must be one or more of: clawdbot, claude-code, claude-web, openai-assistants, chatgpt, gemini, cursor, windsurf',
    );
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --exclude chatgpt');
    expect(diffBlock).toContain(".option('--exclude <ids>'");
    expect(diff).toContain('export function parseDiffExclude');
  });

  it('documents diff --since as an ISO 8601 date', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--since');
    expect(diffSection).toContain('Must be an ISO 8601 date');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --since 2026-04-01');
    expect(diffBlock).toContain(".option('--since <date>'");
    expect(diff).toContain('export function parseDiffSince');
  });

  it('documents diff --tag as a single snapshot tag', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--tag');
    expect(diffSection).toContain('Must be a single non-empty snapshot tag (no commas)');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --tag work');
    expect(diffBlock).toContain(".option('--tag <tag>'");
    expect(diff).toContain('export function parseDiffTag');
  });

  it('documents diff --label as a single snapshot label', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--label');
    expect(diffSection).toContain('Must be a single non-empty snapshot label (no commas)');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --label backup');
    expect(diffBlock).toContain(".option('--label <label>'");
    expect(diff).toContain('export function parseDiffLabel');
  });

  it('documents diff --until as an ISO 8601 date', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--until');
    expect(diffSection).toContain('Must be an ISO 8601 date');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --until 2026-06-01');
    expect(diffBlock).toContain(".option('--until <date>'");
    expect(diff).toContain('export function parseDiffUntil');
  });

  it('documents diff --limit as a bounded snapshot count', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--limit');
    expect(diffSection).toContain('Must be a positive integer up to 1000');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --limit 2');
    expect(diffBlock).toContain(".option('--limit <n>'");
    expect(diff).toContain('export function parseDiffLimit');
  });

  it('documents diff --page-size as the readable limit alias', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--page-size');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --page-size 2');
    expect(diffBlock).toContain(".option('--page-size <n>'");
    expect(diff).toContain('resolveDiffLimit(options?.limit, options?.pageSize)');
  });

  it('documents diff --offset as a bounded non-negative integer', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    const diffBlock = cli.slice(cli.indexOf("command('diff <a> <b>')"), cli.indexOf("command('config')"));
    expect(diffSection).toContain('--offset');
    expect(diffSection).toContain('Must be a non-negative integer up to 1000');
    expect(diffSection).toContain('savestate diff latest ss-2026-01-25 --offset 10 --limit 5');
    expect(diffBlock).toContain(".option('--offset <n>'");
    expect(diff).toContain('export function parseDiffOffset');
  });

  it('lists savestate diff in the command overview', () => {
    expect(docs).toContain('id="diff"');
    expect(docs).toContain('savestate diff');
  });

  it('documents diff --json and that it decrypts both archives', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    expect(diffSection).toContain('--json');
    expect(diffSection).toContain('identity');
    expect(diffSection).toContain('savestate init');
    expect(diffSection).toContain('passphrase');
    expect(diffSection).toContain('Decrypts both archives');
  });

  it('documents diff snapshot ids as single snapshot ids', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    expect(diffSection).toContain('&lt;snapshot-a&gt;');
    expect(diffSection).toContain('&lt;snapshot-b&gt;');
    expect(diffSection).toContain('Must be a single non-empty snapshot id');
    expect(diff).toContain('export function parseDiffId');
  });

  it('documents diff --json', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    expect(diffSection).toContain('--json');
    expect(diffSection).toContain('scripting');
    expect(diffSection).toContain('savestate diff ss-2026-01-25 ss-2026-01-27 --json');
  });

  it('documents diff --json when missing', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    expect(diffSection).toContain('--json');
    expect(diffSection).toContain('scripting');
    expect(diffSection).toContain('found, snapshotA, snapshotB, hasChanges');
    expect(diffSection).toContain('savestate diff ss-2026-01-25 ss-2026-01-27 --json');
    expect(diff).toContain('export function formatDiffMissingJson');
  });

  it('documents diff --json when SaveState is not initialized', () => {
    const diffSection = docs.slice(docs.indexOf('id="diff"'), docs.indexOf('id="search"'));
    expect(diffSection).toContain('--json');
    expect(diffSection).toContain('scripting');
    expect(diffSection).toContain(
      'When SaveState is not initialized, emits a missing summary (found, snapshotA, snapshotB, hasChanges',
    );
    expect(diffSection).toContain('savestate diff ss-2026-01-25 ss-2026-01-27 --json');
    expect(diff).toContain('export function formatDiffMissingJson');
    expect(diff).toContain('formatDiffMissingJson(snapshotA, snapshotB)');
  });

  it('documents receipt verification filters and byte totals', () => {
    const receiptsSection = readme.slice(readme.indexOf('savestate receipts'), readme.indexOf('`savestate list --json`'));
    expect(receiptsSection).toContain('--verified');
    expect(receiptsSection).toContain('--unverified');
    expect(receiptsSection).toContain('shownBytes');
    expect(receiptsSection).toContain('totalBytes');
    expect(receiptsSection).toContain('--receipt-id');
  });

  it('keeps receipt CLI help aligned with its pagination bounds', () => {
    const receiptsBlock = cli.slice(cli.indexOf("command('receipts')"), cli.indexOf("command('stats')"));
    expect(receiptsBlock).toContain('positive integer up to 1000');
    expect(receiptsBlock).toContain('non-negative integer');
    expect(receiptsBlock).toContain('1-based receipt page');
    expect(receiptsBlock).toContain('use with --limit or --page-size; instead of --offset');
    expect(receiptsBlock).toContain('ISO 8601 date');
    expect(receiptsBlock).toContain('--receipt-id');
  });

  it('documents the receipts command in the public CLI reference', () => {
    const receiptsSection = docs.slice(docs.indexOf('id="receipts"'), docs.indexOf('id="stats"'));
    expect(docs).toContain('<span class="code-cmd">receipts</span>');
    expect(receiptsSection).toContain('<code>--receipt-id &lt;id&gt;</code>');
    expect(receiptsSection).toContain('<code>emptyReason: "receipt"</code>');
    expect(receiptsSection).toContain('<code>initialized: false</code>');
    expect(receiptsSection).toContain('suggestedOffset');
  });

  it('documents the worktrail command in the public CLI reference', () => {
    const worktrailSection = docs.slice(docs.indexOf('id="worktrail"'), docs.indexOf('id="stats"'));
    expect(docs).toContain('<span class="code-cmd">worktrail</span>');
    expect(worktrailSection).toContain('<code>--changed-since &lt;ref&gt;</code>');
    expect(worktrailSection).toContain('<code>contentIncluded: false</code>');
    expect(worktrailSection).toContain('savestate worktrail . --json-summary --limit 50');
  });
});
