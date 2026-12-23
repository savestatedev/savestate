import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { expect, it, vi } from 'vitest';

const html = readFileSync('site/dashboard.html', 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

function dashboard(mode: string, savedKey: string | null = null) {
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
    getItem: () => savedKey,
    setItem: vi.fn(() => {
      if (mode === 'full') throw new Error('QuotaExceededError');
    }),
    removeItem: vi.fn(() => { savedKey = null; }),
  };
  const fetch = vi.fn(async (url: string) => ({
    status: 200,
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
  return { context, getElementById, storage, fetch };
}

it.each(['before', 'after'])('isolates a new Pro dashboard when previous snapshots arrive %s logout', async timing => {
  const { context, getElementById, fetch } = dashboard('available');
  Object.assign(context.document, {
    createElement: () => ({ style: {}, setAttribute: vi.fn(), addEventListener: vi.fn() }),
  });
  getElementById('timeline-track').appendChild = vi.fn();
  runInNewContext(script, context);
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  let finishList!: () => void;
  const oldList = new Promise<Response>(resolve => {
    finishList = () => resolve(Response.json({ items: [
      { key: 'previous.saf.enc', size: 42, lastModified: '2026-12-18T00:00:00Z' },
    ] }));
  });
  fetch.mockResolvedValueOnce(Response.json({ tier: 'pro', storage: { used: 42, limit: 100 } }))
    .mockImplementationOnce(async () => oldList);
  getElementById('api-key').value = 'ss_live_old';
  await submit({ preventDefault() {} });
  if (timing === 'before') {
    finishList();
    await new Promise(resolve => setImmediate(resolve));
    expect(getElementById('snapshots-body').innerHTML).toContain('previous.saf.enc');
  }

  runInNewContext('logout()', context);
  getElementById('api-key').value = 'ss_live_new';
  await submit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  if (timing === 'after') {
    finishList();
    await new Promise(resolve => setImmediate(resolve));
  }
  expect(getElementById('stat-snapshots').textContent).toBe(0);
  expect(getElementById('timeline-card').style.display).toBe('none');
  expect(getElementById('snapshots-body').innerHTML).toBe('');
  expect(getElementById('snapshots-empty').style.display).toBe('block');
});

it.each(['rejected', 'accepted'])('keeps the paid login when the saved key is %s late', async result => {
  const { context, getElementById, storage, fetch } = dashboard('available', 'ss_live_old');
  let finishSaved!: () => void;
  fetch.mockImplementationOnce(() => new Promise((resolve, reject) => {
    finishSaved = () => {
      if (result === 'rejected') return reject(new Error('Request timed out'));
      resolve({ ok: true, status: 200, json: async () => ({ tier: 'team', storage: { used: 0, limit: 200 } }) });
    };
  }));
  runInNewContext(script, context);
  getElementById('api-key').value = 'ss_live_new';
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  await submit({ preventDefault() {} });
  expect(storage.setItem).toHaveBeenCalledWith('savestate_api_key', 'ss_live_new');

  finishSaved();
  await new Promise(resolve => setImmediate(resolve));
  expect(getElementById('tier-badge').textContent).toBe('PRO');
  expect(storage.removeItem).not.toHaveBeenCalled();
  expect(getElementById('dashboard').classList.remove).not.toHaveBeenCalledWith('active');
});

it.each(['blocked', 'full', 'available'])('allows paid dashboard login with %s storage', async mode => {
  const { context, getElementById, storage, fetch } = dashboard(mode);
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

it.each(['offline', '503'])('restores paid access on reload after a failed account check (%s)', async failure => {
  const { context, getElementById, storage, fetch } = dashboard('available', 'ss_live_fixture');
  if (failure === 'offline') fetch.mockRejectedValueOnce(new Error('Offline'));
  else fetch.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ items: [] }) });

  runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  expect(storage.removeItem).not.toHaveBeenCalled();
  expect(getElementById('login-error').style.display).toBe('block');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(getElementById('dashboard').classList.add).not.toHaveBeenCalled();

  const reload = dashboard('available', storage.getItem());
  runInNewContext(script, reload.context);
  await new Promise(resolve => setImmediate(resolve));
  expect(reload.getElementById('dashboard').classList.add).toHaveBeenCalledWith('active');
});

it('keeps sign-in open when a valid saved plan loads after a new key is pasted', async () => {
  const { context, getElementById, storage, fetch } = dashboard('available', 'ss_live_old');
  runInNewContext(script, context);
  getElementById('api-key').value = 'ss_live_new';
  await new Promise(resolve => setImmediate(resolve));

  expect(getElementById('login-screen').classList.add).not.toHaveBeenCalledWith('hidden');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(storage.removeItem).not.toHaveBeenCalled();

  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  await submit({ preventDefault() {} });
  expect(storage.setItem).toHaveBeenCalledWith('savestate_api_key', 'ss_live_new');
  expect(fetch).toHaveBeenCalledWith('/api/storage?list=true', {
    headers: { Authorization: 'Bearer ss_live_new' },
  });
});

it.each([401, 403, 200])('keeps a newly pasted paid key when saved access fails before submit (%i)', async status => {
  const { context, getElementById, storage, fetch } = dashboard('available', 'ss_live_old');
  fetch.mockResolvedValueOnce(Response.json({ tier: 'free' }, { status }));
  runInNewContext(script, context);
  const input = getElementById('api-key');
  input.value = 'ss_live_new';
  await new Promise(resolve => setImmediate(resolve));

  expect(storage.removeItem).toHaveBeenCalledWith('savestate_api_key');
  expect(input.value).toBe('ss_live_new');
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  await submit({ preventDefault() {} });
  expect(storage.setItem).toHaveBeenCalledWith('savestate_api_key', 'ss_live_new');
  expect(getElementById('dashboard').classList.add).toHaveBeenCalledWith('active');
  runInNewContext('logout()', context);
  expect(input.value).toBe('');
});

it('clears a saved key rejected by the account API', async () => {
  const { context, storage, fetch } = dashboard('available', 'ss_live_fixture');
  fetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ items: [] }) });
  runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  expect(storage.removeItem).toHaveBeenCalledWith('savestate_api_key');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each(['\u200b', '\u00ad', ' ', '\u00a0'])('signs in with a paid key copied across an email line break (%j)', async wrap => {
  const { context, getElementById, storage, fetch } = dashboard('available');
  runInNewContext(script, context);
  const key = 'ss_live_' + 'Ab12'.repeat(8);
  getElementById('api-key').value = key.slice(0, 20) + wrap + key.slice(20);
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  await submit({ preventDefault() {} });
  expect(fetch).toHaveBeenCalledWith('/api/account', {
    headers: { Authorization: `Bearer ${key}` },
  });
  expect(getElementById('dashboard').classList.add).toHaveBeenCalledWith('active');
  expect(storage.setItem).toHaveBeenCalledWith('savestate_api_key', key);
});

it.each(['owner', 'admin', 'member', 'viewer'])('handles Team dashboard invitations as %s', async role => {
  const { context, getElementById, fetch } = dashboard('available', 'ss_live_fixture');
  const request = vi.fn(async (url: string, options: RequestInit) => {
    if (url === '/api/account') return { ok: true, json: async () => ({ tier: 'team', storage: { used: 0, limit: 100 } }) };
    if (url === '/api/team') return { ok: true, json: async () => ({ team: { name: 'Studio' }, role }) };
    if (options.method === 'POST') return { ok: true, status: 201 };
    return fetch(url);
  });
  runInNewContext(script, { ...context, fetch: request });
  await new Promise(resolve => setImmediate(resolve));
  const form = getElementById('invite-form');
  const allowed = ['owner', 'admin'].includes(role);
  expect(form.hidden).toBe(!allowed);
  expect(getElementById('team-audit').hidden).toBe(!allowed);
  if (!allowed) return;

  const email = getElementById('invite-email');
  email.value = 'buyer@example.com';
  await form.addEventListener.mock.calls[0][1]({ preventDefault() {} });
  expect(request).toHaveBeenCalledWith('/api/team/members', {
    method: 'POST',
    headers: { Authorization: 'Bearer ss_live_fixture', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', role: 'member' }),
  });
  expect(email.value).toBe('');
  expect(request.mock.calls.filter(([url]) => url === '/api/team/members')).toHaveLength(3);

  request.mockResolvedValueOnce(Response.json({ code: 'invite_email_failed' }, { status: 502 }));
  email.value = 'retry@example.com';
  await form.addEventListener.mock.calls[0][1]({ preventDefault() {} });
  expect(email.value).toBe('retry@example.com');
  expect(getElementById('invite-result').textContent).toContain('Resubmit');
  expect(getElementById('invite-submit').disabled).toBe(false);

  request.mockRejectedValueOnce(new Error('Offline'));
  email.value = 'second@example.com';
  await form.addEventListener.mock.calls[0][1]({ preventDefault() {} });
  expect(email.value).toBe('second@example.com');
  expect(getElementById('invite-submit').disabled).toBe(false);
  expect(getElementById('invite-result').textContent).toContain('Could not confirm');
});

it('starts new Team setup without the previous buyer’s roster or owner', async () => {
  const { context, getElementById, fetch } = dashboard('available');
  const account = () => Response.json({ tier: 'team', storage: { used: 0, limit: 100 } });
  fetch.mockResolvedValueOnce(account())
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(Response.json({ team: { name: 'Studio' }, role: 'owner' }))
    .mockResolvedValueOnce(Response.json({ members: [
      { role: 'owner', email: 'owner@example.com', invitedAt: '2026-12-01' },
    ] }))
    .mockResolvedValueOnce(account())
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  runInNewContext(script, context);
  const submit = getElementById('login-form').addEventListener.mock.calls[0][1];
  async function login(key: string) {
    getElementById('api-key').value = key;
    await submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
  }
  await login('ss_live_old');
  expect(getElementById('team-owner').textContent).toBe('owner@example.com');
  expect(getElementById('team-members-body').innerHTML).toContain('owner@example.com');
  runInNewContext('logout()', context);
  await login('ss_live_new');
  expect(getElementById('team-members-loading').innerHTML).toContain('Create your team');
  for (const id of ['team-name', 'team-owner', 'team-role']) {
    expect(getElementById(id).textContent).toBe('—');
  }
  expect(getElementById('team-members-body').innerHTML).toBe('');
  expect(getElementById('invite-form').hidden).toBe(true);
});

it.each(['lost response', 'existing membership', 'audit failure', 'unsaved team'])('checks membership before opening invitations after Team creation with %s', async outcome => {
  const { context, fetch, getElementById } = dashboard('available');
  Object.assign(context, { prompt: () => 'Studio', alert: vi.fn() });
  runInNewContext(script, context);
  fetch.mockResolvedValueOnce(Response.json({ tier: 'team', email: 'owner@example.com', storage: { used: 0, limit: 100 } }))
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(Response.json({}, { status: 404 }));
  getElementById('api-key').value = 'ss_live_fixture';
  await getElementById('login-form').addEventListener.mock.calls[0][1]({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  expect(getElementById('invite-form').hidden).toBe(true);

  if (outcome === 'unsaved team') {
    fetch.mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(Response.json({}, { status: 404 }));
    await runInNewContext('createTeam()', context);
    expect(getElementById('invite-form').hidden).toBe(true);
    expect(getElementById('team-members-loading').innerHTML).toContain('Could not confirm team creation');
    expect(getElementById('team-members-loading').innerHTML).toContain('Create your team');
    return;
  }

  if (outcome === 'lost response') fetch.mockRejectedValueOnce(new Error('Disconnected'));
  else fetch.mockResolvedValueOnce(Response.json({}, { status: outcome === 'audit failure' ? 500 : 409 }));
  fetch.mockResolvedValueOnce(Response.json({ team: { name: 'Studio' }, role: 'owner' }))
    .mockResolvedValueOnce(Response.json({ members: [] }));
  await runInNewContext('createTeam()', context);

  expect(getElementById('team-name').textContent).toBe('Studio');
  expect(getElementById('invite-form').hidden).toBe(false);
  const requests = fetch.mock.calls as [string, RequestInit?][];
  expect(requests.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});

it('guides a paid buyer through the first cloud push and shows the upload on refresh', async () => {
  const { context, getElementById, fetch } = dashboard('available');
  Object.assign(context.document, {
    createElement: () => ({ style: {}, setAttribute: vi.fn(), addEventListener: vi.fn() }),
  });
  getElementById('timeline-track').appendChild = vi.fn();
  runInNewContext(script, context);
  getElementById('api-key').value = 'ss_live_fixture';
  await getElementById('login-form').addEventListener.mock.calls[0][1]({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));

  expect(getElementById('snapshots-empty').style.display).toBe('block');
  const guide = html.split('id="snapshots-empty"')[1].split('<table')[0];
  expect(guide).toMatch(/savestate login[\s\S]*savestate snapshot[\s\S]*savestate cloud push/);

  expect(getElementById('stat-storage').textContent).toBe('0 B');
  fetch.mockResolvedValueOnce(Response.json({ storage: { used: 42, limit: 100 }, items: [
    { key: 'first.saf.enc', size: 42, lastModified: '2026-12-20T00:00:00Z' },
  ] }));
  await runInNewContext('refreshSnapshots()', context);
  expect(getElementById('snapshots-empty').style.display).toBe('none');
  expect(getElementById('snapshots-table').style.display).toBe('table');
  expect(getElementById('snapshots-body').innerHTML).toContain('first.saf.enc');
  expect(getElementById('stat-storage').textContent).toBe('42 B');
  expect(getElementById('storage-fill').style.width).toBe('42%');
});

it('shows a linked team to a Pro buyer without offering team creation', async () => {
  const { context, getElementById, fetch } = dashboard('available');
  fetch.mockResolvedValueOnce(Response.json({ tier: 'pro', storage: { used: 0, limit: 100 } }))
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(Response.json({ team: { name: 'Studio' }, role: 'member' }))
    .mockResolvedValueOnce(Response.json({ members: [
      { role: 'owner', email: 'owner@example.com', invitedAt: '2026-12-01' },
    ] }));
  runInNewContext(script, context);
  getElementById('api-key').value = 'ss_live_fixture';
  await getElementById('login-form').addEventListener.mock.calls[0][1]({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));

  expect(getElementById('team-section').style.display).toBe('block');
  expect(getElementById('tier-badge').textContent).toBe('PRO');
  expect(getElementById('team-name').textContent).toBe('Studio');
  expect(getElementById('team-role').textContent).toBe('member');
  expect(getElementById('team-owner').textContent).toBe('owner@example.com');
  expect(getElementById('invite-form').hidden).toBe(true);
  expect(getElementById('team-audit').hidden).toBe(true);

  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
  await runInNewContext('refreshTeam()', context);
  expect(getElementById('team-section').style.display).toBe('none');
  expect(getElementById('team-members-loading').innerHTML ?? '').not.toContain('Create your team');
});
