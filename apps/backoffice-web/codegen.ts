import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Typed GraphQL operations from the backoffice schema. Write operations with `graphql(...)` from
 * `src/gql`, then run `npx nx run backoffice-web:codegen` (build, serve, test and typecheck run it first).
 */
const config: CodegenConfig = {
  schema: 'apps/backoffice/schema.gql',
  documents: [
    'apps/backoffice-web/src/**/*.{ts,tsx}',
    '!apps/backoffice-web/src/gql/**/*',
  ],
  ignoreNoDocuments: true,
  generates: {
    'apps/backoffice-web/src/gql/': {
      preset: 'client',
      config: {
        // Operations become plain strings, so a small fetch wrapper can send them (src/graphql/execute.ts)
        documentMode: 'string',
        enumsAsTypes: true,
        useTypeImports: true,
        // The API sends dates as ISO 8601 text
        scalars: { DateTime: 'string' },
      },
      presetConfig: { fragmentMasking: false },
    },
  },
};

export default config;
