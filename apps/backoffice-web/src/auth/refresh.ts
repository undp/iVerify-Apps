import { GraphqlError, post } from '../graphql/transport';
import { RefreshMutation } from './auth-api';
import { session } from './session';

let inFlight: Promise<void> | null = null;

/**
 * Trades the refresh token for new tokens. Every caller that finds the access token expired asks at the same
 * moment, and the API treats a refresh token used twice as theft and ends the sign-in, so they all share one
 * request. If the API refuses, the session ends. If it cannot be reached, the session is kept: being offline is
 * not a reason to sign anyone out.
 */
export function refreshSession(): Promise<void> {
  inFlight ??= request().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function request(): Promise<void> {
  const refreshToken = session.refreshToken();
  if (!refreshToken) {
    session.clear();
    throw new GraphqlError('Not signed in', 'UNAUTHENTICATED');
  }
  try {
    const { refreshTokens } = await post(
      RefreshMutation,
      { refreshToken },
      null,
    );
    session.renew(refreshTokens);
  } catch (error) {
    if (error instanceof GraphqlError && error.code === 'NETWORK') throw error;
    session.clear();
    throw error;
  }
}
