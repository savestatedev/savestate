import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

it.each(['default', 'custom'])('uploads the first Pro archive from the %s snapshot directory', async mode => {
  const home = await mkdtemp(join(process.cwd(), '.first-push-'));
  vi.resetModules();
  vi.stubEnv('HOME', home);
  vi.stubEnv('SAVESTATE_API_URL', 'https://example.invalid/api');
  vi.spyOn(process, 'cwd').mockReturnValue(home);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ tier: 'pro' }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', request);

  try {
    const { initializeProject, saveConfig } = await import('../config.js');
    const { resolveStorage } = await import('../storage/resolve.js');
    const { snapshotFilename } = await import('../format.js');
    const { addToIndex } = await import('../index-file.js');
    const { cloudPushCommand } = await import('../commands/cloud.js');
    const config = await initializeProject();
    if (mode === 'custom') config.storage.options.path = join(home, 'archives');
    expect(config.storage.options.path).toMatch(home);
    const paidConfig = { ...config, apiKey: 'mock' };
    await saveConfig(paidConfig);

    const id = 'first';
    const filename = snapshotFilename(id);
    const bytes = Buffer.from([0, 255, 128, 1]);
    await resolveStorage(config).put(filename, bytes);
    await addToIndex({
      id, filename, size: bytes.length, timestamp: new Date().toISOString(),
      platform: 'test', adapter: 'test',
    });

    await cloudPushCommand({ json: true });

    expect(request).toHaveBeenCalledWith(
      'https://example.invalid/api/storage?key=snapshots%2Ffirst.saf.enc',
      expect.objectContaining({ method: 'PUT', body: bytes }),
    );
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await rm(home, { recursive: true, force: true });
  }
});
