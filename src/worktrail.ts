import { promises as fs } from 'node:fs';
import { basename, relative, resolve, sep } from 'node:path';

export const WORKTRAIL_KINDS = ['next', 'verify', 'why', 'depends'] as const;
export type WorktrailKind = (typeof WORKTRAIL_KINDS)[number];

export interface WorktrailTag {
  kind: WorktrailKind;
  text: string;
  file: string;
  line: number;
}

const TAG_PATTERN = /^\s*(?:\/\/|#|;|<!--|\/\*|\*)\s*@(why|next|depends|verify)\b\s+(.+?)\s*(?:-->|\*\/)?\s*$/i;
const KIND_PRIORITY: Record<WorktrailKind, number> = {
  next: 0,
  verify: 1,
  why: 2,
  depends: 3,
};
const IGNORED_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'coverage']);

/** Parse one comment line without treating prose or string literals as tags. */
export function parseWorktrailLine(line: string): { kind: WorktrailKind; text: string } | null {
  const match = TAG_PATTERN.exec(line);
  if (!match) return null;

  const kind = match[1].toLowerCase() as WorktrailKind;
  const text = match[2].replace(/\s*(?:-->|\*\/)\s*$/, '').trim();
  return text.length > 0 ? { kind, text } : null;
}

/** Keep handoff output stable: actionable tags first, then context tags by location. */
export function sortWorktrailTags(tags: readonly WorktrailTag[]): WorktrailTag[] {
  return [...tags].sort((left, right) =>
    KIND_PRIORITY[left.kind] - KIND_PRIORITY[right.kind]
    || left.file.localeCompare(right.file)
    || left.line - right.line,
  );
}

async function collectFiles(directory: string, files: string[]): Promise<void> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) {
        await collectFiles(resolve(directory, entry.name), files);
      }
      continue;
    }
    if (entry.isFile()) files.push(resolve(directory, entry.name));
  }
}

/** Harvest worktrail tags from text files below a repository path. */
export async function harvestWorktrailTags(rootPath: string): Promise<WorktrailTag[]> {
  const root = resolve(rootPath);
  const files: string[] = [];
  await collectFiles(root, files);

  const tags: WorktrailTag[] = [];
  for (const file of files) {
    const contents = await fs.readFile(file);
    if (contents.includes(0)) continue;

    const relativeFile = relative(root, file).split(sep).join('/');
    const lines = contents.toString('utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      const parsed = parseWorktrailLine(line);
      if (parsed) tags.push({ ...parsed, file: relativeFile, line: index + 1 });
    });
  }

  return sortWorktrailTags(tags);
}

export function formatWorktrailMarkdown(tags: readonly WorktrailTag[]): string {
  const lines = ['# SaveState worktrail', ''];
  if (tags.length === 0) {
    lines.push('No worktrail tags found.', '');
    return lines.join('\n');
  }

  for (const kind of WORKTRAIL_KINDS) {
    const matching = tags.filter((tag) => tag.kind === kind);
    if (matching.length === 0) continue;

    lines.push(`## @${kind}`, '');
    for (const tag of matching) {
      const checkbox = kind === 'next' || kind === 'verify' ? '[ ] ' : '';
      lines.push('- ' + checkbox + tag.text + ' — `' + tag.file + ':' + tag.line + '`');
    }
    lines.push('');
  }

  return lines.join('\n');
}

export interface WorktrailOutputOptions {
  json?: boolean;
  kind?: string;
  output?: string;
}

export function filterWorktrailTags(tags: readonly WorktrailTag[], kind?: string): WorktrailTag[] {
  if (kind === undefined) return [...tags];
  const normalized = kind.trim().toLowerCase();
  if (!(WORKTRAIL_KINDS as readonly string[]).includes(normalized)) {
    throw new Error(`Invalid --kind value "${kind}". Expected one of ${WORKTRAIL_KINDS.join(', ')}.`);
  }
  return tags.filter((tag) => tag.kind === normalized);
}

export async function worktrailCommand(
  pathArg: string | undefined,
  options: WorktrailOutputOptions,
): Promise<void> {
  const root = resolve(pathArg ?? process.cwd());
  const tags = filterWorktrailTags(await harvestWorktrailTags(root), options.kind);
  const output = options.json
    ? JSON.stringify(tags, null, 2)
    : formatWorktrailMarkdown(tags);

  if (options.output) {
    await fs.writeFile(resolve(options.output), `${output}\n`, 'utf8');
    return;
  }

  process.stdout.write(`${output}\n`);
}

export function formatWorktrailLocation(tag: WorktrailTag): string {
  return `${basename(tag.file)}:${tag.line}`;
}
