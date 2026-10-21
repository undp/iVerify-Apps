import { of, throwError } from 'rxjs';
import { BackofficeIntakeClient } from './backoffice-intake.client';

describe('BackofficeIntakeClient', () => {
  const http = { post: jest.fn(), get: jest.fn() };
  const config = {
    backofficeUrl: 'http://backoffice:3336/',
    backofficeTimeoutMs: 1000,
  };
  const client = () => new BackofficeIntakeClient(http as any, config as any);
  const failure = (status?: number, message?: unknown) =>
    Object.assign(new Error('Request failed'), {
      response: status ? { status, data: { message } } : undefined,
    });

  beforeEach(() => jest.clearAllMocks());

  it('posts the submission to /intake-requests and gives back the intake', async () => {
    http.post.mockReturnValue(
      of({
        data: {
          id: 'i1',
          intakeId: 'INTAKE-2026-0001',
          state: 'new',
          created: true,
        },
      }),
    );
    const result = await client().submit({ channel: 'website', content: 'x' });
    expect(result.intakeId).toBe('INTAKE-2026-0001');
    expect(http.post).toHaveBeenCalledWith(
      'http://backoffice:3336/intake-requests',
      { channel: 'website', content: 'x' },
      { timeout: 1000 },
    );
  });

  it('asks for the newest intake of a channel', async () => {
    http.get.mockReturnValue(
      of({ data: { receivedAt: '2026-10-01T08:00:00.000Z' } }),
    );
    await expect(client().latestReceivedAt('radio')).resolves.toEqual(
      new Date('2026-10-01T08:00:00.000Z'),
    );
    expect(http.get).toHaveBeenCalledWith(
      'http://backoffice:3336/intake-requests/latest',
      {
        params: { channel: 'radio' },
        timeout: 1000,
      },
    );
    http.get.mockReturnValue(of({ data: { receivedAt: null } }));
    await expect(client().latestReceivedAt('radio')).resolves.toBeNull();
  });

  it('tries again when the back office cannot be reached, then succeeds', async () => {
    http.post
      .mockReturnValueOnce(throwError(() => failure()))
      .mockReturnValueOnce(throwError(() => failure(503)))
      .mockReturnValueOnce(
        of({ data: { intakeId: 'INTAKE-2026-0002', created: true } }),
      );
    await expect(
      client().submit({ channel: 'website', content: 'x' }),
    ).resolves.toMatchObject({
      intakeId: 'INTAKE-2026-0002',
    });
    expect(http.post).toHaveBeenCalledTimes(3);
  });

  it('gives up after three tries with a bad gateway error', async () => {
    http.post.mockReturnValue(throwError(() => failure(500)));
    await expect(
      client().submit({ channel: 'website', content: 'x' }),
    ).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining('could not be reached'),
    });
    expect(http.post).toHaveBeenCalledTimes(3);
  });

  it('does not try again when the back office refuses the submission, and says why', async () => {
    http.post.mockReturnValue(
      throwError(() => failure(400, ['The url must be a web address'])),
    );
    await expect(
      client().submit({ channel: 'website', url: 'nope' }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'The back office refused it: The url must be a web address',
    });
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it('says so when no address is set', async () => {
    const unset = new BackofficeIntakeClient(
      http as any,
      { backofficeUrl: undefined } as any,
    );
    await expect(
      unset.submit({ channel: 'website', content: 'x' }),
    ).rejects.toThrow(/BACKOFFICE_URL/);
  });
});
