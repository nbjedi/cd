# 集成测试入门案例 · 迷你订单服务

配套教程（先读这个）：[`docs/integration-testing-101.md`](../../docs/integration-testing-101.md)

一个刻意做小的「订单服务」，分三层，用来直观对比**单元测试**和**集成测试**。

```
src/
  pricing.mjs      # 第 1 层 · 纯业务逻辑（算钱）      —— 单元测试的对象
  orderRepo.mjs    # 第 2 层 · 存储（内存「数据库」）  —— 一个真实依赖
  server.mjs       # 第 3 层 · HTTP（把上两层缝合起来）
tests/
  pricing.unit.spec.ts           # 单元测试：只测 pricing（快、隔离）
  order-api.integration.spec.ts  # 集成测试：起真实服务 + 打接口 + 读写存储
playwright.config.ts             # 本案例专用（不需要浏览器）
```

## 跑起来（在仓库根目录）

```bash
npm install                  # 首次
npm run example:unit         # 只跑单元测试
npm run example:integration  # 只跑集成测试
npm run example              # 两个都跑
```

## 黄金实验：同一个 bug，谁能抓到？

把 `src/server.mjs` 里的 `body.couponCode` 改成 `body.coupon`（模拟字段名写错），再分别跑：

- `npm run example:unit` → **依然全绿**（pricing 没动，零件本身没错）
- `npm run example:integration` → **建单用例变红**（`Expected: 160 / Received: 200`）

这个只存在于「HTTP 层 → 业务层」接缝上的 bug，单元测试抓不到、只有集成测试能——完整解释见教程第 5 节。
