/**
 * savestate team — Team management commands (Team tier)
 *
 * Subcommands:
 *   savestate team status [--limit|--page-size] [--offset] Show your team membership
 *   savestate team members [--limit|--page-size] [--offset] [--json]  List team members
 *   savestate team invite <email> [--role R]  Invite a member by email
 *   savestate team audit [--since] [--until] [--limit|--page-size] [--offset] [--format] [--json] Stream the audit log
 */

import chalk from 'chalk';
import { loadConfig } from '../config.js';

const API_BASE = process.env.SAVESTATE_API_URL || 'https://savestate.dev/api';

const TEAM_INVITE_ROLES = ['admin', 'member', 'viewer'] as const;
type TeamInviteRole = (typeof TEAM_INVITE_ROLES)[number];
const TEAM_INVITE_ROLE_LIST = TEAM_INVITE_ROLES.join(', ');

/** Parse team invite --role without exiting the CLI process on bad input. */
export function parseTeamInviteRole(value: string | undefined): TeamInviteRole {
  if (value === undefined) return 'member';

  const normalized = value.trim().toLowerCase();
  if ((TEAM_INVITE_ROLES as readonly string[]).includes(normalized)) {
    return normalized as TeamInviteRole;
  }

  throw new Error(
    `Invalid --role value "${value}". Expected one of: ${TEAM_INVITE_ROLE_LIST}.`,
  );
}

/** Parse team invite email without sending a blank or comma-separated address. */
export function parseTeamInviteEmail(value: string | undefined): string {
  if (value === undefined) {
    throw new Error(
      'Invalid email. Expected a single non-empty email address.',
    );
  }

  const email = value.trim();
  const atIndex = email.indexOf('@');
  if (
    email.length === 0 ||
    email.includes(',') ||
    /\s/.test(email) ||
    atIndex <= 0 ||
    atIndex === email.length - 1 ||
    email.indexOf('@', atIndex + 1) !== -1
  ) {
    throw new Error(
      `Invalid email "${value}". Expected a single non-empty email address.`,
    );
  }

  return email;
}

const TEAM_AUDIT_FORMATS = ['csv', 'json'] as const;
type TeamAuditFormat = (typeof TEAM_AUDIT_FORMATS)[number];
const TEAM_AUDIT_FORMAT_LIST = TEAM_AUDIT_FORMATS.join(', ');

/** Parse team audit --format without exiting the CLI process on bad input. */
export function parseTeamAuditFormat(value: string | undefined): TeamAuditFormat {
  if (value === undefined) return 'json';

  const normalized = value.trim().toLowerCase();
  if ((TEAM_AUDIT_FORMATS as readonly string[]).includes(normalized)) {
    return normalized as TeamAuditFormat;
  }

  throw new Error(
    `Invalid --format value "${value}". Expected one of: ${TEAM_AUDIT_FORMAT_LIST}.`,
  );
}

/** Parse team audit --since without sending a bad date to the API. */
export function parseTeamAuditSince(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --since value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return value;
}

/** Parse team audit --until without sending a bad date to the API. */
export function parseTeamAuditUntil(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) {
    throw new Error(
      `Invalid --until value "${value}". Expected an ISO 8601 date.`,
    );
  }
  return value;
}

const MAX_TEAM_MEMBERS_LIMIT = 1000;

type TeamLimitOptions = { limit?: string; pageSize?: string };

/** Resolve the readable page-size alias without silently choosing between limits. */
function resolveTeamLimit(
  options: TeamLimitOptions,
  parseLimit: (value: string | undefined, flagName?: string) => number | undefined,
): number | undefined {
  if (options.limit !== undefined && options.pageSize !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one limit option.');
  }
  return parseLimit(options.pageSize ?? options.limit, options.pageSize !== undefined ? '--page-size' : '--limit');
}

/** Parse team members --limit without turning user input errors into an empty roster. */
export function parseTeamMembersLimit(value: string | undefined, flagName = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TEAM_MEMBERS_LIMIT) {
    throw new Error(
      `Invalid ${flagName} value "${value}". Expected a positive integer up to ${MAX_TEAM_MEMBERS_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N team members when --limit is set. */
export function selectTeamMembers<T>(members: T[], limit?: number): T[] {
  if (limit === undefined) return members;
  return members.slice(0, limit);
}

const MAX_TEAM_MEMBERS_OFFSET = 1000;

/** Parse team members --offset without turning user input errors into an empty roster. */
export function parseTeamMembersOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TEAM_MEMBERS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TEAM_MEMBERS_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N team members when --offset is set. */
export function selectTeamMembersOffsetEntries<T>(members: T[], offset?: number): T[] {
  if (offset === undefined) return members;
  return members.slice(offset);
}

/** Apply team members --offset then --limit. */
export function applyTeamMembersFilters<T>(
  members: T[],
  options: { offset?: string } & TeamLimitOptions,
): T[] {
  return selectTeamMembers(
    selectTeamMembersOffsetEntries(members, parseTeamMembersOffset(options.offset)),
    resolveTeamLimit(options, parseTeamMembersLimit),
  );
}

/** Validate team members pagination before making the API request. */
export function validateTeamMembersOptions(options: { offset?: string } & TeamLimitOptions): void {
  parseTeamMembersOffset(options.offset);
  resolveTeamLimit(options, parseTeamMembersLimit);
}

const MAX_TEAM_AUDIT_LIMIT = 1000;

/** Parse team audit --limit without treating invalid counts as an unbounded audit log. */
export function parseTeamAuditLimit(value: string | undefined, flagName = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TEAM_AUDIT_LIMIT) {
    throw new Error(
      `Invalid ${flagName} value "${value}". Expected a positive integer up to ${MAX_TEAM_AUDIT_LIMIT}.`,
    );
  }
  return limit;
}

/** Cap team audit entries after --since/--until without dropping the rest of the payload. */
export function applyTeamAuditLimit<T>(entries: T[], limit: number | undefined): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

const MAX_TEAM_AUDIT_OFFSET = 1000;

/** Parse team audit --offset without turning user input errors into an empty audit log. */
export function parseTeamAuditOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TEAM_AUDIT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TEAM_AUDIT_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N team audit entries when --offset is set. */
export function selectTeamAuditOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply team audit --offset then --limit. */
export function applyTeamAuditFilters<T>(
  entries: T[],
  options: { offset?: string } & TeamLimitOptions,
): T[] {
  return applyTeamAuditLimit(
    selectTeamAuditOffsetEntries(entries, parseTeamAuditOffset(options.offset)),
    resolveTeamLimit(options, parseTeamAuditLimit),
  );
}

/**
 * Apply the team audit page to CSV output while preserving the header.
 *
 * The API intentionally returns CSV as a single-shot export, so pagination
 * has to happen after the response arrives. Record boundaries are detected
 * without splitting newlines inside quoted fields.
 */
export function paginateTeamAuditCsv(
  csv: string,
  offset = 0,
  limit?: number,
): string {
  if (offset === 0 && limit === undefined) return csv;

  const records = splitCsvRecords(csv);
  if (records.length <= 1) return csv;

  const end = limit === undefined ? undefined : offset + limit;
  return [records[0], ...records.slice(1).slice(offset, end)].join('\n');
}

function splitCsvRecords(csv: string): string[] {
  const records: string[] = [];
  let start = 0;
  let inQuotes = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (inQuotes && csv[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && character === '\n') {
      const recordEnd = index > start && csv[index - 1] === '\r' ? index - 1 : index;
      records.push(csv.slice(start, recordEnd));
      start = index + 1;
    }
  }

  if (start < csv.length) records.push(csv.slice(start));
  return records;
}

const MAX_TEAM_STATUS_LIMIT = 1000;

/** Parse team status --limit without turning user input errors into an empty status. */
export function parseTeamStatusLimit(value: string | undefined, flagName = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TEAM_STATUS_LIMIT) {
    throw new Error(
      `Invalid ${flagName} value "${value}". Expected a positive integer up to ${MAX_TEAM_STATUS_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N team status field rows when --limit is set. */
export function selectTeamStatusEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

const MAX_TEAM_STATUS_OFFSET = 1000;

/** Parse team status --offset without turning user input errors into an empty status. */
export function parseTeamStatusOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TEAM_STATUS_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_TEAM_STATUS_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N team status field rows when --offset is set. */
export function selectTeamStatusOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply team status --offset then --limit. */
export function applyTeamStatusFilters<T>(
  entries: T[],
  options: { offset?: string } & TeamLimitOptions,
): T[] {
  return selectTeamStatusEntries(
    selectTeamStatusOffsetEntries(entries, parseTeamStatusOffset(options.offset)),
    resolveTeamLimit(options, parseTeamStatusLimit),
  );
}

/** Validate team status pagination before making the API request. */
export function validateTeamStatusOptions(options: { offset?: string } & TeamLimitOptions): void {
  parseTeamStatusOffset(options.offset);
  resolveTeamLimit(options, parseTeamStatusLimit);
}

const MAX_TEAM_INVITE_LIMIT = 1000;

/** Parse team invite --limit without turning user input errors into an empty invite. */
export function parseTeamInviteLimit(value: string | undefined, flagName = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid ${flagName} value "${value}". Expected a positive integer up to ${MAX_TEAM_INVITE_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TEAM_INVITE_LIMIT) {
    throw new Error(
      `Invalid ${flagName} value "${value}". Expected a positive integer up to ${MAX_TEAM_INVITE_LIMIT}.`,
    );
  }
  return limit;
}

/** Keep the first N invite status field rows when --limit is set. */
export function selectTeamInviteEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

const TEAM_SUBCOMMANDS = ['status', 'members', 'invite', 'audit'] as const;
export type TeamSubcommand = (typeof TEAM_SUBCOMMANDS)[number];
const TEAM_SUBCOMMAND_LIST = TEAM_SUBCOMMANDS.join(', ');

/** Parse team subcommand without treating blank or comma-separated values as an action. */
export function parseTeamSubcommand(value: string | undefined): TeamSubcommand {
  if (value === undefined) {
    throw new Error(
      `Invalid subcommand. Expected a single non-empty team subcommand (${TEAM_SUBCOMMAND_LIST}).`,
    );
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.includes(',') || /\s/.test(trimmed)) {
    throw new Error(
      `Invalid subcommand "${value}". Expected a single non-empty team subcommand (${TEAM_SUBCOMMAND_LIST}).`,
    );
  }

  const subcommand = trimmed.toLowerCase();
  if ((TEAM_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    return subcommand as TeamSubcommand;
  }

  throw new Error(
    `Invalid subcommand "${value}". Expected a single non-empty team subcommand (${TEAM_SUBCOMMAND_LIST}).`,
  );
}

export interface TeamCommandOptions {
  role?: string;
  name?: string;
  since?: string;
  until?: string;
  limit?: string;
  pageSize?: string;
  offset?: string;
  format?: string;
  json?: boolean;
}

export interface TeamStatusJson {
  id: string;
  name: string;
  role: string;
  createdAt: string;
}

export function formatTeamStatusJson(status: TeamStatusJson): string {
  return JSON.stringify(
    {
      id: status.id,
      name: status.name,
      role: status.role,
      createdAt: status.createdAt,
    },
    null,
    2,
  );
}

export interface TeamStatusMissingJson {
  found: false;
  id: null;
  name: null;
  role: null;
}

export function formatTeamStatusMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      id: null,
      name: null,
      role: null,
    },
    null,
    2,
  );
}

export interface TeamMemberJson {
  email: string;
  role: string;
  acceptedAt: string | null;
  invitedAt: string;
}

export interface TeamMembersJson {
  name: string;
  members: TeamMemberJson[];
}

export function formatTeamMembersJson(result: TeamMembersJson): string {
  return JSON.stringify(
    {
      name: result.name,
      members: result.members.map((member) => ({
        email: member.email,
        role: member.role,
        acceptedAt: member.acceptedAt,
        invitedAt: member.invitedAt,
      })),
    },
    null,
    2,
  );
}

export interface TeamMembersMissingJson {
  found: false;
  name: null;
  total: 0;
  shown: 0;
}

export function formatTeamMembersMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      name: null,
      total: 0,
      shown: 0,
    },
    null,
    2,
  );
}

export interface TeamInviteJson {
  email: string;
  role: string;
  acceptedAt: string | null;
  invitedAt: string;
}

export function formatTeamInviteJson(invite: TeamInviteJson): string {
  return JSON.stringify(
    {
      email: invite.email,
      role: invite.role,
      acceptedAt: invite.acceptedAt,
      invitedAt: invite.invitedAt,
    },
    null,
    2,
  );
}

export interface TeamInviteMissingJson {
  found: false;
  email: null;
  role: null;
}

export function formatTeamInviteMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      email: null,
      role: null,
    },
    null,
    2,
  );
}

export interface TeamAuditEntryJson {
  id: string;
  action: string;
  actorAccountId: string | null;
  resourceType: string | null;
  resourceId: string | null;
  createdAt: string;
}

export interface TeamAuditJson {
  teamId: string;
  count: number;
  nextCursor: string | null;
  entries: TeamAuditEntryJson[];
}

export function formatTeamAuditJson(result: TeamAuditJson): string {
  return JSON.stringify(
    {
      teamId: result.teamId,
      count: result.count,
      nextCursor: result.nextCursor,
      entries: result.entries.map((entry) => ({
        id: entry.id,
        action: entry.action,
        actorAccountId: entry.actorAccountId,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        createdAt: entry.createdAt,
      })),
    },
    null,
    2,
  );
}

export interface TeamAuditMissingJson {
  found: false;
  teamId: null;
  count: 0;
  nextCursor: null;
}

export function formatTeamAuditMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      teamId: null,
      count: 0,
      nextCursor: null,
    },
    null,
    2,
  );
}

interface CallResult {
  ok: boolean;
  status: number;
  body: unknown;
  text?: string;
}

/**
 * Read the saved API key from the local config. Returns null if the user
 * hasn't run `savestate login`.
 */
export async function getApiKey(): Promise<string | null> {
  const config = await loadConfig();
  const ext = config as unknown as Record<string, unknown>;
  const key = ext.apiKey;
  return typeof key === 'string' && key.length > 0 ? key : null;
}

/**
 * Make an authenticated request against the SaveState API. Exposed for testing.
 */
export async function apiRequest(
  method: string,
  path: string,
  body?: unknown,
  acceptText = false,
): Promise<CallResult> {
  const apiKey = await getApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 0,
      body: { error: 'Not logged in. Run `savestate login` first.' },
    };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (acceptText) {
    const text = await res.text();
    return { ok: res.ok, status: res.status, body: null, text };
  }

  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

// ─── Subcommands ─────────────────────────────────────────────

export async function teamStatusCommand(options: TeamCommandOptions = {}): Promise<void> {
  const statusOptions = { offset: options.offset, limit: options.limit, pageSize: options.pageSize };
  validateTeamStatusOptions(statusOptions);
  const result = await apiRequest('GET', '/team');
  if (!result.ok) {
    if (options.json) {
      console.log(formatTeamStatusMissingJson());
      return;
    }
    return printError(result, 'Could not fetch team status');
  }

  const data = result.body as { team: { id: string; name: string; createdAt: string }; role: string };
  if (options.json) {
    console.log(
      formatTeamStatusJson({
        id: data.team.id,
        name: data.team.name,
        role: data.role,
        createdAt: data.team.createdAt,
      }),
    );
    return;
  }

  const rows = [
    `${chalk.bold('Team:    ')} ${data.team.name}`,
    `${chalk.dim('  ID:      ')} ${data.team.id}`,
    `${chalk.dim('  Role:    ')} ${chalk.cyan(data.role)}`,
    `${chalk.dim('  Created: ')} ${new Date(data.team.createdAt).toLocaleString()}`,
  ];
  console.log();
  for (const row of applyTeamStatusFilters(rows, statusOptions)) {
    console.log(row);
  }
  console.log();
}

export async function teamMembersCommand(options: TeamCommandOptions = {}): Promise<void> {
  validateTeamMembersOptions({ offset: options.offset, limit: options.limit, pageSize: options.pageSize });
  const result = await apiRequest('GET', '/team/members');
  if (!result.ok) {
    if (options.json) {
      console.log(formatTeamMembersMissingJson());
      return;
    }
    return printError(result, 'Could not fetch members');
  }

  const data = result.body as {
    team: { name: string };
    members: Array<{ email: string; role: string; acceptedAt: string | null; invitedAt: string }>;
  };
  const members = applyTeamMembersFilters(data.members, options);

  if (options.json) {
    console.log(
      formatTeamMembersJson({
        name: data.team.name,
        members: members.map((member) => ({
          email: member.email,
          role: member.role,
          acceptedAt: member.acceptedAt,
          invitedAt: member.invitedAt,
        })),
      }),
    );
    return;
  }

  console.log();
  console.log(chalk.bold(`Members of ${data.team.name}:`));
  console.log();
  console.log(chalk.dim('  EMAIL                          ROLE     STATUS'));
  console.log(chalk.dim('  ─────                          ────     ──────'));
  for (const m of members) {
    const status = m.acceptedAt ? chalk.green('active') : chalk.yellow('pending');
    console.log(`  ${pad(m.email, 30)} ${pad(m.role, 8)} ${status}`);
  }
  console.log();
}

export async function teamInviteCommand(rawEmail: string | undefined, options: TeamCommandOptions = {}): Promise<void> {
  const email = parseTeamInviteEmail(rawEmail);
  const role = parseTeamInviteRole(options.role);
  const limit = resolveTeamLimit(options, parseTeamInviteLimit);

  const result = await apiRequest('POST', '/team/members', { email, role });
  if (!result.ok) {
    if (options.json) {
      console.log(formatTeamInviteMissingJson());
      return;
    }
    return printError(result, 'Invite failed');
  }

  if (options.json) {
    const data = result.body as {
      member?: { email?: string; role?: string; acceptedAt?: string | null; invitedAt?: string };
    };
    console.log(
      formatTeamInviteJson({
        email: data.member?.email || email,
        role: data.member?.role || role,
        acceptedAt: data.member?.acceptedAt ?? null,
        invitedAt: data.member?.invitedAt || '',
      }),
    );
    return;
  }

  const rows = [
    chalk.green(`✓ Invited ${email} as ${role}`),
    chalk.dim('  An email has been sent. Status stays "pending" until they sign up.'),
  ];
  console.log();
  for (const row of selectTeamInviteEntries(rows, limit)) {
    console.log(row);
  }
  console.log();
}

export async function teamAuditCommand(options: TeamCommandOptions = {}): Promise<void> {
  const format = options.json ? 'json' : parseTeamAuditFormat(options.format);
  const since = parseTeamAuditSince(options.since);
  const until = parseTeamAuditUntil(options.until);
  const offset = parseTeamAuditOffset(options.offset);
  const limit = resolveTeamLimit(options, parseTeamAuditLimit);

  const teamRes = await apiRequest('GET', '/team');
  if (!teamRes.ok) {
    if (options.json) {
      console.log(formatTeamAuditMissingJson());
      return;
    }
    return printError(teamRes, 'Could not resolve team');
  }
  const teamId = (teamRes.body as { team: { id: string } }).team.id;

  const params = new URLSearchParams({ team_id: teamId, format });
  if (since) params.set('since', since);
  if (until) params.set('until', until);
  if (limit !== undefined) params.set('limit', String((offset ?? 0) + limit));

  const result = await apiRequest('GET', `/audit-export?${params.toString()}`, undefined, format === 'csv');
  if (!result.ok) {
    if (options.json) {
      console.log(formatTeamAuditMissingJson());
      return;
    }
    return printError(result, 'Audit export failed');
  }

  if (format === 'csv') {
    process.stdout.write(
      paginateTeamAuditCsv(result.text || '', offset ?? 0, limit),
    );
  } else {
    const body = (result.body ?? {}) as {
      team_id?: string;
      count?: number;
      next_cursor?: string | null;
      entries?: Array<{
        id?: string;
        actor_account_id?: string | null;
        action?: string;
        resource_type?: string | null;
        resource_id?: string | null;
        created_at?: string;
        metadata?: unknown;
      }>;
    };
    const entries = applyTeamAuditFilters(
      Array.isArray(body.entries) ? body.entries : [],
      options,
    );
    process.stdout.write(
      formatTeamAuditJson({
        teamId: typeof body.team_id === 'string' ? body.team_id : teamId,
        count: entries.length,
        nextCursor: body.next_cursor ?? null,
        entries: entries.map((entry) => ({
          id: entry.id ?? '',
          action: entry.action ?? '',
          actorAccountId: entry.actor_account_id ?? null,
          resourceType: entry.resource_type ?? null,
          resourceId: entry.resource_id ?? null,
          createdAt: entry.created_at ?? '',
        })),
      }),
    );
    process.stdout.write('\n');
  }
}

/**
 * Top-level dispatcher used by cli.ts so we keep one entry point per command tree.
 */
export async function teamCommand(rawSubcommand: string, args: string[], options: TeamCommandOptions): Promise<void> {
  const subcommand = parseTeamSubcommand(rawSubcommand);
  switch (subcommand) {
    case 'status':
      return teamStatusCommand(options);
    case 'members':
      return teamMembersCommand(options);
    case 'invite':
      return teamInviteCommand(args[0], options);
    case 'audit':
      return teamAuditCommand(options);
  }
}

// ─── Helpers ─────────────────────────────────────────────────

function printError(result: CallResult, fallback: string): void {
  const body = result.body as { error?: string } | null;
  const msg = body?.error || result.text || fallback;
  console.log(chalk.red(`✗ ${msg}`));
  if (result.status === 402) {
    console.log(chalk.dim('  Upgrade at https://savestate.dev/#pricing'));
  }
  process.exit(1);
}

function pad(s: string, n: number): string {
  if (s.length >= n) return s;
  return s + ' '.repeat(n - s.length);
}
