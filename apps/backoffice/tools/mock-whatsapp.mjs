/**
 * A stand-in for the WhatsApp Cloud API (the Meta Graph API), for trying the tipline without Meta.
 *
 *   node apps/backoffice/tools/mock-whatsapp.mjs [port]                       (default 4040)
 *
 * Start the back office with
 *   WHATSAPP_GRAPH_URL=http://localhost:4040 WHATSAPP_API_VERSION=v21.0 WHATSAPP_PHONE_NUMBER_ID=1055 \
 *   WHATSAPP_ACCESS_TOKEN=test-token WHATSAPP_VERIFY_TOKEN=verify-me WHATSAPP_APP_SECRET=app-secret
 *
 * What it answers like Meta:
 *   GET  /v21.0/<phone number id>?fields=...   the number's details
 *   POST /v21.0/<phone number id>/messages     keeps the message that is sent to a person
 *   GET  /v21.0/<media id>                     the address of a file, which it serves under /files/<media id>
 * And what only it has, to look at what happened:
 *   GET    /sent                               every message the back office sent, oldest first
 *   DELETE /sent                               forgets them
 *   POST   /send-to-webhook?url=...&secret=... signs the JSON body it is given with the secret and posts it to the
 *                                              back office's webhook, as Meta would, and answers with the result
 */
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 4040);
const sent = [];

const read = (request) =>
  new Promise((resolve) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks)));
  });
const reply = (response, status, body, type = 'application/json') => {
  response.writeHead(status, { 'content-type': type });
  response.end(
    typeof body === 'string' || Buffer.isBuffer(body)
      ? body
      : JSON.stringify(body),
  );
};

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${port}`);
  const token = request.headers.authorization;
  if (url.pathname.startsWith('/v') && token !== 'Bearer test-token') {
    return reply(response, 401, {
      error: { message: 'Invalid OAuth access token' },
    });
  }
  if (url.pathname === '/sent') {
    if (request.method === 'DELETE') sent.length = 0;
    return reply(response, 200, sent);
  }
  if (url.pathname === '/send-to-webhook' && request.method === 'POST') {
    const body = await read(request);
    const signature = `sha256=${createHmac(
      'sha256',
      url.searchParams.get('secret') ?? '',
    )
      .update(body)
      .digest('hex')}`;
    const result = await fetch(url.searchParams.get('url'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signature,
      },
      body,
    });
    return reply(response, 200, {
      status: result.status,
      body: await result.text(),
    });
  }
  const files = /^\/files\/(.+)$/.exec(url.pathname);
  if (files)
    return reply(response, 200, Buffer.from(`file ${files[1]}`), 'image/jpeg');

  const messages = /^\/v[\d.]+\/([^/]+)\/messages$/.exec(url.pathname);
  if (messages && request.method === 'POST') {
    sent.push(JSON.parse((await read(request)).toString()));
    return reply(response, 200, {
      messages: [{ id: `wamid.out.${sent.length}` }],
    });
  }
  const one = /^\/v[\d.]+\/([^/]+)$/.exec(url.pathname);
  if (one && request.method === 'GET') {
    if (one[1] === '1055') {
      return reply(response, 200, {
        display_phone_number: '+232 30 968 702',
        verified_name: 'iVerify Test',
        id: '1055',
      });
    }
    return reply(response, 200, {
      url: `http://localhost:${port}/files/${one[1]}`,
      mime_type: 'image/jpeg',
      id: one[1],
    });
  }
  reply(response, 404, {
    error: { message: `No such thing: ${url.pathname}` },
  });
}).listen(port, () =>
  console.log(`Mock WhatsApp (Graph API) on http://localhost:${port}`),
);
