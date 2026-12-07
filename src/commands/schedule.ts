/**
 * savestate schedule — Configure automatic backup schedules
 *
 * Uses launchd (macOS) or systemd timers (Linux) for reliable scheduling.
 * Requires Pro or Team subscription.
 */

import chalk from 'chalk';
import ora from 'ora';
import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, platform } from 'node:os';
import { execSync } from 'node:child_process';
import { isInitialized, loadConfig } from '../config.js';

const API_BASE = 'https://savestate.dev/api';

interface ScheduleOptions {
  every?: string;
  disable?: boolean;
  status?: boolean;
  json?: boolean;
  limit?: string;
  pageSize?: string;
  offset?: string;
}

const MAX_SCHEDULE_DAYS = 7;
const MAX_SCHEDULE_SECONDS = MAX_SCHEDULE_DAYS * 86400;

/** Parse schedule --every without treating bad intervals as a later setup failure. */
export function parseScheduleEvery(value: string): number {
  const normalized = value.trim();
  const match = normalized.match(/^(\d+)(h|d|m)$/i);
  const amount = match ? Number(match[1]) : Number.NaN;
  const unit = match ? match[2].toLowerCase() : '';

  let seconds = Number.NaN;
  if (Number.isInteger(amount) && amount >= 1) {
    if (unit === 'm') seconds = amount * 60;
    else if (unit === 'h') seconds = amount * 3600;
    else if (unit === 'd') seconds = amount * 86400;
  }

  if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_SCHEDULE_SECONDS) {
    throw new Error(
      `Invalid --every value "${value}". Expected a duration like 1h, 6h, 12h, or 1d up to ${MAX_SCHEDULE_DAYS} days.`,
    );
  }

  return seconds;
}

const MAX_SCHEDULE_STATUS_LIMIT = 1000;
const MAX_SCHEDULE_OFFSET = 1000;

/** Parse schedule --limit without turning user input errors into an empty status. */
export function parseScheduleLimit(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();

  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_SCHEDULE_STATUS_LIMIT}.`,
    );
  }

  const limit = Number(normalized);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SCHEDULE_STATUS_LIMIT) {
    throw new Error(
      `Invalid --limit value "${value}". Expected a positive integer up to ${MAX_SCHEDULE_STATUS_LIMIT}.`,
    );
  }
  return limit;
}

/** Resolve schedule --limit and its readable alias without allowing ambiguity. */
export function resolveScheduleLimit(
  limitValue: string | undefined,
  pageSizeValue: string | undefined,
): number | undefined {
  if (limitValue !== undefined && pageSizeValue !== undefined) {
    throw new Error('Cannot use --limit and --page-size together; choose one page-size option.');
  }
  return parseScheduleLimit(pageSizeValue ?? limitValue);
}

/** Keep the first N schedule status field rows when --limit is set. */
export function selectScheduleStatusEntries<T>(entries: T[], limit?: number): T[] {
  if (limit === undefined) return entries;
  return entries.slice(0, limit);
}

/** Parse schedule --offset without turning user input errors into an empty status. */
export function parseScheduleOffset(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;

  const normalized = value.trim();

  if (!/^\d+$/.test(normalized)) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SCHEDULE_OFFSET}.`,
    );
  }

  const offset = Number(normalized);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_SCHEDULE_OFFSET) {
    throw new Error(
      `Invalid --offset value "${value}". Expected a non-negative integer up to ${MAX_SCHEDULE_OFFSET}.`,
    );
  }
  return offset;
}

/** Skip the first N schedule status field rows when --offset is set. */
export function selectScheduleOffsetEntries<T>(entries: T[], offset?: number): T[] {
  if (offset === undefined) return entries;
  return entries.slice(offset);
}

/** Apply schedule --offset then --limit. */
export function applyScheduleFilters<T>(
  entries: T[],
  options: { offset?: string; limit?: string; pageSize?: string },
): T[] {
  return selectScheduleStatusEntries(
    selectScheduleOffsetEntries(entries, parseScheduleOffset(options.offset)),
    resolveScheduleLimit(options.limit, options.pageSize),
  );
}

export interface ScheduleStatus {
  enabled: boolean;
  running: boolean;
  supported: boolean;
  platform: string;
  intervalHours: number | null;
  job: string;
  path: string | null;
}

export function formatScheduleStatusJson(status: ScheduleStatus): string {
  return JSON.stringify(
    {
      enabled: status.enabled,
      running: status.running,
      supported: status.supported,
      platform: status.platform,
      intervalHours: status.intervalHours,
      job: status.job,
      path: status.path,
    },
    null,
    2,
  );
}

export interface ScheduleMissingJson {
  found: false;
  enabled: false;
  running: false;
  supported: false;
}

export function formatScheduleMissingJson(): string {
  return JSON.stringify(
    {
      found: false,
      enabled: false,
      running: false,
      supported: false,
    },
    null,
    2,
  );
}

const LABEL = 'dev.savestate.autobackup';

/**
 * Verify subscription is Pro or Team
 */
async function verifySubscription(): Promise<{ valid: boolean; tier?: string; error?: string }> {
  const config = await loadConfig();
  const extConfig = config as unknown as Record<string, unknown>;
  const apiKey = extConfig.apiKey as string | undefined;

  if (!apiKey) {
    return { valid: false, error: 'Not logged in. Run `savestate login` first.' };
  }

  try {
    const res = await fetch(`${API_BASE}/account`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      return { valid: false, error: 'Invalid or expired API key. Run `savestate login` to re-authenticate.' };
    }

    const account = await res.json() as { tier: string };
    const tier = account.tier.toLowerCase();

    if (tier === 'pro' || tier === 'team') {
      return { valid: true, tier };
    }

    return { valid: false, tier, error: 'Scheduled backups require a Pro or Team subscription.' };
  } catch {
    return { valid: false, error: 'Could not verify subscription. Check your internet connection.' };
  }
}

export async function scheduleCommand(options: ScheduleOptions): Promise<void> {
  resolveScheduleLimit(options.limit, options.pageSize);
  parseScheduleOffset(options.offset);

  if (!options.json) {
    console.log();
  }

  if (!isInitialized()) {
    if (options.json) {
      console.log(formatScheduleMissingJson());
      return;
    }
    console.log(chalk.red('✗ SaveState not initialized. Run `savestate init` first.'));
    process.exit(1);
  }

  // Status check - allowed for everyone
  if (options.status || (!options.every && !options.disable)) {
    await showStatus(options.json, options);
    return;
  }

  // Disable - allowed for everyone (in case subscription lapses)
  if (options.disable) {
    await disableSchedule();
    return;
  }

  // Enable with interval - requires Pro/Team
  if (options.every) {
    const seconds = parseScheduleEvery(options.every);
    // Verify subscription first
    const spinner = ora('Verifying subscription...').start();
    const { valid, tier, error } = await verifySubscription();

    if (!valid) {
      spinner.fail('Subscription required');
      console.log();
      console.log(chalk.red(`  ${error}`));
      if (tier === 'free') {
        console.log();
        console.log(chalk.dim('  Upgrade at: https://savestate.dev/#pricing'));
      }
      console.log();
      process.exit(1);
    }

    spinner.succeed(`Subscription verified (${tier!.toUpperCase()})`);
    await enableSchedule(seconds);
    return;
  }
}

function getScheduleStatus(): ScheduleStatus {
  const os = platform();
  const base: ScheduleStatus = {
    enabled: false,
    running: false,
    supported: true,
    platform: os,
    intervalHours: null,
    job: LABEL,
    path: null,
  };

  if (os === 'darwin') {
    const plistPath = join(homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
    base.path = plistPath;
    if (!existsSync(plistPath)) {
      return base;
    }

    try {
      const listed = execSync(`launchctl list | grep ${LABEL}`, { encoding: 'utf-8' }).trim();
      if (listed) {
        const plist = readFileSync(plistPath, 'utf-8');
        const intervalMatch = plist.match(/<key>StartInterval<\/key>\s*<integer>(\d+)<\/integer>/);
        const interval = intervalMatch ? parseInt(intervalMatch[1]) : 0;
        return {
          ...base,
          enabled: true,
          running: true,
          intervalHours: Math.round(interval / 3600),
        };
      }
    } catch {
      return { ...base, enabled: true, running: false };
    }

    return { ...base, enabled: true, running: false };
  }

  if (os === 'linux') {
    const timerPath = join(homedir(), '.config', 'systemd', 'user', `${LABEL}.timer`);
    base.path = timerPath;
    if (!existsSync(timerPath)) {
      return base;
    }

    try {
      const listed = execSync(`systemctl --user is-active ${LABEL}.timer 2>/dev/null || true`, { encoding: 'utf-8' }).trim();
      if (listed === 'active') {
        return { ...base, enabled: true, running: true };
      }
      return { ...base, enabled: true, running: false };
    } catch {
      return { ...base, enabled: true, running: false };
    }
  }

  return { ...base, supported: false };
}

function printScheduleStatusEntries(
  rows: string[],
  options: { offset?: string; limit?: string; pageSize?: string },
): void {
  for (const row of applyScheduleFilters(rows, options)) {
    console.log(row);
  }
}

async function showStatus(
  asJson?: boolean,
  options: { offset?: string; limit?: string; pageSize?: string } = {},
): Promise<void> {
  const status = getScheduleStatus();
  if (asJson) {
    console.log(formatScheduleStatusJson(status));
    return;
  }

  const os = status.platform;

  if (!status.supported) {
    printScheduleStatusEntries([
      chalk.yellow(`⚠ Scheduled backups not supported on ${os}`),
      chalk.dim('  Use cron manually: */360 * * * * savestate snapshot'),
    ], options);
    console.log();
    return;
  }

  if (!status.enabled) {
    printScheduleStatusEntries([
      chalk.yellow('⏸  Scheduled backups: disabled'),
      chalk.dim('  Enable with: savestate schedule --every 6h'),
    ], options);
    console.log();
    return;
  }

  if (os === 'darwin' && status.running) {
    console.log(chalk.green(`✓ Scheduled backups: enabled`));
    console.log();
    printScheduleStatusEntries([
      `  ${chalk.dim('Interval:')}  every ${status.intervalHours}h`,
      `  ${chalk.dim('Job:')}       ${status.job}`,
      `  ${chalk.dim('Plist:')}     ${status.path}`,
    ], options);
    console.log();
    console.log(chalk.dim('  View logs: tail -f ~/Library/Logs/savestate-autobackup.log'));
    console.log(chalk.dim('  Disable:   savestate schedule --disable'));
    console.log();
    return;
  }

  if (os === 'linux' && status.running) {
    console.log(chalk.green(`✓ Scheduled backups: enabled`));
    console.log();
    printScheduleStatusEntries([
      `  ${chalk.dim('Timer:')} ${status.job}.timer`,
    ], options);
    console.log(chalk.dim('  View: systemctl --user status ' + LABEL + '.timer'));
    console.log(chalk.dim('  Logs: journalctl --user -u ' + LABEL));
    console.log();
    return;
  }

  if (os === 'darwin') {
    printScheduleStatusEntries([
      chalk.yellow('⏸  Scheduled backups: configured but not running'),
      chalk.dim(`   Try: launchctl load ${status.path}`),
    ], options);
    console.log();
    return;
  }

  if (os === 'linux') {
    printScheduleStatusEntries([
      chalk.yellow('⏸  Scheduled backups: configured but not running'),
    ], options);
    console.log();
    return;
  }

  printScheduleStatusEntries([
    chalk.yellow('⏸  Scheduled backups: unknown status'),
  ], options);
  console.log();
}

async function enableSchedule(seconds: number): Promise<void> {
  const hours = seconds / 3600;
  const os = platform();
  const spinner = ora(`Setting up ${hours}h backup schedule...`).start();

  try {
    if (os === 'darwin') {
      await setupMacOSSchedule(seconds);
    } else if (os === 'linux') {
      await setupLinuxSchedule(seconds);
    } else {
      spinner.fail(`Scheduled backups not supported on ${os}`);
      console.log(chalk.dim(`  Use cron: */${Math.round(seconds / 60)} * * * * savestate snapshot`));
      return;
    }

    spinner.succeed(`Scheduled backups enabled: every ${hours}h`);
    console.log();
    console.log(chalk.dim('  Your AI state will be automatically backed up.'));
    console.log(chalk.dim('  Check status: savestate schedule'));
    console.log(chalk.dim('  Disable:      savestate schedule --disable'));
    console.log();
  } catch (err) {
    spinner.fail('Failed to set up schedule');
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

async function disableSchedule(): Promise<void> {
  const os = platform();
  const spinner = ora('Disabling scheduled backups...').start();

  try {
    if (os === 'darwin') {
      const plistPath = join(homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
      try {
        execSync(`launchctl unload "${plistPath}" 2>/dev/null || true`);
      } catch { /* ignore */ }
      if (existsSync(plistPath)) {
        unlinkSync(plistPath);
      }
    } else if (os === 'linux') {
      try {
        execSync(`systemctl --user stop ${LABEL}.timer 2>/dev/null || true`);
        execSync(`systemctl --user disable ${LABEL}.timer 2>/dev/null || true`);
      } catch { /* ignore */ }
      const configDir = join(homedir(), '.config', 'systemd', 'user');
      const timerPath = join(configDir, `${LABEL}.timer`);
      const servicePath = join(configDir, `${LABEL}.service`);
      if (existsSync(timerPath)) unlinkSync(timerPath);
      if (existsSync(servicePath)) unlinkSync(servicePath);
    }

    spinner.succeed('Scheduled backups disabled');
    console.log();
  } catch (err) {
    spinner.fail('Failed to disable schedule');
    console.error(chalk.red(err instanceof Error ? err.message : String(err)));
  }
}

// ─── Platform-specific setup ────────────────────────────────

async function setupMacOSSchedule(intervalSeconds: number): Promise<void> {
  const launchAgentsDir = join(homedir(), 'Library', 'LaunchAgents');
  const plistPath = join(launchAgentsDir, `${LABEL}.plist`);
  const logPath = join(homedir(), 'Library', 'Logs', 'savestate-autobackup.log');

  // Find the savestate binary
  const savestateCmd = findSavestateCommand();

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${savestateCmd}</string>
    <string>snapshot</string>
    <string>--label</string>
    <string>auto</string>
  </array>
  <key>StartInterval</key>
  <integer>${intervalSeconds}</integer>
  <key>WorkingDirectory</key>
  <string>${process.cwd()}</string>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${logPath}</string>
  <key>RunAtLoad</key>
  <true/>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
</dict>
</plist>`;

  // Ensure directory exists
  if (!existsSync(launchAgentsDir)) {
    mkdirSync(launchAgentsDir, { recursive: true });
  }

  // Unload existing if present
  try {
    execSync(`launchctl unload "${plistPath}" 2>/dev/null || true`);
  } catch { /* ignore */ }

  // Write and load
  writeFileSync(plistPath, plist);
  execSync(`launchctl load "${plistPath}"`);
}

async function setupLinuxSchedule(intervalSeconds: number): Promise<void> {
  const configDir = join(homedir(), '.config', 'systemd', 'user');
  const timerPath = join(configDir, `${LABEL}.timer`);
  const servicePath = join(configDir, `${LABEL}.service`);

  const savestateCmd = findSavestateCommand();
  const hours = Math.round(intervalSeconds / 3600);

  const service = `[Unit]
Description=SaveState automatic backup

[Service]
Type=oneshot
WorkingDirectory=${process.cwd()}
ExecStart=${savestateCmd} snapshot --label auto
`;

  const timer = `[Unit]
Description=SaveState automatic backup timer

[Timer]
OnBootSec=5min
OnUnitActiveSec=${hours}h
Persistent=true

[Install]
WantedBy=timers.target
`;

  // Ensure directory exists
  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true });
  }

  // Write units
  writeFileSync(servicePath, service);
  writeFileSync(timerPath, timer);

  // Enable and start
  execSync('systemctl --user daemon-reload');
  execSync(`systemctl --user enable ${LABEL}.timer`);
  execSync(`systemctl --user start ${LABEL}.timer`);
}

// ─── Helpers ────────────────────────────────────────────────

function findSavestateCommand(): string {
  // Check if we're running via npx/node
  const execPath = process.argv[1];

  // Try to find a global or local installation
  try {
    const which = execSync('which savestate 2>/dev/null || true', { encoding: 'utf-8' }).trim();
    if (which) return which;
  } catch { /* ignore */ }

  // Fall back to npx
  return 'npx savestate';
}
