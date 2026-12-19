import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { GeminiAdapter } from '../gemini.js';

it('captures each exported Gem once when explicit selection skips detection', async () => {
  const root = await mkdtemp(join(process.cwd(), '.gemini-'));
  const gem = { name: 'Editor', instructions: 'Check spelling' };
  try {
    vi.stubEnv('GOOGLE_API_KEY', undefined);
    vi.stubEnv('GEMINI_API_KEY', undefined);
    vi.stubEnv('SAVESTATE_GEMINI_EXPORT', root);
    await mkdir(join(root, 'Gemini Apps'));
    await writeFile(join(root, 'Gemini Apps', 'gems.json'), JSON.stringify([gem]));

    const snapshot = await new GeminiAdapter().extract();
    expect(snapshot.identity.config?.gems).toEqual([gem]);
  } finally {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});
