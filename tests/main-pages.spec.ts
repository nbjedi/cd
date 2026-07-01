import { test, expect } from '@playwright/test';
import { pages, settings } from '../config/targets.mjs';

// One availability check per configured main page. Add pages in config/targets.mjs.
for (const pg of pages) {
  test(`可用性 ${pg.name} (${pg.path})`, async ({ page }) => {
    const resp = await page.goto(pg.path, {
      waitUntil: settings.waitUntil,
      timeout: settings.timeoutMs,
    });
    expect(resp, '没有响应：网络错误 / DNS / 被拦截 (no response)').toBeTruthy();
    expect(resp!.status(), `HTTP 状态异常 status=${resp?.status()}`).toBeLessThan(400);
    await expect(page.locator(settings.readySelector).first()).toBeVisible();
  });
}
