import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { expect, it, vi } from 'vitest';

const html = readFileSync('site/dashboard.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

it.each(['blocked', 'full', 'available'])('allows paid dashboard login with %s storage', async mode => {
  const elements = new Map();
  function getElementById(id: string) {
    if (!elements.has(id)) elements.set(id, {
      style: {},
      classList: { add: vi.fn(), remove: vi.fn() },
      addEventListener: vi.fn(),
    });
    return elements.get(id);
  }

  const storage = {
    getItem: () => null,
    setItem: vi.fn(() => {
      if (mode === 'full') throw new Error('QuotaExceededError');
    }),
    removeItem: vi.fn(),
  };
  const fetch = vi.fn(async (url: string) => ({
    ok: true,
    json: async () => url === '/api/account'
      ? { tier: 'pro', storage: { used: 0, limit: 100 } }
      : { items: [] },
  }));
  const context = {
    document: { getElementById },
    fetch,
    get localStorage() {
      if (mode === 'blocked') throw new Error('SecurityError');
      return storage;
    },
  };
  runInNewContext(script, context);
  const key = 'ss_live_fixture';
  getElementById('api-key').value = key;
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  await submit({ preventDefault() {} });

  expect(getElementById('dashboard').classList.add).toHaveBeenCalledWith('active');
  expect(fetch).toHaveBeenCalledWith('/api/storage?list=true', {
    headers: { Authorization: `Bearer ${key}` },
  });
  runInNewContext('logout()', context);
  expect(getElementById('dashboard').classList.remove).toHaveBeenCalledWith('active');
  expect(getElementById('api-key').value).toBe('');
  if (mode === 'available') {
    expect(storage.setItem).toHaveBeenCalledWith('savestate_api_key', key);
    expect(storage.removeItem).toHaveBeenCalledWith('savestate_api_key');
  }
});
