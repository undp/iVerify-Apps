import { ApolloDriverConfig } from '@nestjs/apollo';
import { ConfigService } from '@nestjs/config';
import { join } from 'node:path';
import { AppConfig } from '../config/configuration';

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
    context: ({ req, res }: { req: unknown; res: unknown }) => ({
      req,
      res,
    }),
  };
}
