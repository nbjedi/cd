import { test, expect } from '@playwright/test';
import { lineTotal, discountRate, calcOrderTotal } from '../src/pricing.mjs';

// ============================ 单元测试（Unit Test）============================
// 只测「一个单元」——这里是 pricing.mjs 里的纯函数。
//   · 不启动服务器、不碰存储、不走网络 → 快（毫秒级）、稳（无外部依赖）。
//   · 直接 import 函数，给输入、断言输出。
//   · 失败时能精确定位：是「这个函数」算错了，而不是「链路某处」出了问题。
// 单元测试负责回答：「每个零件本身对不对？」
// ===========================================================================

test.describe('单元测试 · pricing（纯函数，隔离测）', () => {
  test('lineTotal：数量 × 单价', () => {
    expect(lineTotal({ unitPrice: 12.5, quantity: 2 })).toBe(25);
  });

  test('lineTotal：非法数量应抛错', () => {
    expect(() => lineTotal({ unitPrice: 10, quantity: 0 })).toThrow();
    expect(() => lineTotal({ unitPrice: -1, quantity: 1 })).toThrow();
  });

  test('discountRate：已知优惠码返回折扣，未知码不打折', () => {
    expect(discountRate('WELCOME10')).toBe(0.1);
    expect(discountRate('VIP20')).toBe(0.2);
    expect(discountRate('NOT_A_CODE')).toBe(0);
  });

  test('calcOrderTotal：多行求和后再打折', () => {
    const items = [
      { unitPrice: 100, quantity: 1 }, // 小计 100
      { unitPrice: 50, quantity: 2 }, //  小计 100
    ]; // 合计 200
    expect(calcOrderTotal(items, 'VIP20')).toBe(160); // 200 × (1 - 0.2)
    expect(calcOrderTotal(items, undefined)).toBe(200); // 无优惠码，不打折
  });

  test('calcOrderTotal：空 items 应抛错', () => {
    expect(() => calcOrderTotal([], 'VIP20')).toThrow();
  });
});
