import { defineConfig } from '@playwright/test';

// 这个入门案例是「API / 逻辑」层面的测试，不需要浏览器，所以不配 projects/browserName。
// 它和仓库根目录那份 playwright.config.ts（面向 cli.im 的浏览器 E2E 监测）互不干扰。
//
// 跑法（在仓库根目录执行）：
//   npm run example              # 单元 + 集成，全跑
//   npm run example:unit         # 只跑单元测试
//   npm run example:integration  # 只跑集成测试
export default defineConfig({
  testDir: './tests',
  timeout: 15_000,
  expect: { timeout: 5_000 },
  // 本案例的集成测试共享同一个内存存储，串行执行最好懂、最稳。
  // （真实项目里可以并行，前提是每个测试用独立数据、互不打架。）
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
});
