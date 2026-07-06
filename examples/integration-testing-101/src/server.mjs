// 第 3 层：HTTP 层（把三层缝合在一起）
// ------------------------------------------------------------------
// 这一层不含业务规则，它的职责是「接线」：解析请求 → 校验 → 调用业务层计算 →
// 交给存储层落库 → 组织响应。集成测试要验证的，正是这几条「接缝（seam）」：
//   请求解析 → 校验 → 计算 → 存 → 取，整条链路拼起来对不对。
// 用 Node 内置的 http，不引第三方框架，方便你聚焦在「集成」本身。

import { createServer as createHttpServer } from 'node:http';
import { calcOrderTotal } from './pricing.mjs';
import { saveOrder, findOrder } from './orderRepo.mjs';

// 读取并解析 JSON body（够用即可，不追求生产级健壮）。
function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/**
 * 造一个 http.Server，但不 listen —— 由调用方（比如测试）决定何时、在哪个端口启动。
 * 这种「工厂函数」写法让集成测试可以：起服务 → 打请求 → 关服务，干净利落。
 */
export function createServer() {
  return createHttpServer(async (req, res) => {
    try {
      // POST /orders —— 建单：校验 → 计算总价 → 落库
      if (req.method === 'POST' && req.url === '/orders') {
        const body = await readJson(req);
        if (!Array.isArray(body.items) || body.items.length === 0) {
          return send(res, 400, { error: 'items 不能为空' });
        }
        let total;
        try {
          total = calcOrderTotal(body.items, body.couponCode);
        } catch (e) {
          return send(res, 400, { error: String(e.message) });
        }
        const saved = saveOrder({ items: body.items, couponCode: body.couponCode ?? null, total });
        return send(res, 201, saved);
      }

      // GET /orders/:id —— 查单
      const match = req.method === 'GET' && req.url.match(/^\/orders\/(\d+)$/);
      if (match) {
        const order = findOrder(match[1]);
        return order ? send(res, 200, order) : send(res, 404, { error: 'not found' });
      }

      return send(res, 404, { error: 'route not found' });
    } catch {
      return send(res, 400, { error: 'bad request' });
    }
  });
}
