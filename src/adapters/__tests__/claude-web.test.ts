import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { packSnapshot, unpackSnapshot } from '../../format.js';
import { ClaudeWebAdapter } from '../claude-web.js';

it('preserves Claude messages in the archive without suggesting them as memories', async () => {
  const root = await mkdtemp(join(tmpdir(), 'claude-trial-'));
  const folder = join(root, 'claude-export');
  vi.stubEnv('SAVESTATE_CLAUDE_EXPORT', folder);
  try {
    await mkdir(folder);
    await writeFile(join(folder, 'conversations.json'), JSON.stringify([{
      uuid: 'trial', name: 'Garden plan',
      chat_messages: [{ sender: 'human', text: 'Plant saffron crocuses in autumn' }],
    }]));
    await writeFile(join(root, 'claude-memories.md'), '- Prefer metric units');
    const adapter = new ClaudeWebAdapter(root);
    const snapshot = unpackSnapshot(packSnapshot(await adapter.extract()));
    const thread = snapshot.memory.core.find(entry => entry.id === 'conversation:trial');
    expect(JSON.parse(thread?.content ?? '{}').messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'Plant saffron crocuses in autumn' }),
    ]);

    await adapter.restore(snapshot);
    for (const file of ['claude-restore-guide.md', 'memories-to-import.md']) {
      const text = await readFile(join(root, '.savestate', 'restore', 'claude-web', file), 'utf8');
      expect(text).toContain('Prefer metric units');
      expect(text).not.toContain('saffron');
    }
  } finally {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});
