#!/usr/bin/env node
/**
 * A stand-in for S3, for trying how the back office keeps files without an AWS account.
 *
 *   node apps/backoffice/tools/mock-s3.mjs [port]            (default 4030)
 *
 * Then start the back office with
 *   S3_BUCKET=media S3_ENDPOINT=http://localhost:4030 S3_FORCE_PATH_STYLE=true \
 *   AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=y
 *
 * It understands the four calls the back office makes (put, get, head and delete an object, addressed as
 * /bucket/key) and keeps the files in memory. It does not check signatures. Control routes:
 *
 *   GET  /__objects                 every file held: its key, size, type and a hash of its content
 *   POST /__reset                   forget everything
 *   POST /__fail {"next": 2, "status": 503}
 *                                   the next 2 requests are refused with that status
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.argv[2]) || 4030;

let objects = new Map();
let failNext = 0;
let failStatus = 503;

const readRaw = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });

const xmlError = (res, status, code, message) => {
  res.writeHead(status, { 'Content-Type': 'application/xml' });
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${message}</Message></Error>`,
  );
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);

  if (url.pathname === '/__objects') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify(
        [...objects.entries()].map(([key, { data, contentType }]) => ({
          key,
          bytes: data.length,
          contentType,
          sha256: createHash('sha256').update(data).digest('hex'),
        })),
      ),
    );
  }
  if (url.pathname === '/__reset') {
    objects = new Map();
    failNext = 0;
    res.writeHead(200);
    return res.end('{}');
  }
  if (url.pathname === '/__fail') {
    const body = JSON.parse((await readRaw(req)).toString() || '{}');
    failNext = body.next ?? 1;
    failStatus = body.status ?? 503;
    res.writeHead(200);
    return res.end('{}');
  }

  // Objects are addressed /bucket/key; the bucket is not checked
  const key = decodeURIComponent(url.pathname.split('/').slice(2).join('/'));
  const body = req.method === 'PUT' ? await readRaw(req) : null;

  if (failNext > 0) {
    failNext -= 1;
    return xmlError(res, failStatus, 'ServiceUnavailable', 'Mock failure');
  }

  if (req.method === 'PUT') {
    objects.set(key, {
      data: body,
      contentType: req.headers['content-type'] ?? 'application/octet-stream',
    });
    res.writeHead(200, { ETag: '"mock"' });
    return res.end();
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    const object = objects.get(key);
    if (!object) {
      if (req.method === 'HEAD') {
        res.writeHead(404);
        return res.end();
      }
      return xmlError(
        res,
        404,
        'NoSuchKey',
        'The specified key does not exist.',
      );
    }
    res.writeHead(200, {
      'Content-Type': object.contentType,
      'Content-Length': object.data.length,
      ETag: '"mock"',
    });
    return res.end(req.method === 'HEAD' ? undefined : object.data);
  }
  if (req.method === 'DELETE') {
    objects.delete(key);
    res.writeHead(204);
    return res.end();
  }
  res.writeHead(405);
  res.end();
}).listen(port, () => console.log(`mock S3 on ${port}`));
