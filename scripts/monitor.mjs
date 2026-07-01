#!/usr/bin/env node
/**
 * Stability / availability monitor for cli.im (草料二维码) main pages.
 *
 * Repeatedly loads each configured page in a real browser, records the outcome
 * and load time, screenshots every failure, and writes JSON + Markdown reports.
 * This is the "loop" that answers: how often does the homepage fail to open,
 * when, how slow, and WHY (timeout vs network error vs HTTP error vs just slow).
 *
 *   node scripts/monitor.mjs                 # default: 20 rounds
 *   ITERATIONS=1 node scripts/monitor.mjs    # single probe
 *   ITERATIONS=200 INTERVAL_MS=10000 ...     # soak / long-run
 *
 * Env vars (all optional):
 *   BASE_URL       target origin                       (default https://cli.im)
 *   ITERATIONS     probes per page                     (default 20)
 *   INTERVAL_MS    pause between rounds                 (default 3000)
 *   TIMEOUT_MS     per-probe navigation timeout        (default 30000)
 *   WAIT_UNTIL     load|domcontentloaded|networkidle   (default domcontentloaded)
 *   SLOW_MS        load slower than this = SLOW         (default 8000)
 *   READY_SELECTOR selector that must be visible        (default body)
 *   HEADLESS       true|false                          (default true)
 *   FAIL_UNDER     exit 1 if overall uptime% below this (default 100)
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, pages, settings } from '../config/targets.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const cfg = {
  iterations: Number(process.env.ITERATIONS || 20),
  intervalMs: Number(process.env.INTERVAL_MS || 3_000),
  timeoutMs: settings.timeoutMs,
  waitUntil: settings.waitUntil,
  slowMs: settings.slowThresholdMs,
  readySelector: settings.readySelector,
  headless: (process.env.HEADLESS || 'true') !== 'false',
  failUnder: Number(process.env.FAIL_UNDER || 100),
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const fmtMs = (n) => (n == null ? '—' : `${n}ms`);
const pct = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[i];
};

/** Load a URL once and classify the outcome. */
async function probe(context, url, seq) {
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));

  const started = Date.now();
  let status = null, ttfb = null, ok = false, reason = 'OK', error = null;
  try {
    const resp = await page.goto(url, { waitUntil: cfg.waitUntil, timeout: cfg.timeoutMs });
    status = resp ? resp.status() : null;
    try {
      const t = resp && (await resp.request().timing());
      if (t && t.responseStart >= 0) ttfb = Math.round(t.responseStart);
    } catch { /* timing not always available */ }
    // "responded" is not enough — confirm it actually rendered something.
    await page.locator(cfg.readySelector).first().waitFor({ state: 'visible', timeout: cfg.timeoutMs });
    if (status != null && status >= 400) reason = `HTTP_${status}`;
    else ok = true;
  } catch (e) {
    error = String(e?.message || e).split('\n')[0];
    reason = /timeout|exceeded/i.test(error) ? 'TIMEOUT' : 'NETWORK_ERROR';
  }
  const loadMs = Date.now() - started;
  if (ok && loadMs > cfg.slowMs) reason = 'SLOW'; // up but degraded

  let screenshot = null;
  if (!ok) {
    const dir = join(ROOT, 'reports', 'screenshots');
    mkdirSync(dir, { recursive: true });
    const abs = join(dir, `fail-${stamp}-${seq}.png`);
    try {
      await page.screenshot({ path: abs, fullPage: true });
      screenshot = relative(ROOT, abs);
    } catch { /* page may be unusable after a hard failure */ }
  }
  await page.close().catch(() => {});
  return { url, ok, status, reason, loadMs, ttfb, error, consoleErrors: consoleErrors.slice(0, 5), screenshot };
}

function renderMarkdown(rep) {
  const L = [];
  L.push(`# 稳定性监测报告 — ${rep.baseUrl}`, '');
  L.push(`- 生成时间: ${rep.generatedAt}`);
  L.push(`- 总体可用率 uptime: **${rep.overall.uptime.toFixed(1)}%** (${rep.overall.ok}/${rep.overall.total})`);
  L.push(`- 参数: iterations=${rep.config.iterations}, interval=${rep.config.intervalMs}ms, ` +
         `timeout=${rep.config.timeoutMs}ms, waitUntil=${rep.config.waitUntil}, slow>${rep.config.slowMs}ms`, '');
  L.push('## 各页面 Per page', '');
  L.push('| 页面 | 可用率 | OK/Total | p50 | p95 | max | 失败分类 |', '|---|---|---|---|---|---|---|');
  for (const [name, s] of Object.entries(rep.byPage)) {
    const fails = Object.entries(s.failures).map(([k, v]) => `${k}×${v}`).join(', ') || '—';
    L.push(`| ${name} | ${s.uptime.toFixed(1)}% | ${s.ok}/${s.total} | ${fmtMs(s.p50)} | ${fmtMs(s.p95)} | ${fmtMs(s.max)} | ${fails} |`);
  }
  L.push('');
  const failures = rep.results.filter((r) => !r.ok);
  if (failures.length) {
    L.push(`## 失败明细 Failures (${failures.length})`, '');
    for (const f of failures) {
      L.push(`- \`${f.page}\` 第 ${f.iter} 轮: **${f.reason}**` +
             `${f.status ? ` (HTTP ${f.status})` : ''}${f.error ? ` — ${f.error}` : ''}` +
             `${f.screenshot ? `  \n  ↳ ${f.screenshot}` : ''}`);
    }
  } else {
    L.push('## ✓ 无失败 No failures');
  }
  return L.join('\n') + '\n';
}

async function main() {
  console.log('\n▶ cli.im 稳定性监测 / stability monitor');
  console.log(`  base:       ${BASE_URL}`);
  console.log(`  pages:      ${pages.map((p) => p.name).join(', ')}`);
  console.log(`  run:        ${cfg.iterations} 轮 × 间隔 ${cfg.intervalMs}ms  ` +
              `(timeout ${cfg.timeoutMs}ms, waitUntil ${cfg.waitUntil}, slow>${cfg.slowMs}ms)\n`);

  const browser = await chromium.launch({
    headless: cfg.headless,
    // Use a specific Chrome build instead of Playwright's bundled one:
    //   CHROMIUM_PATH=/path/to/chrome npm run monitor
    executablePath: process.env.CHROMIUM_PATH || undefined,
    // Containers/CI running as root need --no-sandbox: `NO_SANDBOX=1 npm run monitor`.
    args: process.env.NO_SANDBOX === '1' ? ['--no-sandbox'] : [],
  });
  const results = [];
  let seq = 0;
  try {
    for (let i = 1; i <= cfg.iterations; i++) {
      for (const pg of pages) {
        const url = new URL(pg.path, BASE_URL).toString();
        // Fresh context each probe = cold-ish load, closer to "first open".
        const context = await browser.newContext();
        const r = await probe(context, url, ++seq);
        await context.close().catch(() => {});
        Object.assign(r, { page: pg.name, iter: i });
        results.push(r);
        const flag = r.ok ? (r.reason === 'SLOW' ? '🐢' : '✓') : '✗';
        const detail = r.ok
          ? `${r.loadMs}ms${r.ttfb != null ? ` (ttfb ${r.ttfb}ms)` : ''}`
          : `${r.reason}${r.error ? ` — ${r.error}` : ''}`;
        console.log(`  [${String(i).padStart(3)}/${cfg.iterations}] ${flag} ${pg.name.padEnd(14)} ${detail}`);
      }
      if (i < cfg.iterations) await sleep(cfg.intervalMs);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  // ---- aggregate ----
  const byPage = {};
  for (const pg of pages) {
    const rs = results.filter((r) => r.page === pg.name);
    const oks = rs.filter((r) => r.ok);
    const times = oks.map((r) => r.loadMs);
    const failures = {};
    for (const r of rs.filter((x) => !x.ok)) failures[r.reason] = (failures[r.reason] || 0) + 1;
    byPage[pg.name] = {
      total: rs.length,
      ok: oks.length,
      uptime: rs.length ? (oks.length / rs.length) * 100 : 0,
      p50: pct(times, 50), p95: pct(times, 95), max: times.length ? Math.max(...times) : null,
      slow: rs.filter((r) => r.reason === 'SLOW').length,
      failures,
    };
  }
  const total = results.length;
  const ok = results.filter((r) => r.ok).length;
  const uptime = total ? (ok / total) * 100 : 0;

  // ---- console summary ----
  console.log(`\n${'─'.repeat(72)}`);
  console.log(`${'页面 Page'.padEnd(16)}${'可用率'.padStart(8)}${'OK/Total'.padStart(11)}` +
              `${'p50'.padStart(9)}${'p95'.padStart(9)}${'max'.padStart(9)}  失败`);
  for (const pg of pages) {
    const s = byPage[pg.name];
    const fails = Object.entries(s.failures).map(([k, v]) => `${k}×${v}`).join(' ') || '—';
    console.log(`${pg.name.padEnd(16)}${(s.uptime.toFixed(1) + '%').padStart(8)}` +
                `${(s.ok + '/' + s.total).padStart(11)}${fmtMs(s.p50).padStart(9)}` +
                `${fmtMs(s.p95).padStart(9)}${fmtMs(s.max).padStart(9)}  ${fails}`);
  }
  console.log('─'.repeat(72));
  console.log(`总体可用率 Overall uptime: ${uptime.toFixed(1)}%  (${ok}/${total})\n`);

  // ---- write reports ----
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    config: cfg,
    overall: { total, ok, uptime },
    byPage,
    results,
  };
  const reportsDir = join(ROOT, 'reports');
  mkdirSync(reportsDir, { recursive: true });
  const jsonPath = join(reportsDir, `monitor-${stamp}.json`);
  const mdPath = join(reportsDir, `monitor-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(mdPath, renderMarkdown(report));
  console.log('报告 Reports:');
  console.log(`  ${relative(ROOT, jsonPath)}`);
  console.log(`  ${relative(ROOT, mdPath)}`);
  if (results.some((r) => r.screenshot)) console.log('  失败截图 Failure screenshots: reports/screenshots/');

  if (uptime < cfg.failUnder) {
    console.log(`\n✗ uptime ${uptime.toFixed(1)}% < FAIL_UNDER=${cfg.failUnder}% → exit 1`);
    process.exitCode = 1;
  } else {
    console.log(`\n✓ uptime ${uptime.toFixed(1)}% ≥ FAIL_UNDER=${cfg.failUnder}%`);
  }
}

main().catch((e) => {
  console.error('monitor crashed:', e);
  process.exitCode = 1;
});
