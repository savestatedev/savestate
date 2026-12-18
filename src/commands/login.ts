/**
 * savestate login — Authenticate with SaveState cloud
 */

import chalk from 'chalk';
import ora from 'ora';
import { loadConfig, saveConfig, isInitialized } from '../config.js';

const API_BASE = 'https://savestate.dev/api';

interface LoginOptions {
  key?: string;
  json?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

const MAX_LOGIN_LIMIT = 1000;
const MAX_LOGIN_OFFSET = 1000;

/** Parse login --limit without turning user input errors into an empty login. */
export function parseLoginLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_LOGIN_LIMIT}.`,
    );
  }

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LOGIN_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_LOGIN_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between limits. */
export function resolveLoginLimit(limit: string | undefined, pageSize: string | undefined): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSize === undefined ? parseLoginLimit(limit) : parseLoginLimit(pageSize, '--page-size');
}

/** Parse login --offset without turning user input errors into an unbounded skip. */
export function parseLoginOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LOGIN_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_LOGIN_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LOGIN_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse a one-based login status page before converting it to an offset. */
export function parseLoginPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  return page;
}

/** Resolve login page navigation while keeping offset and page unambiguous. */
export function resolveLoginOffset(
  pageValue: string | undefined,
  offsetValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const page = parseLoginPage(pageValue);
  const offset = parseLoginOffset(offsetValue);
  if (page === undefined) return offset;
  if (offset !== undefined) {
    throw new Error('Cannot combine --page with --offset.');
  }
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }
  const resolvedOffset = (page - 1) * limit;
  if (!Number.isSafeInteger(resolvedOffset) || resolvedOffset > MAX_LOGIN_OFFSET) {
    throw new Error(`Invalid --page value "${pageValue}". The resulting offset must be at most ${MAX_LOGIN_OFFSET}.`);
  }
  return resolvedOffset;
}

/** Apply login status pagination in offset-then-limit order. */
export function selectLoginEntries<T>(entries: T[], limit?: number, offset?: number): T[] {
  return entries.slice(offset ?? 0, (offset ?? 0) + (limit ?? entries.length));
}

// Match dashboard sign-in for keys pasted from wrapped welcome emails.
function normalizeLoginKey(value: string): string {
  const key = value.replace(/[\u200b\u00ad]/g, '').trim();
  // Only join fragments that match generateApiKey, so separate arguments stay invalid.
  const compact = key.replace(/\s/g, '');
  return /^ss_live_[A-Za-z0-9]{32}$/.test(compact) ? compact : key;
}

/** Parse login --key without treating blank or comma-separated values as an API key. */
export function parseLoginKey(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;

  const key = normalizeLoginKey(value);
  if (key.length === 0 || key.includes(',') || /\s/.test(key)) {
    throw new Error(
      `Invalid --key value "${value}". Expected a single non-empty API key.`,
    );
  }

  return key;
}

export interface LoginResult {
  authenticated: boolean;
  email: string;
  tier: string;
  features: number;
  storageLimit: number;
}

interface LoginAccount {
  email?: string | null;
  tier?: string | null;
  features?: string[];
  storage?: { limit?: number };
}

/** Format the human-readable account rows even when optional API fields are omitted. */
export function formatLoginStatusRows(account: LoginAccount): string[] {
  const email = account.email?.trim() || 'unknown';
  const tier = account.tier?.trim() || 'unknown';
  const featureCount = account.features?.length ?? 0;
  const storageLimit = account.storage?.limit ?? 0;
  const rows = [
    `  ${chalk.dim('Account:')}  ${chalk.cyan(email)}`,
    `  ${chalk.dim('Tier:')}     ${chalk.green(tier.toUpperCase())}`,
    `  ${chalk.dim('Features:')} ${featureCount} enabled`,
  ];
  if (storageLimit > 0) {
    rows.push(`  ${chalk.dim('Storage:')}  ${formatBytes(storageLimit)} cloud storage`);
  }
  return rows;
}

export function formatLoginResultJson(result: LoginResult): string {
  return JSON.stringify(
    {
      authenticated: result.authenticated,
      email: result.email,
      tier: result.tier,
      features: result.features,
      storageLimit: result.storageLimit,
    },
    null,
    2,
  );
}

export interface LoginMissingJson {
  found: false;
  authenticated: false;
  email: null;
  tier: null;
}

export function formatLoginMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      authenticated: false,
      email: null,
      tier: null,
    },
    null,
    2,
  );
}

export async function loginCommand(options: LoginOptions): Promise<void> {
  const limit = resolveLoginLimit(options.limit, options.pageSize);
  const offset = resolveLoginOffset(options.page, options.offset, limit);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatLoginMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  let apiKey = parseLoginKey(options.key);

  // If no key provided, prompt for it
  if (!apiKey) {
    const readline = await import('node:readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    apiKey = await new Promise<string>((resolve) => {
      rl.question(chalk.dim('  API Key: '), (answer) => {
        rl.close();
        resolve(normalizeLoginKey(answer));
      });
    });
  }

  if (!apiKey || !apiKey.startsWith('ss_live_')) {
    console.log(chalk.red('✗ Invalid API key. Keys start with ss_live_'));
    console.log(chalk.dim('  Get your key at https://savestate.dev/account'));
    console.log();
    process.exit(1);
  }

  const spinner = options.json ? null : ora('Validating API key...').start();

  try {
    const res = await fetch(`${API_BASE}/account`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      spinner?.fail('Invalid API key');
      const body = await res.json().catch(() => ({}));
      console.log(chalk.red(`  ${(body as { error?: string }).error || 'Authentication failed'}`));
      console.log();
      process.exit(1);
    }

    const account = await res.json() as LoginAccount;

    const config = await loadConfig();
    const extConfig = config as unknown as Record<string, unknown>;
    extConfig.apiKey = apiKey;
    extConfig.account = {
      email: account.email?.trim() || 'unknown',
      tier: account.tier?.trim() || 'unknown',
    };
    await saveConfig(config);

    if (options.json) {
      console.log(
        formatLoginResultJson({
          authenticated: true,
          email: account.email?.trim() || 'unknown',
          tier: account.tier?.trim() || 'unknown',
          features: account.features?.length ?? 0,
          storageLimit: account.storage?.limit ?? 0,
        }),
      );
      return;
    }

    spinner?.succeed('Authenticated!');
    console.log();
    const rows = formatLoginStatusRows(account);
    for (const row of selectLoginEntries(rows, limit, offset)) {
      console.log(row);
    }
    console.log();
    console.log(chalk.dim('  Your API key is saved locally. Cloud features are now unlocked.'));
    console.log();

  } catch (err) {
    spinner?.fail('Connection failed');
    console.log(chalk.red(`  Could not reach ${API_BASE}`));
    console.log(chalk.dim('  Check your internet connection and try again.'));
    console.log();
    process.exit(1);
  }
}

interface LogoutOptions {
  json?: boolean;
  limit?: string;
  pageSize?: string;
  page?: string;
  offset?: string;
}

const MAX_LOGOUT_LIMIT = 1000;
const MAX_LOGOUT_OFFSET = 1000;

/** Parse logout --limit without turning user input errors into an empty logout. */
export function parseLogoutLimit(value: string | undefined, flag = '--limit'): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_LOGOUT_LIMIT}.`,
    );
  }

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LOGOUT_LIMIT) {
    throw new Error(
      `Invalid ${flag} value "${value}". Expected a positive integer up to ${MAX_LOGOUT_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve the readable page-size alias without silently choosing between limits. */
export function resolveLogoutLimit(limit: string | undefined, pageSize: string | undefined): number | undefined {
  if (limit !== undefined && pageSize !== undefined) {
    throw new Error('Cannot use --limit with --page-size; choose one page-size option.');
  }
  return pageSize === undefined ? parseLogoutLimit(limit) : parseLogoutLimit(pageSize, '--page-size');
}

/** Parse logout --offset without turning user input errors into an unbounded skip. */
export function parseLogoutOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LOGOUT_OFFSET}.`,
    );
  }

  const offset = Number(value);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_LOGOUT_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_LOGOUT_OFFSET}.`,
    );
  }
  return offset;
}

/** Parse a one-based logout status page before converting it to an offset. */
export function parseLogoutPage(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error(`Invalid --page value "${value}". Expected a positive integer.`);
  }
  return page;
}

/** Resolve logout page navigation while keeping offset and page unambiguous. */
export function resolveLogoutOffset(
  pageValue: string | undefined,
  offsetValue: string | undefined,
  limit: number | undefined,
): number | undefined {
  const page = parseLogoutPage(pageValue);
  const offset = parseLogoutOffset(offsetValue);
  if (page === undefined) return offset;
  if (offset !== undefined) {
    throw new Error('Cannot combine --page with --offset.');
  }
  if (limit === undefined) {
    throw new Error('--page requires --limit or --page-size so the page offset can be calculated.');
  }
  const resolvedOffset = (page - 1) * limit;
  if (!Number.isSafeInteger(resolvedOffset) || resolvedOffset > MAX_LOGOUT_OFFSET) {
    throw new Error(`Invalid --page value "${pageValue}". The resulting offset must be at most ${MAX_LOGOUT_OFFSET}.`);
  }
  return resolvedOffset;
}

/** Apply logout status pagination in offset-then-limit order. */
export function selectLogoutEntries<T>(entries: T[], limit?: number, offset?: number): T[] {
  return entries.slice(offset ?? 0, (offset ?? 0) + (limit ?? entries.length));
}

export interface LogoutResult {
  loggedOut: boolean;
  hadKey: boolean;
}

export function formatLogoutResultJson(result: LogoutResult): string {
  return JSON.stringify(
    {
      loggedOut: result.loggedOut,
      hadKey: result.hadKey,
    },
    null,
    2,
  );
}

export interface LogoutMissingJson {
  found: false;
  loggedOut: false;
  hadKey: false;
}

export function formatLogoutMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      loggedOut: false,
      hadKey: false,
    },
    null,
    2,
  );
}

/**
 * savestate logout — Remove API key
 */
export async function logoutCommand(options: LogoutOptions = {}): Promise<void> {
  const limit = resolveLogoutLimit(options.limit, options.pageSize);
  const offset = resolveLogoutOffset(options.page, options.offset, limit);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatLogoutMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized.'));
    process.exit(1);
  }

  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const hadKey = !!extConfig.apiKey;

  delete extConfig.apiKey;
  delete extConfig.account;
  await saveConfig(config);

  if (options.json) {
    console.log(formatLogoutResultJson({ loggedOut: true, hadKey }));
    return;
  }

  const rows = hadKey
    ? [
        `  ${chalk.dim('Status:')}   ${chalk.green('Logged out')}`,
        `  ${chalk.dim('API key:')}  removed`,
        `  ${chalk.dim('Account:')}  cleared`,
      ]
    : [
        `  ${chalk.dim('Status:')}   Not logged in`,
        `  ${chalk.dim('API key:')}  none`,
        `  ${chalk.dim('Account:')}  none`,
      ];
  for (const row of selectLogoutEntries(rows, limit, offset)) {
    console.log(row);
  }
  console.log();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
