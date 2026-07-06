# cli.im 稳定性监测 · caoliao-e2e

给草料二维码（cli.im）主要页面做 **可用性 / 加载性能** 的循环监测，基于 [Playwright](https://playwright.dev)。

主要解决一个问题：**主页经常打不开** —— 这个工具反复打开页面，量化「多久失败一次、多慢、为什么失败」（超时 / 网络错误 / HTTP 错误 / 太慢），失败自动截图，产出 JSON + Markdown 报告。

> ⚠️ **在你本地跑，别只在服务器跑。** 「打不开」通常和网络/地域/线路有关，最该测的地方是你实际打不开的那张网。CI/云环境测出来「一切正常」可能只是因为它那条线路好。

---

## 快速开始

```bash
npm install
npx playwright install chromium      # 首次装浏览器（本仓库云环境已内置，可略过）

# 一次性探测（冒烟）
npm run monitor:once

# 默认循环：20 轮，每轮间隔 3s
npm run monitor

# 长时间浸泡：200 轮 × 10s ≈ 半小时，抓偶发抽风
npm run monitor:soak
```

跑完看 `reports/` 下的 `monitor-<时间>.md`（人看）和 `.json`（机器/CI 用）；失败截图在 `reports/screenshots/`。

---

## 两种模式

| 模式 | 命令 | 用途 |
|---|---|---|
| **循环监测**（核心） | `npm run monitor` | 反复探测，量化可用率 uptime% / p50 / p95 / 失败分类。回答「主页到底多稳」。 |
| **断言测试** | `npm test` | 单次通过/失败判定，适合接 CI、每个 PR 卡点。绿=能开，红=打不开。 |

> 📚 想搞懂**单元测试 / 集成测试 / E2E** 的区别？看 [`docs/integration-testing-101.md`](docs/integration-testing-101.md)，
> 配一个可跑的入门案例（`npm run example`），亲手复现「同一个 bug 单元测试全绿、只有集成测试能抓到」。

---

## 配置

**改测哪些页面** → 编辑 [`config/targets.mjs`](config/targets.mjs)，往 `pages` 里加：

```js
export const pages = [
  { name: '首页 Home', path: '/' },
  { name: '登录 Login', path: '/user/login' },   // 路径确认后再加，避免误报 404
];
```

**改运行参数** → 用环境变量（覆盖默认值）：

| 变量 | 默认 | 说明 |
|---|---|---|
| `BASE_URL` | `https://cli.im` | 目标站点 |
| `ITERATIONS` | `20` | 每个页面探测多少轮 |
| `INTERVAL_MS` | `3000` | 轮次间隔 |
| `TIMEOUT_MS` | `30000` | 单次导航超时（超过即判 `TIMEOUT`） |
| `WAIT_UNTIL` | `domcontentloaded` | `load` / `domcontentloaded` / `networkidle` |
| `SLOW_MS` | `8000` | 加载慢于此判 `SLOW`（仍算「开着」但降级） |
| `READY_SELECTOR` | `body` | 必须可见才算「渲染出来」；换成真实元素（如 logo）判定更严 |
| `HEADLESS` | `true` | `false` 可看到浏览器实时跑 |
| `FAIL_UNDER` | `100` | 总体可用率低于此则退出码 1（用于 CI 卡点） |

例：

```bash
# 用真实的目标线路、更严的渲染判定、可视化观察
BASE_URL=https://cli.im READY_SELECTOR="header" HEADLESS=false npm run monitor
```

---

## 怎么读结果（针对「打不开」）

失败会被分成四类，各自指向不同病因：

- **`NETWORK_ERROR`** —— 连不上：DNS 解析失败、连接被拒/重置、被墙/被策略拦截。多半是**网络/线路/DNS**问题。
- **`TIMEOUT`** —— 连上了但在超时内没加载完。**服务器慢 / 首字节慢 / 资源太重**。
- **`HTTP_5xx` / `HTTP_4xx`** —— 服务器明确返回错误。**后端/网关问题**（5xx）或路径/权限问题（4xx）。
- **`SLOW`** —— 能开但超过 `SLOW_MS`。**体验降级**，是「打不开」的前兆。

配合报告里的 `ttfb`（首字节时间）和 p95 判断是「网络层打不开」还是「应用层太慢」。

---

## 定时循环（持续监控）

- **cron（本机）**：`*/10 * * * * cd /path/to/repo && npm run monitor >> reports/cron.log 2>&1`
- **Claude Code `/loop`**：`/loop 10m npm run monitor` —— 每 10 分钟跑一次，抽风时能第一时间看到。
- **GitHub Actions**：把 `npm test` 接进 workflow，`schedule` 定时触发；失败时 `screenshot/video/trace` 自动作为 artifact 上传（已在 `playwright.config.ts` 配好 `only-on-failure` / `retain-on-failure`）。

---

## 关于这个云环境的说明

本仓库所在的 Claude Code 云环境**网络策略默认拦截了 `cli.im`**（proxy 返回 403）。所以：

- 框架的机制已在本环境验证可跑（浏览器启动、探测、计时、截图、报告全通）。
- **真实的 cli.im 稳定性数据请在你本地跑**——那才是「打不开」发生的地方。
- 若确实想在云环境跑，需要把 `cli.im` 加进该环境的网络放行名单。

---

## 下一步：接官方 Playwright 测试 Agent（可选）

想从「可用性监测」扩展到「功能回归」，直接上官方三件套（planner 探页面 → generator 生成用例 → healer 自愈失效定位符）：

```bash
npx playwright init-agents --loop=claude
```

会生成 `.claude/agents/{planner,generator,healer}.md`，和本项目的 `playwright.config.ts` 共存。
