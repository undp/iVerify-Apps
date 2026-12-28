import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeQuery } from '../auth/auth-api';
import { session } from '../auth/session';
import { execute, GraphqlError } from './execute';

const user = {
  id: 'u1',
  email: 'a@example.org',
  name: 'Ann',
  roleName: 'Admin',
  permissions: [],
  mustChangePassword: false,
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const unauthenticated = () =>
  reply({
    errors: [
      { message: 'Unauthorized', extensions: { code: 'UNAUTHENTICATED' } },
    ],
  });
const refreshed = (accessToken: string, refreshToken: string) =>
  reply({ data: { refreshTokens: { accessToken, refreshToken, user } } });

describe('execute', () => {
  let fetchMock: ReturnType<typeof vi.spyOn>;
  const calls = () =>
    fetchMock.mock.calls.map(([, init]) => {
      const request = init as RequestInit;
      return {
        authorization: (request.headers as Record<string, string>)[
          'Authorization'
        ],
        query: JSON.parse(request.body as string).query as string,
      };
    });

  beforeEach(() => {
    session.clearQuietly();
    window.localStorage.clear();
    window.sessionStorage.clear();
    fetchMock = vi.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('sends the access token, and none before anyone has signed in', async () => {
    fetchMock.mockImplementation(async () => reply({ data: { me: user } }));
    await execute(MeQuery);
    expect(calls()[0].authorization).toBeUndefined();

    session.start({ accessToken: 'a1', refreshToken: 'r1' }, true);
    await execute(MeQuery);
    expect(calls()[1].authorization).toBe('Bearer a1');
  });

  it('gives the data of the answer', async () => {
    fetchMock.mockImplementation(async () => reply({ data: { me: user } }));
    await expect(execute(MeQuery)).resolves.toEqual({ me: user });
  });

  it('throws the API error with its code', async () => {
    fetchMock.mockImplementation(async () =>
      reply({
        errors: [{ message: 'No', extensions: { code: 'FORBIDDEN' } }],
      }),
    );
    await expect(execute(MeQuery)).rejects.toMatchObject({
      message: 'No',
      code: 'FORBIDDEN',
    });
  });

  it('says when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(execute(MeQuery)).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('refreshes an expired token once and sends the operation again with the new one', async () => {
    session.start({ accessToken: 'old', refreshToken: 'r1' }, true);
    fetchMock
      .mockImplementationOnce(async () => unauthenticated())
      .mockImplementationOnce(async () => refreshed('new', 'r2'))
      .mockImplementationOnce(async () => reply({ data: { me: user } }));

    await expect(execute(MeQuery)).resolves.toEqual({ me: user });
    const sent = calls();
    expect(sent.map((c) => c.authorization)).toEqual([
      'Bearer old',
      undefined,
      'Bearer new',
    ]);
    expect(sent[1].query).toContain('refreshTokens');
    expect(session.refreshToken()).toBe('r2');
  });

  it('shares one refresh between requests that find the token expired together', async () => {
    session.start({ accessToken: 'old', refreshToken: 'r1' }, true);
    fetchMock.mockImplementation(async (_url, init) => {
      const { query } = JSON.parse((init as RequestInit).body as string);
      if (query.includes('refreshTokens')) return refreshed('new', 'r2');
      const token = ((init as RequestInit).headers as Record<string, string>)[
        'Authorization'
      ];
      return token === 'Bearer new'
        ? reply({ data: { me: user } })
        : unauthenticated();
    });

    await Promise.all([execute(MeQuery), execute(MeQuery), execute(MeQuery)]);
    expect(
      calls().filter((c) => c.query.includes('refreshTokens')),
    ).toHaveLength(1);
  });

  it('ends the session when the refresh is refused, and does not try again', async () => {
    session.start({ accessToken: 'old', refreshToken: 'r1' }, true);
    const ended = vi.fn();
    const stop = session.onCleared(ended);
    fetchMock.mockImplementation(async () => unauthenticated());

    await expect(execute(MeQuery)).rejects.toBeInstanceOf(GraphqlError);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(session.refreshToken()).toBeNull();
    // the operation and one refresh, not a loop
    expect(calls()).toHaveLength(2);
    stop();
  });

  it('keeps the session when the refresh could not be reached: being offline is not a sign-out', async () => {
    session.start({ accessToken: 'old', refreshToken: 'r1' }, true);
    fetchMock
      .mockImplementationOnce(async () => unauthenticated())
      .mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(execute(MeQuery)).rejects.toMatchObject({ code: 'NETWORK' });
    expect(session.refreshToken()).toBe('r1');
  });

  it('does not refresh for a request that carried no token (a failed sign-in is a failed sign-in)', async () => {
    fetchMock.mockImplementation(async () => unauthenticated());
    await expect(execute(MeQuery)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    expect(calls()).toHaveLength(1);
  });

  it('does not refresh for other errors', async () => {
    session.start({ accessToken: 'a1', refreshToken: 'r1' }, true);
    fetchMock.mockImplementation(async () =>
      reply({ errors: [{ message: 'No', extensions: { code: 'FORBIDDEN' } }] }),
    );
    await expect(execute(MeQuery)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(calls()).toHaveLength(1);
  });
});
