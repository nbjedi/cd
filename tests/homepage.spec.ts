import { test, expect } from '@playwright/test';
import { settings } from '../config/targets.mjs';

// The core assertion the user cares about: the homepage actually opens.
// Use this in CI / on every PR to gate. For raw stability numbers over many
// loads, run `npm run monitor` instead.
test.describe('首页可用性 Homepage availability', () => {
  test('主页能打开并渲染 loads and renders', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    const resp = await page.goto('/', {
      waitUntil: settings.waitUntil,
      timeout: settings.timeoutMs,
    });

    // No response object => DNS failure / connection refused / blocked — i.e. "打不开".
    expect(resp, '没有响应：网络错误 / DNS / 被拦截 (no response)').toBeTruthy();
    expect(resp!.status(), `HTTP 状态异常 status=${resp?.status()}`).toBeLessThan(400);

    // A non-empty <title> and a visible ready element => a real, rendered page.
    await expect(page).toHaveTitle(/.+/);
    await expect(page.locator(settings.readySelector).first()).toBeVisible();

    expect(pageErrors, `页面 JS 报错: ${pageErrors.join('; ')}`).toHaveLength(0);
  });
});
