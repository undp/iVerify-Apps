import type { TFunction } from 'i18next';
import { GraphqlError } from '../graphql/transport';

/**
 * What to tell a person when a request failed. The API's own sentences are in English and say exactly what was
 * wrong ("The story is not in Final Approval"), so for an answer that is about the request they are shown as they
 * are; the failures that are about the connection or the permission get words in the interface language.
 */
export function describeError(error: unknown, t: TFunction): string {
  if (error instanceof GraphqlError) {
    switch (error.code) {
      case 'NETWORK':
        return t('errors.network');
      case 'FORBIDDEN':
        return t('errors.forbidden');
      case 'TOO_MANY_REQUESTS':
      case 'RATE_LIMITED':
        return t('errors.tooMany');
      case 'UNAUTHENTICATED':
        return t('errors.expired');
      case 'INTERNAL_SERVER_ERROR':
        return t('errors.server');
      default:
        return error.message || t('errors.other');
    }
  }
  return t('errors.other');
}
