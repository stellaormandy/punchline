/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // Pure-logic tests are `.test.ts` (node env); component tests are `.test.tsx`
    // and opt into a DOM environment per-file via a `@vitest-environment jsdom`
    // docblock, so the fast pure-logic suite keeps running under node.
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
