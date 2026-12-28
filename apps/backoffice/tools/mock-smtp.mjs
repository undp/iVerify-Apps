#!/usr/bin/env node
/**
 * A stand-in mail server, for trying the emails the back office sends without sending any.
 *
 *   node apps/backoffice/tools/mock-smtp.mjs [smtp port] [control port]      (default 4025 and 4026)
 *
 * Then start the back office with
 *   MAIL_HOST=localhost MAIL_PORT=4025 MAIL_FROM="iVerify <no-reply@example.org>"
 *
 * It accepts every message and keeps it in memory, with no sign-in and no encryption. Over HTTP on the
 * control port:
 *
 *   GET  /messages     every message received: its envelope sender and recipients (the ones in
 *                      Bcc appear here only), its headers and its readable text and HTML
 *   POST /reset        forget everything
 *   POST /fail-next    refuse the next message (so the sender sees a failure)
 */
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';

const smtpPort = Number(process.argv[2]) || 4025;
const controlPort = Number(process.argv[3]) || smtpPort + 1;

let messages = [];
let failNext = false;

/** Undoes quoted-printable encoding, which is how the mail library writes non-ASCII text. */
const fromQuotedPrintable = (text) =>
  Buffer.from(
    text
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-F]{2})/gi, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16)),
      ),
    'latin1',
  ).toString('utf8');

/** Splits a raw message into its headers and its readable parts. */
function parse(raw) {
  const [head, ...rest] = raw.split(/\r?\n\r?\n/);
  const unfolded = head.replace(/\r?\n[ \t]+/g, ' ');
  const headers = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at > 0)
      headers[line.slice(0, at).toLowerCase()] = line.slice(at + 1).trim();
  }
  const body = rest.join('\n\n');
  const boundary = /boundary="?([^";]+)"?/i.exec(
    headers['content-type'] ?? '',
  )?.[1];
  const parts = boundary
    ? body
        .split(`--${boundary}`)
        .slice(1)
        .filter((part) => !part.startsWith('--'))
        .map((part) => {
          const [partHead, ...partBody] = part
            .replace(/^\r?\n/, '')
            .split(/\r?\n\r?\n/);
          const type = /content-type:\s*([^;\r\n]+)/i
            .exec(partHead)?.[1]
            ?.trim();
          const encoding = /content-transfer-encoding:\s*(\S+)/i
            .exec(partHead)?.[1]
            ?.toLowerCase();
          let content = partBody.join('\n\n');
          if (encoding === 'quoted-printable')
            content = fromQuotedPrintable(content);
          if (encoding === 'base64')
            content = Buffer.from(content, 'base64').toString('utf8');
          return { type, content };
        })
    : [
        {
          type: (headers['content-type'] ?? 'text/plain').split(';')[0],
          content: body,
        },
      ];
  return {
    headers,
    text: parts.find((part) => part.type === 'text/plain')?.content ?? '',
    html: parts.find((part) => part.type === 'text/html')?.content ?? '',
  };
}

const smtp = createServer((socket) => {
  let from = null;
  let recipients = [];
  let data = null;
  let buffer = '';
  const reply = (line) => socket.write(`${line}\r\n`);

  reply('220 mock-smtp ready');
  socket.on('data', (chunk) => {
    buffer += chunk.toString('latin1');
    for (;;) {
      if (data !== null) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end === -1) return;
        data = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        const raw = data.replace(/^\.\./gm, '.');
        data = null;
        if (failNext) {
          failNext = false;
          reply('554 Transaction failed: refused on purpose');
        } else {
          messages.push({ from, recipients, ...parse(raw) });
          reply('250 OK queued');
        }
        from = null;
        recipients = [];
        continue;
      }
      const eol = buffer.indexOf('\r\n');
      if (eol === -1) return;
      const line = buffer.slice(0, eol);
      buffer = buffer.slice(eol + 2);
      const command = line.slice(0, 4).toUpperCase();
      if (command === 'EHLO' || command === 'HELO') {
        reply('250-mock-smtp');
        reply('250 8BITMIME');
      } else if (command === 'MAIL') {
        from = /<([^>]*)>/.exec(line)?.[1] ?? '';
        reply('250 OK');
      } else if (command === 'RCPT') {
        recipients.push(/<([^>]*)>/.exec(line)?.[1] ?? '');
        reply('250 OK');
      } else if (command === 'DATA') {
        data = '';
        reply('354 End data with <CR><LF>.<CR><LF>');
      } else if (command === 'RSET' || command === 'NOOP') {
        from = null;
        recipients = [];
        reply('250 OK');
      } else if (command === 'QUIT') {
        reply('221 Bye');
        socket.end();
        return;
      } else {
        reply('502 Command not implemented');
      }
    }
  });
  socket.on('error', () => {
    // A client that hangs up in the middle is of no interest here
  });
});

const control = createHttpServer((req, res) => {
  const send = (body) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.url === '/messages') return send(messages);
  if (req.url === '/reset') {
    messages = [];
    failNext = false;
    return send({ ok: true });
  }
  if (req.url === '/fail-next') {
    failNext = true;
    return send({ ok: true });
  }
  res.writeHead(404);
  res.end();
});

smtp.listen(smtpPort, () =>
  console.log(`mock SMTP on ${smtpPort}, control on ${controlPort}`),
);
control.listen(controlPort);
