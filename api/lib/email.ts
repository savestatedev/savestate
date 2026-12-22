/**
 * SaveState Email Service
 *
 * Sends transactional emails via PurelyMail SMTP.
 * Uses the built-in Node.js approach with nodemailer-compatible raw SMTP.
 */

const SMTP_HOST = 'smtp.purelymail.com';
const SMTP_PORT = 465; // SSL
const SMTP_USER = 'noreply@savestate.dev';
// SMTP_PASS from env: SMTP_PASSWORD

import { domainToASCII } from 'node:url';
import { connect as tlsConnect } from 'node:tls';
import { randomUUID } from 'node:crypto';

// SMTP does not negotiate 8BITMIME. Encode UTF-8 before sending over the wire.
function encodeBody(value: string): string {
  const bytes = Buffer.from(value.replace(/\r\n?|\n/g, '\r\n'));
  return bytes.toString('base64').match(/.{1,76}/g)?.join('\r\n') ?? '';
}

function encodeSubject(value: string): string {
  if (/^[ -~]*$/.test(value)) return value;

  // Keep each encoded word under 75 characters without splitting a UTF-8 character.
  const words: string[] = [];
  let part = '';
  for (const char of value) {
    if (Buffer.byteLength(part + char) > 45) {
      words.push(part);
      part = '';
    }
    part += char;
  }
  words.push(part);
  return words.map(word => '=?UTF-8?B?' + Buffer.from(word).toString('base64') + '?=').join('\r\n ');
}

/**
 * Send an email via raw SMTP over TLS.
 * Zero dependencies — uses Node.js built-in TLS.
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<void> {
  // Deployment tools can append a line ending. Spaces may belong to the password.
  const password = process.env.SMTP_PASSWORD?.replace(/[\r\n]+$/, '');
  if (!password) {
    throw new Error('SMTP_PASSWORD is required for email delivery');
  }

  const { subject, html, text } = params;
  // Avoid requiring SMTPUTF8 for an internationalized domain alone,
  // keeping the buyer's mailbox and plus tag intact in both recipient fields.
  const at = params.to.lastIndexOf('@');
  let to = params.to;
  if (at > 0 && /[^\x00-\x7f]/.test(to.slice(at + 1))) {
    const domain = to.slice(at + 1);
    // URL host parsing can silently discard a path or decode percent escapes.
    const ascii = /[\s%/?#\\]/.test(domain) ? '' : domainToASCII(domain);
    if (!ascii) throw new Error('Invalid recipient domain');
    to = to.slice(0, at + 1) + ascii;
  }

  const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const message = [
    `From: "SaveState" <${SMTP_USER}>`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@savestate.dev>`,
    `To: ${to}`,
    `Subject: ${encodeSubject(subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    encodeBody(text || htmlToText(html)),
    `--${boundary}`,
    `Content-Type: text/html; charset=utf-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    encodeBody(html),
    `--${boundary}--`,
  ].join('\r\n');

  await smtpSend({
    host: SMTP_HOST,
    port: SMTP_PORT,
    user: SMTP_USER,
    pass: password,
    from: SMTP_USER,
    to,
    data: message,
  });
}

/** Strip HTML tags for plain text fallback */
function htmlToText(html: string): string {
  return html
    // Keep template CSS out of the inbox and the key on a copyable line.
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

/**
 * Raw SMTP over TLS — zero dependencies.
 */
function smtpSend(opts: {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string;
  data: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const needsUtf8 = /[^\x00-\x7f]/.test(opts.to);
    let supportsUtf8 = false;
    const authMethods = new Set<string>();
    let step = 0;
    let stopped = false;
    // tls.connect needs an explicit SNI name so a shared relay can select its certificate.
    const socket = tlsConnect(opts.port, opts.host, {
      servername: opts.host,
      rejectUnauthorized: true,
    }, () => {
      let buffer = '';
      const authenticatePlain = (): void => {
        const response = Buffer.from(`\0${opts.user}\0${opts.pass}`).toString('base64');
        socket.write(`AUTH PLAIN ${response}\r\n`);
        step = 4;
      };

      socket.on('data', (chunk) => {
        if (stopped) return;
        buffer += chunk.toString();
        if (!buffer.includes('\r\n')) return;

        const lines = buffer.split('\r\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const code = parseInt(line.slice(0, 3));
          // Some relays advertise LOGIN but reject the mechanism before
          // prompting. Never retry credentials after a failed login.
          if (step === 2 && (code === 502 || code === 504) && authMethods.has('PLAIN')) {
            if (line[3] !== '-') authenticatePlain();
            continue;
          }
          if (code >= 400) {
            socket.end();
            return reject(new Error(`SMTP error: ${line}`));
          }

          // EHLO extensions can appear before the final reply line.
          if (step === 1 && /^250[- ]SMTPUTF8\s*$/i.test(line)) supportsUtf8 = true;

          if (step === 1 && /^250[- ]AUTH[ =]/i.test(line)) {
            for (const method of line.slice(9).trim().toUpperCase().split(/\s+/)) {
              authMethods.add(method);
            }
          }

          // Multi-line responses (e.g., 250-PIPELINING)
          if (line[3] === '-') continue;

          switch (step) {
            case 0: // greeting
              socket.write(`EHLO savestate.dev\r\n`);
              step = 1;
              break;
            case 1: // EHLO response
              if (needsUtf8 && !supportsUtf8) {
                socket.end();
                return reject(new Error('Recipient requires SMTPUTF8 support'));
              }
              // PLAIN sends both fields in one response over the verified TLS connection.
              if (authMethods.has('PLAIN') && !authMethods.has('LOGIN')) {
                authenticatePlain();
                break;
              }
              socket.write(`AUTH LOGIN\r\n`);
              step = 2;
              break;
            case 2: // Username prompt
              socket.write(Buffer.from(opts.user).toString('base64') + '\r\n');
              step = 3;
              break;
            case 3: // Password prompt
              socket.write(Buffer.from(opts.pass).toString('base64') + '\r\n');
              step = 4;
              break;
            case 4:
              if (code !== 235) {
                socket.end();
                return reject(new Error('SMTP relay did not confirm authentication'));
              }
              socket.write(`MAIL FROM:<${opts.from}>${needsUtf8 ? ' SMTPUTF8' : ''}\r\n`);
              step = 5;
              break;
            case 5: // MAIL OK
              socket.write(`RCPT TO:<${opts.to}>\r\n`);
              step = 6;
              break;
            case 6: // RCPT OK
              socket.write(`DATA\r\n`);
              step = 7;
              break;
            case 7: // DATA ready
              // Only 354 switches the relay from commands to message content.
              if (code !== 354) {
                stopped = true;
                socket.end();
                return reject(new Error('SMTP relay did not request message data'));
              }
              socket.write(opts.data + '\r\n.\r\n');
              step = 8;
              break;
            case 8:
              // A final 250 transfers responsibility to the relay. Retrying on
              // a lost QUIT response would send the buyer another key email.
              if (code !== 250) {
                socket.end();
                return reject(new Error('SMTP relay did not confirm message acceptance'));
              }
              step = 9;
              clearTimeout(timeout);
              socket.end('QUIT\r\n');
              return resolve();
          }
        }
      });
    });

    socket.on('error', reject);

    // Stop pending writes and ignore late replies once the webhook can retry.
    const timeout = setTimeout(() => {
      stopped = true;
      socket.destroy();
      reject(new Error('SMTP timeout'));
    }, 15000);
    socket.once('close', () => {
      clearTimeout(timeout);
      if (step < 9) reject(new Error('Connection closed prematurely'));
    });
  });
}

// ─── Email Templates ─────────────────────────────────────────

export function welcomeEmailHtml(params: {
  name?: string;
  email: string;
  apiKey: string;
  tier: string;
}): string {
  // Checkout names are plain text. Markup here can hide the key that follows.
  const name = params.name?.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const greeting = name ? `Hi ${name}` : 'Hi there';
  const tierName = params.tier === 'team' ? 'Team' : 'Pro';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0a; color: #e0e0e0; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
    .logo { font-size: 28px; font-weight: bold; color: #03C1DF; margin-bottom: 30px; }
    .card { background: #1a1a1a; border: 1px solid #333; border-radius: 12px; padding: 30px; margin: 20px 0; }
    .api-key { background: #0d1117; border: 1px solid #03C1DF; border-radius: 8px; padding: 16px; font-family: 'SF Mono', Monaco, monospace; font-size: 14px; color: #03C1DF; word-break: break-all; margin: 16px 0; }
    .step { margin: 12px 0; }
    .step code { background: #0d1117; padding: 2px 8px; border-radius: 4px; font-family: 'SF Mono', Monaco, monospace; font-size: 13px; color: #9BCDE4; }
    .badge { display: inline-block; background: #03C1DF; color: #000; font-weight: 600; font-size: 12px; padding: 4px 10px; border-radius: 20px; text-transform: uppercase; }
    h1 { color: #fff; font-size: 24px; margin-top: 0; }
    h2 { color: #fff; font-size: 18px; }
    a { color: #03C1DF; text-decoration: none; }
    .footer { color: #666; font-size: 13px; margin-top: 40px; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">⏸ SaveState</div>

    <h1>${greeting}, welcome to SaveState ${tierName}! 🎉</h1>

    <p>Your AI identity backup system is ready. Here's your API key:</p>

    <div class="card">
      <h2>Your API Key</h2>
      <div class="api-key">${params.apiKey}</div>
      <p style="color: #999; font-size: 13px;">Keep this secret. It grants access to your SaveState account and cloud storage.</p>
    </div>

    <div class="card">
      <h2>Sign in to SaveState</h2>
      <p>Open <a href="https://savestate.dev/dashboard">https://savestate.dev/dashboard</a> and paste the key above to sign in.</p>
      <p>To use the CLI, run these commands in the same project directory. Keep your API key and the .savestate directory out of version control.</p>
      <div class="step"><strong>1.</strong> Install the CLI with <code>npm install -g @savestate/cli</code>.</div>
      <div class="step"><strong>2.</strong> Run <code>savestate init</code> if this project is new to SaveState.</div>
      <div class="step"><strong>3.</strong> Run <code>savestate login</code> and paste your API key at the prompt.</div>
      <div class="step"><strong>4.</strong> Run <code>savestate snapshot --full</code> so your first cloud backup can be restored without earlier snapshots. Copy the ID shown when it finishes.</div>
      <div class="step"><strong>5.</strong> Replace <code>SNAPSHOT_ID</code> with that ID in <code>savestate cloud push --id SNAPSHOT_ID</code>. Run the command, then refresh the <a href="https://savestate.dev/dashboard">dashboard</a> and look for that ID.</div>
    </div>

    <div class="card">
      <h2>Your ${tierName} Plan Includes</h2>
      <p>
        ${params.tier === 'team'
          ? '✅ Cloud storage (50GB) · ✅ All adapters · ✅ Auto-backups · ✅ Shared team backups · ✅ SSO · ✅ Priority support'
          : '✅ Cloud storage (10GB) · ✅ All adapters · ✅ Auto-backups · ✅ Search across snapshots · ✅ Web dashboard · ✅ Email alerts'}
      </p>
    </div>

    <p>Questions? Reply to this email or visit <a href="https://savestate.dev">savestate.dev</a>.</p>

    <div class="footer">
      <p>SaveState — Time Machine for AI</p>
      <p>You're receiving this because you signed up at savestate.dev</p>
    </div>
  </div>
</body>
</html>`;
}
