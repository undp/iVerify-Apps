import { GraphqlError } from './transport';

/** Answers that will be the same if the request is sent again: asking again only keeps the person waiting. */
const FINAL = new Set([
  'NOT_FOUND',
  'FORBIDDEN',
  'UNAUTHENTICATED',
  'BAD_REQUEST',
  'BAD_USER_INPUT',
  'CONFLICT',
  'TOO_MANY_REQUESTS',
  'RATE_LIMITED',
]);

/**
 * Whether a query that failed is tried again: a few times, for a network or a server problem, but not for an answer such
 * as "not found" or "not allowed", which would be shown after the tries as it could have been at once.
 */
export const shouldRetry = (failures: number, error: unknown): boolean =>
  failures < 3 &&
  !(error instanceof GraphqlError && !!error.code && FINAL.has(error.code));
