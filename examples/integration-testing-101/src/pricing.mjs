// 第 1 层：纯业务逻辑（pure business logic）
// ------------------------------------------------------------------
// 「纯函数」= 相同输入永远得到相同输出、且没有副作用（不碰网络/数据库/文件/时间）。
// 这种代码天生适合「单元测试」：给输入、断言输出，快、稳、失败时能精确定位。

/** 单行小计：数量 × 单价。把校验放在离逻辑最近的地方，非法输入直接抛错。 */
export function lineTotal({ unitPrice, quantity }) {
  if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error('unitPrice 非法');
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity 非法');
  return unitPrice * quantity;
}

/** 优惠码 → 折扣率（0~1）。未知优惠码返回 0，即不打折。 */
const COUPONS = { WELCOME10: 0.1, VIP20: 0.2 };
export function discountRate(couponCode) {
  return COUPONS[couponCode] ?? 0;
}

/** 订单总价 = 各行小计之和，再按优惠码打折，四舍五入到「分」。 */
export function calcOrderTotal(items, couponCode) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('items 不能为空');
  const subtotal = items.reduce((sum, it) => sum + lineTotal(it), 0);
  const rate = discountRate(couponCode);
  return Math.round(subtotal * (1 - rate) * 100) / 100;
}
