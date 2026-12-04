import { defineConfig } from '@playwright/test';
import { BASE_URL, DESKTOP, PORT } from './tests/e2e/env.js';

/**
 * The e2e suite runs on the dev server and the dev database: it starts `pnpm dev`, or uses the one
 * already running. One worker: the tests share the database and empty `pageviews` before each.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.e2e.{ts,js}',
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  globalSetup: './tests/e2e/global-setup.ts',
  webServer: {
    command: `pnpm dev --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
    // The tests open `/panel/…` on this address, whatever .env says
    env: { SITE_URL: BASE_URL, RIME_PANEL_ROUTE: 'panel' }
  },
  use: {
    baseURL: BASE_URL,
    userAgent: DESKTOP,
    trace: 'retain-on-failure'
  }
});
