import { WordPressClient, WordPressError } from './wordpress.client';

const settings = {
  url: 'https://example.org',
  username: 'publisher',
  applicationPassword: 'abcd efgh',
  timeoutSeconds: 30,
};

const client = (overrides: object = {}) =>
  new WordPressClient({
    get: () => ({ ...settings, ...overrides }),
  } as never);

const answer = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
  });

describe('WordPressClient', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  const lastCall = () => {
    const [address, init] = fetchMock.mock.calls.at(-1);
    return { url: new URL(address), init };
  };

  describe('requests', () => {
    it('signs in with the application password and sends JSON', async () => {
      fetchMock.mockResolvedValue(
        answer({ id: 7, link: 'x', status: 'publish' }),
      );
      await client().createPost({ title: 'A' });

      const { url, init } = lastCall();
      expect(url.href).toBe('https://example.org/wp-json/wp/v2/posts');
      expect(init.method).toBe('POST');
      expect(init.headers.Authorization).toBe(
        `Basic ${Buffer.from('publisher:abcd efgh').toString('base64')}`,
      );
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(JSON.parse(init.body)).toEqual({ title: 'A' });
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('does not send a body or a content type with a GET', async () => {
      fetchMock.mockResolvedValue(answer({ id: 1 }));
      await client().currentUser();
      const { url, init } = lastCall();
      expect(url.pathname).toBe('/wp-json/wp/v2/users/me');
      expect(init.body).toBeUndefined();
      expect(init.headers['Content-Type']).toBeUndefined();
    });

    it('refuses to call anything when it is not set up, without asking WordPress', async () => {
      const error = await client({ url: undefined })
        .currentUser()
        .catch((e) => e);
      expect(error).toBeInstanceOf(WordPressError);
      expect(error.code).toBe('not_configured');
      expect(error.retryable).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['url', { url: undefined }],
      ['username', { username: '' }],
      ['password', { applicationPassword: undefined }],
    ])('is not configured without the %s', (_name, override) => {
      expect(client(override).isConfigured()).toBe(false);
      expect(client().isConfigured()).toBe(true);
    });
  });

  describe('errors', () => {
    it('reads the code, message and data WordPress sends', async () => {
      fetchMock.mockResolvedValue(
        answer(
          { code: 'rest_forbidden', message: 'Sorry', data: { status: 401 } },
          401,
        ),
      );
      const error = await client()
        .currentUser()
        .catch((e) => e);
      expect(error).toMatchObject({
        message: 'Sorry',
        status: 401,
        code: 'rest_forbidden',
        data: { status: 401 },
      });
      expect(error.retryable).toBe(false);
    });

    it('copes with an answer that is not JSON, such as a proxy error page', async () => {
      fetchMock.mockResolvedValue(answer('<html>Bad gateway</html>', 502));
      const error = await client()
        .currentUser()
        .catch((e) => e);
      expect(error).toMatchObject({ message: 'HTTP 502', status: 502 });
      expect(error.retryable).toBe(true);
    });

    it('treats no answer as something to try again', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      const error = await client()
        .currentUser()
        .catch((e) => e);
      expect(error.status).toBeNull();
      expect(error.message).toBe(
        'WordPress could not be reached: fetch failed',
      );
      expect(error.retryable).toBe(true);
    });

    it('says when it timed out', async () => {
      const timeout = new Error('timed out');
      timeout.name = 'TimeoutError';
      fetchMock.mockRejectedValue(timeout);
      const error = await client({ timeoutSeconds: 12 })
        .currentUser()
        .catch((e) => e);
      expect(error.message).toBe(
        'WordPress could not be reached: no answer within 12 seconds',
      );
    });

    it.each([
      [null, true],
      [400, false],
      [401, false],
      [403, false],
      [404, false],
      [408, true],
      [429, true],
      [500, true],
      [503, true],
    ])('status %p: try again later is %p', (status, retryable) => {
      expect(new WordPressError('x', status).retryable).toBe(retryable);
    });
  });

  describe('posts', () => {
    it('finds a post by its story ID field in any status, trash included', async () => {
      fetchMock.mockResolvedValue(
        answer([{ id: 9, link: 'https://example.org/p', status: 'trash' }]),
      );
      const post = await client().findPostByField('story_id', 'STORY-2026-001');
      expect(post).toEqual({
        id: 9,
        link: 'https://example.org/p',
        status: 'trash',
      });
      const { url } = lastCall();
      expect(url.searchParams.get('meta_key')).toBe('story_id');
      expect(url.searchParams.get('meta_value')).toBe('STORY-2026-001');
      expect(url.searchParams.get('status')).toContain('trash');
    });

    it('gives null when there is no such post: an empty answer and a 404 mean the same', async () => {
      fetchMock.mockResolvedValueOnce(answer([]));
      await expect(
        client().findPostByField('story_id', 'x'),
      ).resolves.toBeNull();
      fetchMock.mockResolvedValueOnce(
        answer({ code: 'rest_no_route', message: 'No route' }, 404),
      );
      await expect(
        client().findPostByField('story_id', 'x'),
      ).resolves.toBeNull();
    });

    it('can search any field, and passes on other failures', async () => {
      fetchMock.mockResolvedValueOnce(answer([]));
      await client().findPostByField('check_id', '555123');
      expect(lastCall().url.searchParams.get('meta_key')).toBe('check_id');
      expect(lastCall().url.searchParams.get('meta_value')).toBe('555123');

      fetchMock.mockResolvedValueOnce(answer({ message: 'Down' }, 503));
      await expect(
        client().findPostByField('story_id', 'x'),
      ).rejects.toMatchObject({ status: 503, retryable: true });
    });

    it('rejects a returned post whose acf/fields/meta does not match the searched field', async () => {
      fetchMock.mockResolvedValueOnce(
        answer([
          {
            id: 9,
            link: 'https://example.org/p',
            status: 'publish',
            acf: { story_id: 'STORY-2026-999' },
          },
        ]),
      );
      await expect(
        client().findPostByField('story_id', 'STORY-2026-001'),
      ).resolves.toBeNull();

      fetchMock.mockResolvedValueOnce(
        answer([
          {
            id: 9,
            link: 'https://example.org/p',
            status: 'publish',
            acf: false,
          },
        ]),
      );
      await expect(
        client().findPostByField('story_id', 'STORY-2026-001'),
      ).resolves.toBeNull();

      fetchMock.mockResolvedValueOnce(
        answer([
          {
            id: 9,
            link: 'https://example.org/p',
            status: 'publish',
            fields: { story_id: 'STORY-2026-001' },
          },
        ]),
      );
      await expect(
        client().findPostByField('story_id', 'STORY-2026-001'),
      ).resolves.toMatchObject({ id: 9 });
    });

    it('uploads an image to the media library as the file itself', async () => {
      fetchMock.mockResolvedValue(answer({ id: 31 }));
      const bytes = Buffer.from([1, 2, 3, 4]);
      await expect(
        client().uploadMedia(bytes, 'story 2026/001.jpg', 'image/jpeg'),
      ).resolves.toEqual({ id: 31 });

      const { url, init } = lastCall();
      expect(url.pathname).toBe('/wp-json/wp/v2/media');
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe('image/jpeg');
      expect(init.headers['Content-Disposition']).toBe(
        'attachment; filename="story_2026_001.jpg"',
      );
      expect(Buffer.from(init.body)).toEqual(bytes);
    });

    it('gives back where the site shows an uploaded file', async () => {
      fetchMock.mockResolvedValue(
        answer({ id: 32, source_url: 'https://example.org/uploads/a.mp4' }),
      );
      await expect(
        client().uploadMedia(Buffer.from([1]), 'a.mp4', 'video/mp4'),
      ).resolves.toEqual({
        id: 32,
        source_url: 'https://example.org/uploads/a.mp4',
      });
    });

    it('waits at least five minutes for an upload, whatever the usual wait is, and no longer than usual for anything else', async () => {
      const timeout = jest.spyOn(AbortSignal, 'timeout');
      // A new answer each time: one can only be read once
      fetchMock.mockImplementation(async () => answer({ id: 1 }));
      await client({ timeoutSeconds: 30 }).uploadMedia(
        Buffer.from([1]),
        'a.mp4',
        'video/mp4',
      );
      expect(timeout).toHaveBeenLastCalledWith(300_000);
      await client({ timeoutSeconds: 600 }).uploadMedia(
        Buffer.from([1]),
        'a.mp4',
        'video/mp4',
      );
      expect(timeout).toHaveBeenLastCalledWith(600_000);
      await client({ timeoutSeconds: 30 }).currentUser();
      expect(timeout).toHaveBeenLastCalledWith(30_000);
      timeout.mockRestore();
    });

    it('updates a post by its ID', async () => {
      fetchMock.mockResolvedValue(
        answer({ id: 9, link: 'l', status: 'publish' }),
      );
      await client().updatePost(9, { status: 'publish' });
      const { url, init } = lastCall();
      expect(url.pathname).toBe('/wp-json/wp/v2/posts/9');
      expect(init.method).toBe('POST');
    });

    it('trashes a post with a DELETE that does not force', async () => {
      fetchMock.mockResolvedValue(answer({ id: 9 }));
      await client().trashPost(9);
      const { url, init } = lastCall();
      expect(init.method).toBe('DELETE');
      expect(url.searchParams.get('force')).toBeNull();
    });

    it('treats a post that is already gone as done, and passes on other failures', async () => {
      fetchMock.mockResolvedValueOnce(
        answer(
          { code: 'rest_post_invalid_id', message: 'Invalid post ID.' },
          404,
        ),
      );
      await expect(client().trashPost(9)).resolves.toBeUndefined();
      fetchMock.mockResolvedValueOnce(answer({ message: 'Oops' }, 500));
      await expect(client().trashPost(9)).rejects.toMatchObject({
        status: 500,
      });
    });
  });

  describe('the digest', () => {
    it('asks the newsletter plugin for the subscribers, in its own part of the API, with the key', async () => {
      fetchMock.mockResolvedValue(
        answer(['a@example.org', 3, 'b@example.org']),
      );
      await expect(client().listSubscribers('key')).resolves.toEqual([
        'a@example.org',
        'b@example.org',
      ]);
      const { url } = lastCall();
      expect(url.pathname).toBe('/wp-json/newsletter/v1/get_subscribers');
      expect(url.searchParams.get('api_key')).toBe('key');
    });

    it('gives no subscribers for an answer that is not a list', async () => {
      fetchMock.mockResolvedValue(answer({ message: 'nothing' }));
      await expect(client().listSubscribers('key')).resolves.toEqual([]);
    });

    it('lists the posts published after a time, newest first', async () => {
      fetchMock.mockResolvedValue(answer([{ id: 1 }]));
      await client().listPostsSince(new Date('2026-10-14T01:02:03.000Z'));
      const { url } = lastCall();
      expect(url.pathname).toBe('/wp-json/wp/v2/posts');
      expect(url.searchParams.get('after')).toBe('2026-10-14T01:02:03.000Z');
      expect(url.searchParams.get('orderby')).toBe('date');
      expect(url.searchParams.get('order')).toBe('desc');
      expect(url.searchParams.get('per_page')).toBe('100');
    });

    it('finds the address of a media item, and gives null when it is gone', async () => {
      fetchMock.mockResolvedValueOnce(
        answer({ source_url: 'https://x/1.png' }),
      );
      await expect(client().mediaAddress(9)).resolves.toBe('https://x/1.png');
      expect(lastCall().url.pathname).toBe('/wp-json/wp/v2/media/9');

      fetchMock.mockResolvedValueOnce(
        answer({ guid: { rendered: 'https://x/2.png' } }),
      );
      await expect(client().mediaAddress(9)).resolves.toBe('https://x/2.png');

      fetchMock.mockResolvedValueOnce(answer({ message: 'gone' }, 404));
      await expect(client().mediaAddress(9)).resolves.toBeNull();

      fetchMock.mockResolvedValueOnce(answer({ message: 'down' }, 503));
      await expect(client().mediaAddress(9)).rejects.toMatchObject({
        status: 503,
      });
    });
  });

  describe('terms', () => {
    const terms = (count: number, from = 0) =>
      Array.from({ length: count }, (_, i) => ({
        id: from + i,
        name: `T${from + i}`,
      }));

    it('lists every category over as many pages as it takes', async () => {
      fetchMock
        .mockResolvedValueOnce(answer(terms(100)))
        .mockResolvedValueOnce(answer(terms(100, 100)))
        .mockResolvedValueOnce(answer(terms(5, 200)));
      const all = await client().listCategories();
      expect(all).toHaveLength(205);
      expect(
        fetchMock.mock.calls.map(([a]) => new URL(a).searchParams.get('page')),
      ).toEqual(['1', '2', '3']);
    });

    it('stops after one page when it is not full', async () => {
      fetchMock.mockResolvedValue(answer(terms(3)));
      await expect(client().listCategories()).resolves.toHaveLength(3);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('creates a category and a tag by name', async () => {
      fetchMock.mockImplementation(async () =>
        answer({ id: 4, name: 'False' }),
      );
      await expect(client().createCategory('False')).resolves.toEqual({
        id: 4,
        name: 'False',
      });
      expect(lastCall().url.pathname).toBe('/wp-json/wp/v2/categories');
      await client().createTag('water');
      expect(lastCall().url.pathname).toBe('/wp-json/wp/v2/tags');
      expect(JSON.parse(lastCall().init.body)).toEqual({ name: 'water' });
    });

    it('uses the term that exists when WordPress says so', async () => {
      fetchMock.mockResolvedValue(
        answer(
          {
            code: 'term_exists',
            message: 'A term with the name provided already exists.',
            data: { term_id: 42 },
          },
          400,
        ),
      );
      await expect(client().createTag('water')).resolves.toEqual({
        id: 42,
        name: 'water',
      });
    });

    it('passes on other errors from creating a term', async () => {
      fetchMock.mockResolvedValue(
        answer({ code: 'rest_forbidden', message: 'No' }, 403),
      );
      await expect(client().createCategory('x')).rejects.toMatchObject({
        status: 403,
      });
    });

    it('searches tags by name', async () => {
      fetchMock.mockResolvedValue(answer([{ id: 1, name: 'water' }]));
      await client().searchTags('wat er');
      expect(lastCall().url.searchParams.get('search')).toBe('wat er');
    });
  });
});
