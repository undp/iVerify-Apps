// Lists the projects by their config files. getJestProjectsAsync() also picks up the --config of the
// backoffice-db test-db target and resolves it against the wrong folder, which made every test fail
// when run from an editor with this file.
module.exports = {
  projects: ['<rootDir>/{apps,libs}/*/jest.config.{js,cjs,ts}'],
};
