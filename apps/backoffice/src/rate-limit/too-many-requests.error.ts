import { GraphQLError } from 'graphql';

export const TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS';

/**
 * Sent when a rate limit is hit. The same message is used for every limit, so it never reveals which
 * limit was hit or whether an account exists; clients read `retryAfterSeconds` to show a countdown.
 */
export class TooManyRequestsError extends GraphQLError {
  constructor(readonly retryAfterSeconds: number) {
    super('Too many attempts. Try again later.', {
      extensions: { code: TOO_MANY_REQUESTS, retryAfterSeconds },
    });
  }
}
