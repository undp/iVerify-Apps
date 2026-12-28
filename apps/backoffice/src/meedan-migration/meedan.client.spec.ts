import {
  filterOf,
  MeedanClient,
  MeedanError,
  PAGE_SIZE,
} from './meedan.client';

const KEY = 'secret-key-123';
const CREDENTIALS = { workspace: 'iverify-honduras-cheki', apiKey: KEY };
const RANGE = { startDate: '2025-01-01T00:00:00.000Z', endDate: null };

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('MeedanClient', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  let client: MeedanClient;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
    client = new MeedanClient({
      get: () => ({ meedanUrl: 'https://meedan.test/graphql' }),
    } as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    fetchMock.mockRestore();
  });

  const sent = (call = 0) => {
    const [url, init] = fetchMock.mock.calls[call];
    return {
      url,
      headers: init?.headers as Record<string, string>,
      query: JSON.parse(String(init?.body)).query as string,
    };
  };

  describe('probe', () => {
    it('asks the address of the settings, with the key and the workspace in the headers', async () => {
      fetchMock.mockResolvedValue(
        reply({
          data: {
            team: { name: 'iVerify Honduras', medias_count: 293 },
            search: { number_of_results: 38 },
          },
        }),
      );
      const probe = await client.probe(CREDENTIALS, RANGE);
      expect(probe).toEqual({
        teamName: 'iVerify Honduras',
        itemsInWorkspace: 293,
        matching: 38,
      });
      const call = sent();
      expect(call.url).toBe('https://meedan.test/graphql');
      expect(call.headers['X-Check-Token']).toBe(KEY);
      expect(call.headers['X-Check-Team']).toBe('iverify-honduras-cheki');
      // The key is not part of the question
      expect(call.query).not.toContain(KEY);
      expect(call.query).toContain('team(slug: "iverify-honduras-cheki")');
    });

    it('asks only for items created in the range that are not trashed or archived', async () => {
      fetchMock.mockResolvedValue(
        reply({
          data: {
            team: { name: 'x', medias_count: 1 },
            search: { number_of_results: 1 },
          },
        }),
      );
      await client.probe(CREDENTIALS, {
        ...RANGE,
        endDate: '2025-12-31T00:00:00.000Z',
      });
      const filter = JSON.parse(
        JSON.parse(/search\(query: ("(?:[^"\\]|\\.)*")/.exec(sent().query)![1]),
      );
      expect(filter).toEqual({
        range: {
          created_at: {
            start_time: '2025-01-01T00:00:00.000Z',
            end_time: '2025-12-31T00:00:00.000Z',
          },
        },
        archived: 0,
      });
    });

    it('says there is no such workspace when Meedan answers with no team', async () => {
      fetchMock.mockResolvedValue(
        reply({ data: { team: null, search: { number_of_results: 0 } } }),
      );
      await expect(client.probe(CREDENTIALS, RANGE)).rejects.toMatchObject({
        kind: 'workspace',
      });
    });
  });

  describe('what goes wrong', () => {
    it.each([401, 403])(
      'says the key was not accepted on a %s',
      async (status) => {
        fetchMock.mockResolvedValue(
          reply({ errors: [{ message: 'no' }] }, status),
        );
        await expect(client.probe(CREDENTIALS, RANGE)).rejects.toMatchObject({
          kind: 'key',
        });
      },
    );

    it('says the key was not accepted when Meedan answers 200 with an authentication error', async () => {
      fetchMock.mockResolvedValue(
        reply({
          errors: [{ message: 'Invalid token', code: 'AUTHENTICATION' }],
        }),
      );
      await expect(client.probe(CREDENTIALS, RANGE)).rejects.toMatchObject({
        kind: 'key',
      });
    });

    it('says the workspace is wrong when Meedan does not know the team', async () => {
      fetchMock.mockResolvedValue(
        reply({ errors: [{ message: 'Team not found' }] }),
      );
      await expect(client.probe(CREDENTIALS, RANGE)).rejects.toMatchObject({
        kind: 'workspace',
      });
    });

    it('says the question was refused for any other error, without repeating Meedan’s words', async () => {
      fetchMock.mockResolvedValue(
        reply({ errors: [{ message: `Field doesn't exist ${KEY}` }] }),
      );
      const error = await client.probe(CREDENTIALS, RANGE).catch((e) => e);
      expect(error).toBeInstanceOf(MeedanError);
      expect(error.kind).toBe('invalid');
      expect(error.message).not.toContain(KEY);
    });

    it('refuses a workspace name that could change the question, before asking anything', async () => {
      await expect(
        client.probe({ workspace: 'a") { x } #', apiKey: KEY }, RANGE),
      ).rejects.toMatchObject({ kind: 'workspace' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('tries a failing Meedan again, then says it is busy', async () => {
      jest.useFakeTimers();
      fetchMock.mockImplementation(async () => reply({}, 503));
      const result = client.probe(CREDENTIALS, RANGE).catch((e) => e);
      await jest.advanceTimersByTimeAsync(1000);
      await jest.advanceTimersByTimeAsync(3000);
      const error = await result;
      expect(error.kind).toBe('busy');
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('gives the answer of a second try when the first failed', async () => {
      jest.useFakeTimers();
      fetchMock.mockResolvedValueOnce(reply({}, 429)).mockResolvedValueOnce(
        reply({
          data: {
            team: { name: 'x', medias_count: 5 },
            search: { number_of_results: 2 },
          },
        }),
      );
      const result = client.probe(CREDENTIALS, RANGE);
      await jest.advanceTimersByTimeAsync(1000);
      await expect(result).resolves.toMatchObject({ matching: 2 });
    });

    it('does not follow a redirect, which would carry the key to another address', async () => {
      fetchMock.mockResolvedValue(
        reply({
          data: {
            team: { name: 'x', medias_count: 1 },
            search: { number_of_results: 1 },
          },
        }),
      );
      await client.probe(CREDENTIALS, RANGE);
      expect(fetchMock.mock.calls[0][1]?.redirect).toBe('error');
    });

    it('stops waiting between tries as soon as the person cancels', async () => {
      jest.useFakeTimers();
      const stop = new AbortController();
      fetchMock.mockResolvedValue(reply({}, 503));
      const result = client
        .probe(CREDENTIALS, RANGE, stop.signal)
        .catch((e) => e);
      await jest.advanceTimersByTimeAsync(10);
      stop.abort();
      await jest.advanceTimersByTimeAsync(0);
      expect((await result).kind).toBe('busy');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not try a refused key again', async () => {
      fetchMock.mockResolvedValue(reply({}, 401));
      await client.probe(CREDENTIALS, RANGE).catch(() => undefined);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('says Meedan is unreachable when nothing answers, and when the answer is not JSON', async () => {
      jest.useFakeTimers();
      fetchMock.mockRejectedValue(new TypeError(`fetch failed ${KEY}`));
      const down = client.probe(CREDENTIALS, RANGE).catch((e) => e);
      await jest.advanceTimersByTimeAsync(4000);
      const error = await down;
      expect(error.kind).toBe('unreachable');
      expect(error.message).not.toContain(KEY);

      fetchMock.mockReset();
      fetchMock.mockImplementation(
        async () => new Response('<html>', { status: 200 }),
      );
      const html = client.probe(CREDENTIALS, RANGE).catch((e) => e);
      await jest.advanceTimersByTimeAsync(4000);
      expect((await html).kind).toBe('unreachable');
    });

    it('stops at once, with no new tries, when the person cancels', async () => {
      const stop = new AbortController();
      fetchMock.mockImplementation(async () => {
        stop.abort();
        throw new DOMException('aborted', 'AbortError');
      });
      await expect(
        client.probe(CREDENTIALS, RANGE, stop.signal),
      ).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('page', () => {
    const page = (ids: number[], more: boolean, end: string | null) =>
      reply({
        data: {
          search: {
            number_of_results: 40,
            medias: {
              pageInfo: { hasNextPage: more, endCursor: end },
              edges: ids.map((dbid) => ({ node: { dbid, created_at: '1' } })),
            },
          },
        },
      });

    it('reads a page oldest first and gives the cursor of the next', async () => {
      fetchMock.mockResolvedValue(page([1, 2], true, 'abc'));
      const first = await client.page(CREDENTIALS, RANGE, null);
      expect(first).toMatchObject({
        hasNextPage: true,
        endCursor: 'abc',
        matching: 40,
      });
      expect(first.nodes.map((n) => n.dbid)).toEqual([1, 2]);
      expect(sent().query).toContain(`medias(first: ${PAGE_SIZE})`);
      expect(sent().query).toContain('recent_added');

      fetchMock.mockResolvedValue(page([3], false, null));
      const second = await client.page(CREDENTIALS, RANGE, 'abc');
      expect(sent(1).query).toContain('after: "abc"');
      expect(second).toMatchObject({ hasNextPage: false, endCursor: null });
    });

    it('does not let a cursor change the question', async () => {
      fetchMock.mockResolvedValue(page([], false, null));
      await client.page(CREDENTIALS, RANGE, 'a" ) { evil } #');
      expect(sent().query).toContain(String.raw`after: "a\" ) { evil } #"`);
    });

    it('says so when Meedan sends no items at all', async () => {
      fetchMock.mockResolvedValue(
        reply({ data: { search: { number_of_results: 0 } } }),
      );
      await expect(client.page(CREDENTIALS, RANGE, null)).rejects.toMatchObject(
        {
          kind: 'invalid',
        },
      );
    });
  });

  it('builds the filter with the sort only for the pages', () => {
    expect(JSON.parse(filterOf(RANGE))).not.toHaveProperty('sort');
    expect(JSON.parse(filterOf(RANGE, true))).toMatchObject({
      sort: 'recent_added',
      sort_type: 'ASC',
    });
  });
});
