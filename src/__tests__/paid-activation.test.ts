import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { welcomeEmailHtml } from '../../api/lib/email.js';
import { resolveStorage } from '../storage/resolve.js';
import { loginCommand } from '../commands/login.js';
import { cloudCommand } from '../commands/cloud.js';
import { addToIndex } from '../index-file.js';
import { initializeProject, loadConfig, saveConfig } from '../config.js';

const setupSections = {
  'homepage hero': ['index', 'class="hero-fulfillment"'],
  'homepage footer': ['index', 'class="footer-fulfillment"'],
  'dashboard': ['dashboard', '<div class="login-footer"'],
  'pricing page': ['pricing', 'id="cli-setup"'],
} as const;

async function setupSteps(source: keyof typeof setupSections): Promise<string> {
  const [page, marker] = setupSections[source];
  const html = await readFile(join(process.cwd(), 'site', page + '.html'), 'utf8');
  return html.split(marker)[1].split('</ol>')[0];
}

it.each([
  ['pro', 'homepage hero'],
  ['team', 'homepage footer'],
  ['pro', 'dashboard'],
  ['pro', 'welcome email'],
  ['team', 'welcome email'],
  ['pro', 'pricing page'],
  ['team', 'pricing page'],
] as const)('activates a fresh %s project in %s order', async (tier, source) => {
  const email = 'buyer@example.com';
  const apiKey = 'ss_live_' + 'a'.repeat(32);
  const html = source === 'welcome email'
    ? welcomeEmailHtml({ email, apiKey, tier })
    : await setupSteps(source);
  const project = await mkdtemp(join(process.cwd(), '.activation-'));
  const request = vi.fn(async () => Response.json({ email, tier }));
  // Mail clients can add spaces and invisible wrap points when copying the welcome key.
  if (source === 'welcome email') {
    const wrap = tier === 'pro' ? '\u200b ' : '\u00ad\u00a0';
    vi.doMock('node:readline', () => ({
      createInterface: () => ({
        question: (_prompt: string, answer: (key: string) => void) =>
          answer(apiKey.slice(0, 10) + wrap + apiKey.slice(10)),
        close: vi.fn(),
      }),
    }));
  }
  vi.stubGlobal('fetch', request);
  vi.spyOn(process, 'cwd').mockReturnValue(project);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const archive = Buffer.from([0, 255, 128, 1]);
    for (const [, command] of html.matchAll(/<code>savestate ([^<]+)<\/code>/g)) {
      if (command === 'init') await initializeProject();
      if (command === 'login') await loginCommand({ key: source === 'welcome email' ? undefined : apiKey, json: true });
      if (source !== 'welcome email') continue;
      if (command.startsWith('snapshot')) {
        expect(command).toBe('snapshot --full');
        // Stand in for the buyer's private export with a local archive fixture.
        const config = await loadConfig();
        config.storage.options.path = join(project, 'archives');
        await saveConfig(config);
        const filename = 'first.saf.enc';
        await resolveStorage(config).put(filename, archive);
        await addToIndex({
          id: 'first', filename, size: archive.length, timestamp: new Date().toISOString(),
          platform: 'test', adapter: 'test',
        });
        // A scheduled snapshot can finish before the buyer runs the upload.
        const newer = Buffer.from('later delta');
        await resolveStorage(config).put('later.saf.enc', newer);
        await addToIndex({
          id: 'later', filename: 'later.saf.enc', size: newer.length,
          timestamp: new Date(Date.now() + 1000).toISOString(), platform: 'test', adapter: 'test',
        });
      }
      if (command.startsWith('cloud push')) {
        const id = command.replace('SNAPSHOT_ID', 'first').split(' --id ')[1];
        await cloudCommand('push', { id, json: true });
      }
    }
    if (source === 'welcome email') {
      expect(request).toHaveBeenCalledWith(
        'https://savestate.dev/api/storage?key=snapshots%2Ffirst.saf.enc',
        expect.objectContaining({
          method: 'PUT', body: archive,
          headers: expect.objectContaining({ Authorization: `Bearer ${apiKey}` }),
        }),
      );
    }
    expect(request).toHaveBeenCalledWith('https://savestate.dev/api/account', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(await loadConfig()).toMatchObject({ account: { email, tier }, apiKey });
  } finally {
    vi.doUnmock('node:readline');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await rm(project, { recursive: true, force: true });
  }
});
