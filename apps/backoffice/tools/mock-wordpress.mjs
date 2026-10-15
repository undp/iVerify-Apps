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
 *   POST /__control {"dropNext": true}    the next post creation is carried out but the connection is
 *                                         cut before the answer, as if the network failed
 *   POST /__control {"deletePost": 5}     removes a post as if someone deleted it in WordPress
 *   POST /__control {"seedPost": {"check_id": "555123", "status": "publish"}}
 *                                         adds a post as the Meedan-era publishing made it: it has a
 *                                         check_id field and no story_id
 */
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
    failNext: 0,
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
      log: state.log,
    });
  }
  if (path === '/__reset') {
    reset();
    return send(res, 200, { ok: true });
  }
  if (path === '/__control') {
    const body = await readBody(req);
    if (body.failNext !== undefined) {
      state.failNext = body.failNext;
      state.failStatus = body.status ?? 503;
    }
    if (body.dropNext !== undefined) state.dropNext = body.dropNext;
    if (body.deletePost !== undefined)
      state.posts.delete(Number(body.deletePost));
    if (body.seedPost !== undefined) {
      const { check_id, status = 'publish', ...rest } = body.seedPost;
      const post = {
        id: state.nextId++,
        title: 'Published by Meedan',
        ...rest,
        status,
        fields: { check_id: String(check_id) },
      };
      state.posts.set(post.id, post);
      return send(res, 200, { id: post.id });
    }
    return send(res, 200, { ok: true });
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
  const body =
    req.method === 'GET' || req.method === 'DELETE' ? {} : await readBody(req);

  if (route === '/users/me') return send(res, 200, { id: 3, name: USER });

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
