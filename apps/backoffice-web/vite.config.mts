/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The version shown on the profile page: the version of the package, with the short commit when the build runs inside
 * the repository (APP_VERSION replaces all of it, for a build that has neither the repository nor a version to show).
 */
function appVersion(): string {
  if (process.env.APP_VERSION) return process.env.APP_VERSION;
  const { version } = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'),
  ) as { version: string };
  try {
    const commit = execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    return commit ? `${version} (${commit})` : version;
  } catch {
    return version;
  }
}

// The API of the developer's machine; API_URL points the dev server at another one (a test instance on a spare port)
const target = process.env.API_URL ?? 'http://localhost:3336';

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/backoffice-web',
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  server: {
    port: 5173,
    host: 'localhost',
    // Same origin as the app in development, so the browser needs no CORS. The API runs with `npm run backoffice`.
    proxy: {
      '/graphql': target,
      // The few files the API serves itself; the paths of the screens (/stories, /settings) are not proxied
      '^/stories/[^/]+/image': target,
      '^/stories/[^/]+/evidence/': target,
      '^/stories/[^/]+/text-images': target,
      '^/users/[^/]+/avatar': target,
      '^/verdicts/[^/]+/icon': target,
      '^/settings/stories/thumbnail': target,
      '^/tipline/media/': target,
    },
  },
  preview: {
    port: 4173,
    host: 'localhost',
  },
  build: {
    outDir: '../../dist/apps/backoffice-web',
    emptyOutDir: true,
    reportCompressedSize: true,
  },
  test: {
    name: 'backoffice-web',
    watch: false,
    environment: 'jsdom',
    include: ['src/**/*.spec.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    reporters: ['default'],
    // Screens render a whole page; on a busy machine (CI runs a dozen test files at once) 5 seconds is too short
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: {
      reportsDirectory: '../../coverage/apps/backoffice-web',
      provider: 'v8',
    },
  },
});
