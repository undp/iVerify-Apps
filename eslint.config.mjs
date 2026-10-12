import nx from '@nx/eslint-plugin';

// Backoffice layering: shared/ knows no feature module, auth and factcheck do not import each other,
// and inside factcheck, stories and configuration do not depend on the sub-folders built on top of them.
// A later block replaces no-restricted-imports for the files it matches, so each block lists every rule.
const BACKOFFICE = 'apps/backoffice/src';
const restrict = (groups) => ({
  'no-restricted-imports': [
    'error',
    { patterns: groups.map(([group, message]) => ({ group, message })) },
  ],
});
const NOT_MODULES = [
  ['**/modules/**'],
  'shared/ must not depend on a feature module.',
];
const NOT_FACTCHECK = [
  ['**/factcheck/**', '**/factcheck'],
  'auth must not depend on factcheck.',
];
const NOT_AUTH = [
  ['**/modules/auth/**', '**/auth/**', '**/auth'],
  'Use the decorators and AuthUser from shared/security instead of the auth module.',
];
const NOT_INTAKE_OR_PUBLISHING = [
  ['**/intake/**', '**/intake', '**/publishing/**', '**/publishing'],
  'stories is the core of factcheck: intake and publishing call it, not the other way round.',
];
const NOT_WORKFLOW = [
  [
    '**/intake/**',
    '**/intake',
    '**/stories/**',
    '**/stories',
    '**/publishing/**',
    '**/publishing',
  ],
  'configuration is reference data and must not depend on the workflow.',
];

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist', '**/out-tsc'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            {
              sourceTag: '*',
              onlyDependOnLibsWithTags: ['*'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    // Override or add rules here
    rules: {},
  },
  { files: [`${BACKOFFICE}/shared/**/*.ts`], rules: restrict([NOT_MODULES]) },
  {
    files: [`${BACKOFFICE}/modules/auth/**/*.ts`],
    rules: restrict([NOT_FACTCHECK]),
  },
  {
    files: [`${BACKOFFICE}/modules/factcheck/**/*.ts`],
    rules: restrict([NOT_AUTH]),
  },
  {
    files: [`${BACKOFFICE}/modules/factcheck/stories/**/*.ts`],
    rules: restrict([NOT_AUTH, NOT_INTAKE_OR_PUBLISHING]),
  },
  {
    files: [`${BACKOFFICE}/modules/factcheck/configuration/**/*.ts`],
    rules: restrict([NOT_AUTH, NOT_WORKFLOW]),
  },
];
