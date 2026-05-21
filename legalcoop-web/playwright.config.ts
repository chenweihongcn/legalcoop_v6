import { defineConfig } from '@playwright/test'

/**
 * Playwright E2E config for LegalCoop team-side main chain.
 * Requires:
 *   - Backend running at http://localhost:8080
 *   - Frontend dev server at http://127.0.0.1:5173
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://teamtest.localhost:5173',
    headless: true,
    viewport: { width: 1280, height: 800 },
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
    {
      name: 'chrome',
      use: { browserName: 'chromium', channel: 'chrome' },
    },
  ],
})
