import { test, expect, request as playwrightRequest } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import type { Server } from 'node:http';
import { createServer } from '../src/server.mjs';
import { reset } from '../src/orderRepo.mjs';

// ========================= 集成测试（Integration Test）=========================
// 把「HTTP 层 + 业务层 + 存储层」真实地拼起来一起测：
//   · 启动一个真的服务器、发真的 HTTP 请求、用真的（内存）存储。
//   · 不 mock 内部依赖 —— 我们要测的就是这些模块「拼在一起」对不对。
// 集成测试负责回答：「零件装到一起，接缝对得上吗？」
//   —— 请求解析、字段名对不对、校验有没有生效、算出来的值有没有真的存进去、
//      再读回来是不是一致。这些「接缝 bug」，单元测试各自都绿、却谁也发现不了。
// ===========================================================================

let server: Server;
let api: APIRequestContext;

test.beforeAll(async () => {
  server = createServer();
  // listen(0)：让系统分配一个空闲端口，避免和别的进程撞端口。
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  // Playwright 自带的 API 客户端（不需要浏览器），专门用来测 HTTP 接口。
  api = await playwrightRequest.newContext({ baseURL: `http://127.0.0.1:${port}` });
});

test.afterAll(async () => {
  await api.dispose();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

// 关键原则：每个用例前清空存储，让用例之间互不影响（独立、可任意顺序、可并行）。
test.beforeEach(() => reset());

test('建单 → 计算总价并落库 → 再查回来一致', async () => {
  // 1) POST 建单：服务器要把 items + couponCode 交给 pricing 算对总价
  const create = await api.post('/orders', {
    data: {
      items: [
        { unitPrice: 100, quantity: 1 },
        { unitPrice: 50, quantity: 2 },
      ],
      couponCode: 'VIP20',
    },
  });
  expect(create.status()).toBe(201);
  const created = await create.json();
  expect(created.id).toBeGreaterThan(0);
  expect(created.total).toBe(160); // 200 × (1 - 0.2)，证明「HTTP → 业务层」这条缝对了

  // 2) GET 查回来：证明「真的存进去了」，且 HTTP ↔ 存储层的往返一致
  //    —— 这条缝，纯函数单元测试永远覆盖不到。
  const fetched = await api.get(`/orders/${created.id}`);
  expect(fetched.status()).toBe(200);
  expect(await fetched.json()).toMatchObject({ id: created.id, total: 160 });
});

test('items 为空 → 返回 400（校验层在链路里真的生效）', async () => {
  const res = await api.post('/orders', { data: { items: [] } });
  expect(res.status()).toBe(400);
});

test('查不存在的订单 → 返回 404', async () => {
  const res = await api.get('/orders/999');
  expect(res.status()).toBe(404);
});
