// 第 2 层：存储层（repository）
// ------------------------------------------------------------------
// 一个极简的「数据库」：进程内内存存储。真实项目里这层会是 MySQL / Postgres / Redis…
// 对集成测试来说，它是一个「真实依赖」——我们把它连同上层一起测，而不是用 mock 替换掉。
// 它是「有状态的」（存东西会留下来），所以测试之间必须清理，否则会互相污染。

let seq = 0;
const store = new Map();

/** 清空存储并重置自增 id。测试的每个用例前调用，保证彼此独立。 */
export function reset() {
  seq = 0;
  store.clear();
}

/** 存一条订单，分配自增 id，返回落库后的完整对象。 */
export function saveOrder(order) {
  const id = ++seq;
  const saved = { id, ...order };
  store.set(id, saved);
  return saved;
}

/** 按 id 取订单，不存在返回 null。 */
export function findOrder(id) {
  return store.get(Number(id)) ?? null;
}
