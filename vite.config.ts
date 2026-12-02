/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site at /punchline/; everywhere else it's at /.
  base: process.env.GITHUB_PAGES ? '/punchline/' : '/',
  test: {
    // Pure-logic tests are `.test.ts` (node env); component tests are `.test.tsx`
    // and opt into a DOM environment per-file via a `@vitest-environment jsdom`
    // docblock, so the fast pure-logic suite keeps running under node.
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    // Playwright E2E specs live under tests/e2e and must never run under
    // Vitest. Re-list Vitest's defaults (node_modules, dist, etc.) because
    // supplying `exclude` replaces them, then add the E2E directory.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/cypress/**',
      '**/.{idea,git,cache,output,temp}/**',
      '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build}.config.*',
      'tests/e2e/**',
    ],
  },
});
