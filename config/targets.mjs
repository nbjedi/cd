// Single source of truth for WHAT we monitor.
// Consumed by both scripts/monitor.mjs (Node) and tests/*.spec.ts (Playwright).
//
// Override the origin without editing this file:
//   BASE_URL=https://cli.im npm run monitor

export const BASE_URL = process.env.BASE_URL || 'https://cli.im';

// The "main pages" to probe. Start with the homepage (the one you say often
// won't open) and add more as you confirm their real paths. Keep names short —
// they show up in the console table and the report.
export const pages = [
  { name: '首页 Home', path: '/' },

  // --- Add cli.im's other main pages here once you confirm the paths, e.g.: ---
  // { name: '登录 Login',      path: '/user/login' },
  // { name: '二维码 Generator', path: '/qrcode' },
  // { name: '活码 Livecode',    path: '/livecode' },
  // { name: '帮助 Help',        path: '/help' },
];

// Tunables (env vars win over these defaults).
export const settings = {
  timeoutMs: Number(process.env.TIMEOUT_MS || 30_000),
  // 'domcontentloaded' = "the page started rendering". Use 'load' for full load,
  // or 'networkidle' to wait for XHR to settle (slower, can be flaky on SPAs).
  waitUntil: process.env.WAIT_UNTIL || 'domcontentloaded',
  // A load slower than this counts as SLOW (still "up", but degraded).
  slowThresholdMs: Number(process.env.SLOW_MS || 8_000),
  // Must be visible for the page to count as "rendered", not just "responded".
  // 'body' is a safe default; point it at a real element (e.g. a logo/nav
  // selector) to make the render check meaningful.
  readySelector: process.env.READY_SELECTOR || 'body',
};
