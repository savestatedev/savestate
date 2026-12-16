import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { welcomeEmailHtml } from '../../api/lib/email.js';
import { loginCommand } from '../commands/login.js';
import { initializeProject, loadConfig } from '../config.js';

it.each(['pro', 'team'])('activates a fresh %s project in welcome email order', async tier => {
  const email = 'buyer@example.com';
  const apiKey = 'ss_live_fixture';
  const html = welcomeEmailHtml({ email, apiKey, tier });
  const project = await mkdtemp(join(process.cwd(), '.activation-'));
  const account = vi.fn(async () => Response.json({ email, tier }));
  vi.stubGlobal('fetch', account);
  vi.spyOn(process, 'cwd').mockReturnValue(project);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    for (const [, command] of html.matchAll(/<code>savestate (init|login)<\/code>/g)) {
      if (command === 'init') await initializeProject();
      if (command === 'login') await loginCommand({ key: apiKey, json: true });
    }
    expect(account).toHaveBeenCalledWith('https://savestate.dev/api/account', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    expect(await loadConfig()).toMatchObject({ account: { email, tier }, apiKey });
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await rm(project, { recursive: true, force: true });
  }
});
