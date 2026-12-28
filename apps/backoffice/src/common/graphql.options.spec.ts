import { formatGraphqlError } from './graphql.options';

const error = (code: string, statusCode?: number) => ({
  message: 'Something',
  extensions: {
    code,
    ...(statusCode ? { originalError: { statusCode } } : {}),
  },
});

describe('formatGraphqlError', () => {
  it.each([
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [413, 'PAYLOAD_TOO_LARGE'],
  ])('gives status %i the code %s', (status, code) => {
    expect(
      formatGraphqlError(error('INTERNAL_SERVER_ERROR', status)).extensions?.[
        'code'
      ],
    ).toBe(code);
  });

  it('keeps the rest of the error as it was', () => {
    const result = formatGraphqlError(error('INTERNAL_SERVER_ERROR', 404));
    expect(result.message).toBe('Something');
    expect(result.extensions?.['originalError']).toEqual({ statusCode: 404 });
  });

  it('leaves codes that already mean something alone', () => {
    for (const code of [
      'BAD_REQUEST',
      'FORBIDDEN',
      'UNAUTHENTICATED',
      'TOO_MANY_REQUESTS',
    ]) {
      expect(formatGraphqlError(error(code, 404))).toEqual(error(code, 404));
    }
  });

  it('leaves real server faults as INTERNAL_SERVER_ERROR', () => {
    expect(
      formatGraphqlError(error('INTERNAL_SERVER_ERROR', 500)).extensions?.[
        'code'
      ],
    ).toBe('INTERNAL_SERVER_ERROR');
    expect(
      formatGraphqlError(error('INTERNAL_SERVER_ERROR')).extensions?.['code'],
    ).toBe('INTERNAL_SERVER_ERROR');
    expect(formatGraphqlError({ message: 'No extensions' })).toEqual({
      message: 'No extensions',
    });
  });
});
