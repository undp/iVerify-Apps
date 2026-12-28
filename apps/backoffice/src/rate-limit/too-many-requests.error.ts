import { GraphQLError } from 'graphql';

export const TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS';

/** What put the block in place, kept on the error for the security log. It is not sent to the client. */
export interface BlockInfo {
  /** True only for the attempt that put the block in place, not for the refused attempts after it */
  started: boolean;
  /** Which limit was hit: ip-email, email, password-change or requests */
  scope: string;
}

/**
 * Sent when a rate limit is hit. The same message is used for every limit, so it never reveals which
 * limit was hit or whether an account exists; clients read `retryAfterSeconds` to show a countdown.
 */
export class TooManyRequestsError extends GraphQLError {
  constructor(
    readonly retryAfterSeconds: number,
    readonly block: BlockInfo = { started: false, scope: 'requests' },
  ) {
    super('Too many attempts. Try again later.', {
      extensions: { code: TOO_MANY_REQUESTS, retryAfterSeconds },
    });
  }
}
