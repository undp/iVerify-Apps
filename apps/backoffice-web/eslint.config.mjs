import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import baseConfig from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  // Written by GraphQL Code Generator (nx run backoffice-web:codegen)
  { ignores: ['src/gql/**'] },
  {
    files: ['**/*.ts', '**/*.tsx'],
    ...reactHooks.configs.flat['recommended-latest'],
  },
  {
    files: ['src/**/*.tsx'],
    ...reactRefresh.configs.vite,
  },
];
