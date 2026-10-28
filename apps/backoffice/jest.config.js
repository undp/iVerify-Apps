module.exports = {
  displayName: 'backoffice',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  // The emails read the theme of the web app as text; the Nx resolver would give an empty object for a .css file
  moduleNameMapper: {
    'theme\\.css$': '<rootDir>/tools/theme-css-text.js',
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/backoffice',
};
