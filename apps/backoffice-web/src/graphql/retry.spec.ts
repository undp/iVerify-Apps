import { describe, expect, it } from 'vitest';
import { shouldRetry } from './retry';
import { GraphqlError } from './transport';

describe('shouldRetry', () => {
  it('tries a network or server problem again, up to three times', () => {
    expect(shouldRetry(0, new GraphqlError('x', 'NETWORK'))).toBe(true);
    expect(shouldRetry(2, new GraphqlError('x', 'INTERNAL_SERVER_ERROR'))).toBe(
      true,
    );
    expect(shouldRetry(3, new GraphqlError('x', 'NETWORK'))).toBe(false);
  });

  it('does not try again an answer that would be the same', () => {
    for (const code of [
      'NOT_FOUND',
      'FORBIDDEN',
      'UNAUTHENTICATED',
      'CONFLICT',
    ]) {
      expect(shouldRetry(0, new GraphqlError('x', code))).toBe(false);
    }
  });

  it('tries again an error it knows nothing about', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
    expect(shouldRetry(0, new GraphqlError('x'))).toBe(true);
  });
});
