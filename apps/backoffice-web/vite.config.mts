/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/backoffice-web',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: 'localhost',
    // Same origin as the app in development, so the browser needs no CORS. The API runs with `npm run backoffice`.
    proxy: {
      '/graphql': 'http://localhost:3336',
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
    coverage: {
      reportsDirectory: '../../coverage/apps/backoffice-web',
      provider: 'v8',
    },
  },
});
