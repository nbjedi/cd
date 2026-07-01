import { defineConfig } from '@playwright/test';

// Single source of truth for the target origin. Override per-run:
//   BASE_URL=https://staging.example.com npx playwright test
const BASE_URL = process.env.BASE_URL || 'https://cli.im';

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // 1 retry locally, 2 in CI: a retry that passes flags a *flaky* page;
  // the monitor script (scripts/monitor.mjs) is what measures raw uptime.
  retries: process.env.CI ? 2 : 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'on-first-retry',
    // Containers/CI running as root need --no-sandbox: `NO_SANDBOX=1 npm test`.
    // CHROMIUM_PATH=/path/to/chrome uses a specific Chrome build instead of the bundled one.
    launchOptions: {
      ...(process.env.NO_SANDBOX === '1' ? { args: ['--no-sandbox'] } : {}),
      ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    },
  },
  projects: [
    // Bundled Chromium is always available. Firefox/WebKit need a one-time
    // `npx playwright install firefox webkit` before enabling them below.
    { name: 'chromium', use: { browserName: 'chromium', viewport: { width: 1366, height: 900 } } },
    // { name: 'firefox', use: { browserName: 'firefox', viewport: { width: 1366, height: 900 } } },
    // { name: 'webkit',  use: { browserName: 'webkit',  viewport: { width: 1366, height: 900 } } },
  ],
});
