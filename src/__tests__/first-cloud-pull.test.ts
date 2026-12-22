import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

it('recovers a Pro archive into configured storage and preserves it on repeat pull', async () => {
  const home = await mkdtemp(join(process.cwd(), '.first-pull-'));
  vi.resetModules();
  vi.stubEnv('HOME', home);
  vi.stubEnv('SAVESTATE_API_URL', 'https://example.invalid/api');
  vi.spyOn(process, 'cwd').mockReturnValue(home);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const bytes = Buffer.from([0, 255, 128, 1]);
  let download = bytes;
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/account')) return Response.json({ tier: 'pro' });
    if (url.endsWith('/storage?list=true')) {
      return Response.json({ items: [{ key: 'snapshots/first.saf.enc', size: bytes.length }] });
    }
    if (url.endsWith('/storage?key=snapshots%2Ffirst.saf.enc')) return new Response(download);
    throw new Error('Unexpected cloud request');
  });
  vi.stubGlobal('fetch', request);

  try {
    const { initializeProject, saveConfig } = await import('../config.js');
    const { resolveStorage } = await import('../storage/resolve.js');
    const { snapshotFilename } = await import('../format.js');
    const { cloudPullCommand } = await import('../commands/cloud.js');
    const config = await initializeProject();
    config.storage.options.path = join(home, 'archives');
    const paidConfig = { ...config, apiKey: 'mock' };
    await saveConfig(paidConfig);
    const storage = resolveStorage(config);
    const filename = snapshotFilename('first');

    await cloudPullCommand({ json: true });
    expect(await storage.get(filename)).toEqual(bytes);

    const local = Buffer.from('existing archive');
    await storage.put(filename, local);
    await cloudPullCommand({ json: true });
    expect(await storage.get(filename)).toEqual(local);

    // A successful HTTP response can still contain only part of the archive.
    for (const length of [0, bytes.length - 1]) {
      download = bytes.subarray(0, length);
      await cloudPullCommand({ json: true, force: true });
      expect(await storage.get(filename)).toEqual(local);
      expect(JSON.parse(vi.mocked(console.log).mock.lastCall![0])).toMatchObject({
        pulled: 0, failed: 1,
      });
    }

    download = bytes;
    await cloudPullCommand({ json: true, force: true });
    expect(await storage.get(filename)).toEqual(bytes);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await rm(home, { recursive: true, force: true });
  }
});
