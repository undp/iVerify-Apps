import { ApolloDriverConfig } from '@nestjs/apollo';
import { ConfigService } from '@nestjs/config';
import { GraphQLFormattedError } from 'graphql';
import { join } from 'node:path';
import { AppConfig } from '../config/configuration';

/**
 * The Apollo driver gives a few HTTP errors their own GraphQL code (BAD_REQUEST, UNAUTHENTICATED,
 * FORBIDDEN) and everything else INTERNAL_SERVER_ERROR. These statuses are answers a client acts on,
 * not faults, so they get codes of their own.
 */
const CODE_BY_STATUS: Record<number, string> = {
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
};

export function formatGraphqlError(
  formatted: GraphQLFormattedError,
): GraphQLFormattedError {
  const extensions = formatted.extensions ?? {};
  const status = (extensions['originalError'] as { statusCode?: number })
    ?.statusCode;
  if (
    extensions['code'] === 'INTERNAL_SERVER_ERROR' &&
    status &&
    CODE_BY_STATUS[status]
  ) {
    return {
      ...formatted,
      extensions: { ...extensions, code: CODE_BY_STATUS[status] },
    };
  }
  return formatted;
}

export function buildGraphqlOptions(
  config: ConfigService<AppConfig, true>,
): Omit<ApolloDriverConfig, 'driver'> {
  const isProduction = config.get('isProduction', { infer: true });
  return {
    // Code first: the schema comes from the TypeScript types. In development it is also
    // written to schema.gql so the frontend can generate typed operations from it.
    autoSchemaFile: isProduction
      ? true
      : join(process.cwd(), 'apps/backoffice/schema.gql'),
    sortSchema: true,
    introspection: !isProduction,
    formatError: (formatted) => formatGraphqlError(formatted),
    context: ({ req, res }: { req: unknown; res: unknown }) => ({
      req,
      res,
    }),
  };
}
