import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright end-to-end layout harness for the Punchline Room.
 *
 * Kept entirely separate from the Vitest unit/property suite: Playwright only
 * picks up specs under `tests/e2e/**`, while Vitest is configured to exclude
 * that directory (see `vite.config.ts`). The harness runs against the live dev
 * server, which is auto-started (or reused if already running) via `webServer`.
 */
const BASE_URL = 'http://localhost:5173';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: {
    baseURL: BASE_URL,
    // Optional: point at an installed Chrome (e.g. PW_CHROME_PATH=/usr/bin/google-chrome)
    // when Playwright's own browsers aren't downloaded.
    ...(process.env.PW_CHROME_PATH
      ? { launchOptions: { executablePath: process.env.PW_CHROME_PATH } }
      : {}),
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'chromium-mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
