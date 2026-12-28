#!/usr/bin/env node
/**
 * A stand-in for the WordPress REST API, for trying the publishing bridge without a WordPress site.
 *
 *   node apps/backoffice/tools/mock-wordpress.mjs [port]        (default 4010)
 *
 * Then start the back office with
 *   WORDPRESS_URL=http://localhost:4010 WORDPRESS_USERNAME=publisher WORDPRESS_APP_PASSWORD=secret
 *
 * It keeps everything in memory and understands what the bridge uses: the current user, posts (create,
 * update, trash, restore, find by any custom field, such as story_id or check_id), categories and tags (with WordPress's
 * "term_exists" answer). Control routes, with no sign-in, make it misbehave on purpose:
 *
 *   GET  /__state                         everything it holds
 *   POST /__reset                         forget everything
 *   POST /__control {"failNext": 2, "status": 503}
 *                                         the next 2 API requests answer 503 (any status)
 *   POST /__control {"maxUploadBytes": 1000000}
 *                                         refuses a file upload larger than this with 413, as a site with
 *                                         a small upload limit does (null: no limit)
 *   GET  /uploads/<file name>             gives back an uploaded file, as the site's media address does
 *   POST /__control {"dropNext": true}    the next post creation is carried out but the connection is
 *                                         cut before the answer, as if the network failed
 *   POST /__control {"subscribers": ["a@example.org"]}
 *                                         the addresses the newsletter plugin lists (key: testkey)
 *   POST /__control {"deletePost": 5}     removes a post as if someone deleted it in WordPress
 *   POST /__control {"seedPost": {"check_id": "555123", "status": "publish"}}
 *                                         adds a post as the Meedan-era publishing made it: it has a
 *                                         check_id field and no story_id
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.argv[2]) || 4010;
const USER = process.env.MOCK_WP_USER || 'publisher';
const PASSWORD = process.env.MOCK_WP_PASSWORD || 'secret';

let state;
const reset = () => {
  state = {
    nextId: 100,
    posts: new Map(),
    categories: [{ id: 1, name: 'Uncategorized' }],
    tags: [],
    media: new Map(),
    subscribers: [],
    failNext: 0,
    maxUploadBytes: null,
    failStatus: 503,
    dropNext: false,
    log: [],
  };
};
reset();

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const wpError = (res, status, code, message, data = {}) =>
  send(res, status, { code, message, data: { status, ...data } });

const readRaw = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });

const readBody = (req) =>
  new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => resolve(text ? JSON.parse(text) : {}));
  });

const link = (id) => `http://localhost:${port}/?p=${id}`;
const view = (post) => ({
  id: post.id,
  link: link(post.id),
  status: post.status,
});
const decode = (name) => name.replace(/&amp;/g, '&');

const termsApi = (list, nextId) => ({
  list: (url) => {
    const search = url.searchParams.get('search');
    const perPage = Number(url.searchParams.get('per_page')) || 10;
    const page = Number(url.searchParams.get('page')) || 1;
    const matches = list.filter(
      (t) => !search || t.name.toLowerCase().includes(search.toLowerCase()),
    );
    return matches.slice((page - 1) * perPage, page * perPage);
  },
  create: (res, name) => {
    const existing = list.find(
      (t) => t.name.toLowerCase() === decode(name).toLowerCase(),
    );
    if (existing) {
      return wpError(
        res,
        400,
        'term_exists',
        'A term with the name provided already exists.',
        {
          term_id: existing.id,
        },
      );
    }
    const term = { id: nextId(), name };
    list.push(term);
    return send(res, 201, term);
  },
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const path = url.pathname;

  // ---- control routes
  if (path === '/__state') {
    return send(res, 200, {
      posts: [...state.posts.values()],
      categories: state.categories,
      tags: state.tags,
      // The uploaded files, described (the bytes themselves are not listed)
      media: [...state.media.values()].map(({ data, ...item }) => ({
        ...item,
        bytes: data.length,
        sha256: createHash('sha256').update(data).digest('hex'),
      })),
      log: state.log,
    });
  }
  if (path === '/__reset') {
    reset();
    return send(res, 200, { ok: true });
  }
  if (path === '/__control') {
    const body = await readBody(req);
    if (body.maxUploadBytes !== undefined) {
      state.maxUploadBytes = body.maxUploadBytes;
    }
    if (body.failNext !== undefined) {
      state.failNext = body.failNext;
      state.failStatus = body.status ?? 503;
    }
    if (body.dropNext !== undefined) state.dropNext = body.dropNext;
    if (body.subscribers !== undefined) state.subscribers = body.subscribers;
    if (body.deletePost !== undefined)
      state.posts.delete(Number(body.deletePost));
    if (body.seedPost !== undefined) {
      const { check_id, status = 'publish', ...rest } = body.seedPost;
      const post = {
        id: state.nextId++,
        title: 'Published by Meedan',
        date_gmt: new Date().toISOString().slice(0, 19),
        ...rest,
        status,
        fields: { check_id: String(check_id) },
      };
      state.posts.set(post.id, post);
      return send(res, 200, { id: post.id });
    }
    return send(res, 200, { ok: true });
  }

  // ---- the newsletter plugin's list of subscribers
  if (path === '/wp-json/newsletter/v1/get_subscribers') {
    state.log.push(`${req.method} ${path}${url.search}`);
    const expected = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
    if (req.headers.authorization !== expected) {
      return wpError(
        res,
        401,
        'rest_forbidden',
        'Sorry, you are not allowed to do that.',
      );
    }
    if (url.searchParams.get('api_key') !== 'testkey') {
      return wpError(res, 403, 'invalid_api_key', 'Invalid API key.');
    }
    return send(res, 200, state.subscribers);
  }

  // ---- an uploaded file, at the address the media item gave (no sign-in, as on a site)
  if (req.method === 'GET' && path.startsWith('/uploads/')) {
    const name = decodeURIComponent(path.slice('/uploads/'.length));
    const item = [...state.media.values()].find((m) => m.fileName === name);
    if (!item) return wpError(res, 404, 'rest_no_route', 'No such file');
    res.writeHead(200, {
      'Content-Type': item.mimeType,
      'Content-Length': item.data.length,
    });
    return res.end(item.data);
  }

  // ---- the REST API
  const prefix = '/wp-json/wp/v2';
  if (!path.startsWith(prefix))
    return wpError(res, 404, 'rest_no_route', 'No route was found');

  state.log.push(`${req.method} ${path}${url.search}`);

  if (state.failNext > 0) {
    state.failNext -= 1;
    return wpError(
      res,
      state.failStatus,
      'mock_failure',
      `Mock failure (${state.failStatus})`,
    );
  }

  const expected = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
  if (req.headers.authorization !== expected) {
    return wpError(
      res,
      401,
      'rest_forbidden',
      'Sorry, you are not allowed to do that.',
    );
  }

  const route = path.slice(prefix.length);
  if (route === '/media' && req.method === 'POST') {
    const data = await readRaw(req);
    const disposition = String(req.headers['content-disposition'] ?? '');
    const fileName = /filename="([^"]*)"/.exec(disposition)?.[1];
    if (!fileName || !data.length) {
      return wpError(res, 400, 'rest_upload_no_data', 'No data supplied.');
    }
    if (state.maxUploadBytes !== null && data.length > state.maxUploadBytes) {
      return wpError(
        res,
        413,
        'rest_upload_too_large',
        'The uploaded file exceeds the upload_max_filesize directive.',
      );
    }
    const item = {
      id: state.nextId++,
      fileName,
      mimeType: String(req.headers['content-type'] ?? ''),
      data,
    };
    state.media.set(item.id, item);
    return send(res, 201, {
      id: item.id,
      source_url: `http://localhost:${port}/uploads/${fileName}`,
    });
  }

  // A media item's description (what a picture shows, in words), set after the upload
  const mediaUpdate = /^\/media\/(\d+)$/.exec(route);
  if (mediaUpdate && req.method === 'POST') {
    const item = state.media.get(Number(mediaUpdate[1]));
    if (!item) {
      return wpError(res, 404, 'rest_post_invalid_id', 'Invalid post ID.');
    }
    const update = await readBody(req);
    if (update.alt_text !== undefined) item.altText = String(update.alt_text);
    return send(res, 200, { id: item.id, alt_text: item.altText ?? '' });
  }

  const body =
    req.method === 'GET' || req.method === 'DELETE' ? {} : await readBody(req);

  // Like WordPress, a featured image has to be a media item that exists
  if (
    body.featured_media !== undefined &&
    body.featured_media !== 0 &&
    !state.media.has(body.featured_media)
  ) {
    return wpError(
      res,
      400,
      'rest_invalid_param',
      'Invalid parameter(s): featured_media',
    );
  }

  if (route === '/users/me') return send(res, 200, { id: 3, name: USER });

  if (
    route === '/posts' &&
    req.method === 'GET' &&
    !url.searchParams.get('meta_key')
  ) {
    const after = url.searchParams.get('after');
    const listed = [...state.posts.values()]
      .filter((post) => post.status === 'publish')
      .filter(
        (post) => !after || new Date(`${post.date_gmt}Z`) > new Date(after),
      )
      .sort((a, b) => b.date_gmt.localeCompare(a.date_gmt))
      .slice(0, Number(url.searchParams.get('per_page')) || 10)
      .map((post) => ({
        id: post.id,
        link: link(post.id),
        title: { rendered: String(post.title ?? '').replace(/&/g, '&amp;') },
        date_gmt: post.date_gmt,
        featured_media: post.featured_media ?? 0,
      }));
    return send(res, 200, listed);
  }

  const mediaMatch = route.match(/^\/media\/(\d+)$/);
  if (mediaMatch && req.method === 'GET') {
    const item = state.media.get(Number(mediaMatch[1]));
    if (!item)
      return wpError(res, 404, 'rest_post_invalid_id', 'Invalid post ID.');
    return send(res, 200, {
      source_url: `http://localhost:${port}/uploads/${item.fileName}`,
    });
  }

  if (route === '/posts' && req.method === 'GET') {
    const key = url.searchParams.get('meta_key');
    const value = url.searchParams.get('meta_value');
    const found = [...state.posts.values()].filter(
      (post) => String(post.fields?.[key]) === value,
    );
    return send(
      res,
      200,
      found.slice(0, Number(url.searchParams.get('per_page')) || 10).map(view),
    );
  }

  if (route === '/posts' && req.method === 'POST') {
    const post = {
      id: state.nextId++,
      date_gmt: new Date().toISOString().slice(0, 19),
      ...body,
      status: body.status ?? 'draft',
    };
    state.posts.set(post.id, post);
    if (state.dropNext) {
      state.dropNext = false;
      return req.socket.destroy();
    }
    return send(res, 201, view(post));
  }

  const postMatch = route.match(/^\/posts\/(\d+)$/);
  if (postMatch) {
    const post = state.posts.get(Number(postMatch[1]));
    if (!post)
      return wpError(res, 404, 'rest_post_invalid_id', 'Invalid post ID.');
    if (req.method === 'POST') {
      // Like WordPress, fields that are sent are changed and the others stay
      const { fields, ...rest } = body;
      Object.assign(post, rest);
      if (fields) post.fields = { ...post.fields, ...fields };
      return send(res, 200, view(post));
    }
    if (req.method === 'DELETE') {
      if (url.searchParams.get('force') === 'true') {
        state.posts.delete(post.id);
        return send(res, 200, { deleted: true });
      }
      post.status = 'trash';
      return send(res, 200, view(post));
    }
  }

  const categories = termsApi(state.categories, () => state.nextId++);
  const tags = termsApi(state.tags, () => state.nextId++);
  if (route === '/categories' && req.method === 'GET')
    return send(res, 200, categories.list(url));
  if (route === '/categories' && req.method === 'POST')
    return categories.create(res, body.name);
  if (route === '/tags' && req.method === 'GET')
    return send(res, 200, tags.list(url));
  if (route === '/tags' && req.method === 'POST')
    return tags.create(res, body.name);

  return wpError(
    res,
    404,
    'rest_no_route',
    'No route was found matching the URL and request method.',
  );
});

server.listen(port, () =>
  console.log(`Mock WordPress on http://localhost:${port} (user "${USER}")`),
);
