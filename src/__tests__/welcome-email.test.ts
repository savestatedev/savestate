import { EventEmitter } from 'node:events';

import { afterEach, expect, it, vi } from 'vitest';

import { sendEmail, welcomeEmailHtml } from '../../api/lib/email.js';

const connect = vi.hoisted(() => vi.fn());
vi.mock('node:tls', () => ({ connect }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function mockRelay() {
  vi.useFakeTimers();
  vi.stubEnv('SMTP_PASSWORD', 'fixture');
  const socket = Object.assign(new EventEmitter(), { write: vi.fn(), end: vi.fn() });
  connect.mockImplementationOnce((_port, _host, _opts, ready) => {
    socket.once('secureConnect', ready);
    return socket;
  });
  return socket;
}

it('identifies the welcome email relay during TLS negotiation for SNI routing', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('close');
  await expect(delivery).rejects.toThrow('Connection closed prematurely');

  expect(connect).toHaveBeenLastCalledWith(
    465, 'smtp.purelymail.com',
    expect.objectContaining({ servername: 'smtp.purelymail.com', rejectUnauthorized: true }),
    expect.any(Function),
  );
});

it.each(['Pro', 'Team'])('delivers the %s welcome email over strict 7-bit SMTP with CRLF lines', async plan => {
  const socket = mockRelay();

  const email = 'buyer@example.com';
  const subject = `Welcome to SaveState ${plan} — Your API Key`;
  const html = welcomeEmailHtml({ name: 'Zoë', email, apiKey: 'fixture-key', tier: plan.toLowerCase() });
  const delivery = sendEmail({ to: email, subject, html });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334, 235, 250, 250, 354, 250, 221]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  await delivery;

  const message = socket.write.mock.calls.find(([data]) => data.startsWith('From:'))![0] as string;
  expect(/[^\x00-\x7f]/.test(message)).toBe(false);
  expect(/(?<!\r)\n|\r(?!\n)/.test(message)).toBe(false);
  // Relays can reject messages missing origination headers before inbox delivery.
  const headers = message.split('\r\n\r\n')[0];
  expect(headers).toContain('Date: ' + new Date().toUTCString().replace('GMT', '+0000'));
  expect(headers).toMatch(/^Message-ID: <[a-f0-9-]+@savestate\.dev>$/m);
  const encodedSubject = message.match(/Subject: =\?UTF-8\?B\?(.+?)\?=/i)![1];
  expect(Buffer.from(encodedSubject, 'base64').toString()).toBe(subject);
  const parts = [...message.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/g)];
  expect(parts).toHaveLength(2);
  for (const [, body] of parts) {
    expect(body.split('\r\n').every(line => line.length <= 76)).toBe(true);
    expect(Buffer.from(body, 'base64').toString()).toContain('fixture-key');
  }
  const plain = Buffer.from(parts[0][1], 'base64').toString();
  const lines = plain.split('\r\n');
  const label = lines.findIndex(line => line.trim() === 'Your API Key');
  expect(label).toBeGreaterThanOrEqual(0);
  expect(lines[label + 1]).toBe('fixture-key');
  expect(plain).not.toContain('font-family:');
  expect(Buffer.from(parts[1][1], 'base64').toString().replaceAll('\r\n', '\n')).toBe(html);
});

it.each([true, false])('handles a relay disconnect with welcome email accepted=%s', async accepted => {
  const socket = mockRelay();

  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334, 235, 250, 250, 354]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  if (accepted) socket.emit('data', Buffer.from('250 queued\r\n'));
  socket.emit('close');
  vi.advanceTimersByTime(15_000);

  if (accepted) {
    expect(socket.end).toHaveBeenCalledWith('QUIT\r\n');
    await expect(delivery).resolves.toBeUndefined();
  } else {
    await expect(delivery).rejects.toThrow('Connection closed prematurely');
  }
});

it('keeps delivery retryable when the relay closes before TLS is ready', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('close');
  await expect(delivery).rejects.toThrow('Connection closed prematurely');
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['pro', 'team'])('keeps the %s key and sign-in link visible when a checkout name contains HTML', tier => {
  const html = welcomeEmailHtml({
    name: 'A & B <!--',
    email: 'buyer@example.com',
    apiKey: 'fixture-key',
    tier,
  });

  // An unclosed comment hides the remainder of the message in HTML clients.
  const visible = html.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  expect(visible).toContain('fixture-key');
  expect(visible).toContain('href="https://savestate.dev/dashboard"');
  expect(visible).toContain('Hi A &amp; B &lt;!--');
});

it('does not submit a key email after the SMTP attempt has timed out', async () => {
  const socket = Object.assign(mockRelay(), { destroy: vi.fn() });
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334, 235, 250, 250]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }

  vi.advanceTimersByTime(15_000);
  await expect(delivery).rejects.toThrow('SMTP timeout');
  socket.write.mockClear();
  socket.emit('data', Buffer.from('354 Ready for message\r\n'));
  expect(socket.write).not.toHaveBeenCalled();
  expect(socket.destroy).toHaveBeenCalledOnce();
});

it.each(['\n', '\r\n'])('delivers the key with a trailing %j in SMTP configuration', async ending => {
  const socket = mockRelay();
  vi.stubEnv('SMTP_PASSWORD', ' fixture ' + ending);
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  const expected = Buffer.from(' fixture ').toString('base64') + '\r\n';
  const authenticated = socket.write.mock.calls.at(-1)?.[0] === expected;
  for (const code of authenticated ? [235, 250, 250, 354, 250] : [535]) {
    socket.emit('data', Buffer.from(`${code} reply\r\n`));
  }
  await expect(delivery).resolves.toBeUndefined();
});

it('delivers a paid key to an internationalized domain over ASCII SMTP', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer+pro@bücher.example', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334, 235, 250, 250, 354, 250]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  await delivery;

  const recipient = 'buyer+pro@xn--bcher-kva.example';
  expect(socket.write.mock.calls.find(([line]) => line.startsWith('RCPT TO:'))?.[0]).toBe(`RCPT TO:<${recipient}>\r\n`);
  const message = socket.write.mock.calls.find(([line]) => line.startsWith('From:'))?.[0];
  expect(message).toContain(`\r\nTo: ${recipient}\r\n`);
});

it('rejects a malformed internationalized domain before the relay can receive a key', async () => {
  vi.stubEnv('SMTP_PASSWORD', 'fixture');
  const attempts = connect.mock.calls.length;
  await expect(sendEmail({
    to: 'buyer@bücher.example/path', subject: 'Welcome', html: 'fixture-key',
  })).rejects.toThrow('Invalid recipient domain');
  expect(connect.mock.calls).toHaveLength(attempts);
});

it('requests SMTPUTF8 for a paid buyer with a Unicode mailbox', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'zoë@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from('220 Ready\r\n250-relay\r\n250-SMTPUTF8\r\n250 AUTH LOGIN\r\n'));
  for (const code of [334, 334, 235, 250, 250, 354, 250]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  await delivery;
  expect(socket.write).toHaveBeenCalledWith('MAIL FROM:<noreply@savestate.dev> SMTPUTF8\r\n');
  expect(socket.write).toHaveBeenCalledWith('RCPT TO:<zoë@example.com>\r\n');
});

it('keeps Unicode mailbox delivery retryable if SMTPUTF8 is unavailable', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'zoë@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from('220 Ready\r\n250-relay\r\n250 AUTH LOGIN\r\n'));
  socket.emit('close');
  await expect(delivery).rejects.toThrow('SMTPUTF8');
  expect(socket.write).toHaveBeenCalledTimes(1);
});

it('delivers the paid key when the TLS relay offers only AUTH PLAIN', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from('220 Ready\r\n250-relay\r\n250-AUTH PLAIN\r\n250 SIZE 500000\r\n'));

  const response = Buffer.from('\0noreply@savestate.dev\0fixture').toString('base64');
  const authenticated = socket.write.mock.calls.at(-1)?.[0] === `AUTH PLAIN ${response}\r\n`;
  for (const code of authenticated ? [235, 250, 250, 354, 250] : [504]) {
    socket.emit('data', Buffer.from(`${code} reply\r\n`));
  }
  await expect(delivery).resolves.toBeUndefined();
  expect(socket.write).toHaveBeenCalledWith('RCPT TO:<buyer@example.com>\r\n');
  expect(socket.write).toHaveBeenCalledWith(expect.stringContaining('Subject: Welcome'));
});

it('keeps LOGIN when both methods are offered and waits for authentication before sending', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from('220 Ready\r\n250-relay\r\n250 AUTH PLAIN LOGIN\r\n'));
  expect(socket.write).toHaveBeenLastCalledWith('AUTH LOGIN\r\n');
  socket.emit('data', Buffer.from('334 Username\r\n334 Password\r\n334 More\r\n'));
  await expect(delivery).rejects.toThrow('did not confirm authentication');
  expect(socket.write).not.toHaveBeenCalledWith(expect.stringContaining('MAIL FROM:'));
});

it.each([
  '502 5.5.1 Command not implemented',
  '504 5.5.4 Unsupported authentication mechanism',
])('delivers the paid key when advertised LOGIN returns %s', async (reply) => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from('220 Ready\r\n250-relay\r\n250 AUTH LOGIN PLAIN\r\n'));
  socket.emit('data', Buffer.from(`${reply}\r\n`));

  const response = Buffer.from('\0noreply@savestate.dev\0fixture').toString('base64');
  const usedPlain = socket.write.mock.calls.at(-1)?.[0] === `AUTH PLAIN ${response}\r\n`;
  if (usedPlain) socket.emit('data', Buffer.from('235 OK\r\n250 OK\r\n250 OK\r\n354 Ready\r\n250 Queued\r\n'));
  socket.emit('close');
  await expect(delivery).resolves.toBeUndefined();
  expect(usedPlain).toBe(true);
  expect(socket.write).toHaveBeenCalledWith('RCPT TO:<buyer@example.com>\r\n');
});

it.each([
  ['LOGIN', '502 Command not implemented'],
  ['LOGIN PLAIN', '334 Username\r\n502 Rejected'],
  ['LOGIN', '504 Unsupported mechanism'],
  ['LOGIN PLAIN', '535 Invalid credentials'],
  ['LOGIN PLAIN', '334 Username\r\n334 Password\r\n504 Rejected'],
])('stops delivery for AUTH %s with %s', async (methods, reply) => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  socket.emit('data', Buffer.from(`220 Ready\r\n250 AUTH ${methods}\r\n${reply}\r\n`));
  socket.emit('close');
  await expect(delivery).rejects.toThrow('SMTP error');
  const retried = socket.write.mock.calls.some(([command]) => command.startsWith('AUTH PLAIN '));
  expect(retried).toBe(false);
});

it('keeps paid key delivery retryable when DATA never receives a 354 invitation', async () => {
  const socket = mockRelay();
  const delivery = sendEmail({ to: 'buyer@example.com', subject: 'Welcome', html: 'fixture-key' });
  socket.emit('secureConnect');
  for (const code of [220, 250, 334, 334, 235, 250, 250]) {
    socket.emit('data', Buffer.from(`${code} OK\r\n`));
  }
  // A duplicate acknowledgement must not authorize sending the key or count as delivery.
  socket.emit('data', Buffer.from('250 OK\r\n250 OK\r\n'));
  await expect(delivery).rejects.toThrow('SMTP relay did not request message data');
  expect(socket.write).toHaveBeenLastCalledWith('DATA\r\n');
});
