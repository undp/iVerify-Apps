// The tests that need a real, migrated backoffice database (DATABASE_* settings). Run after the backoffice
// migrations, with `npx nx run backoffice-db:test-db`.
module.exports = {
  displayName: 'backoffice-db:db',
  rootDir: __dirname,
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.db-spec.ts'],
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js'],
};
