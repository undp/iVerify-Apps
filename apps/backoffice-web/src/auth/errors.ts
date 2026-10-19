import { GraphqlError } from '../graphql/transport';

/** What the API says when the current password given for a change is wrong */
export const WRONG_PASSWORD = 'The current password is not correct';
/** What it says when the new password is the one already in use */
export const SAME_PASSWORD =
  'The new password must be different from the current one';

export type AuthFailure =
  | 'invalid'
  | 'wrongPassword'
  | 'samePassword'
  | 'tooMany'
  | 'network'
  | 'other';

/** Sorts what went wrong in a sign-in or a password change, so the screen can say it in words. */
export function authFailure(error: unknown): AuthFailure {
  if (!(error instanceof GraphqlError)) return 'other';
  if (error.code === 'NETWORK') return 'network';
  if (error.code === 'TOO_MANY_REQUESTS' || error.code === 'RATE_LIMITED') {
    return 'tooMany';
  }
  if (error.message === WRONG_PASSWORD) return 'wrongPassword';
  if (error.message === SAME_PASSWORD) return 'samePassword';
  if (error.code === 'UNAUTHENTICATED') return 'invalid';
  return 'other';
}
