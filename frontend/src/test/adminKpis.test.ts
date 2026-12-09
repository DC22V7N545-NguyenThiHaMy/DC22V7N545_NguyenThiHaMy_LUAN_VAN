import { describe, expect, it } from 'vitest';
import { daysBack, orderKpis } from '../pages/admin/adminKpis';
import { customerKpis } from '../pages/admin/segments';

// The tiles on top of Đơn hàng and Khách hàng (plan 2026-12-09-admin-reference-ui, G1).
describe('order tiles', () => {
  it('count every status but leave cancelled orders out of the money', () => {
    const kpis = orderKpis([
      { status: 'Chờ xác nhận', total: 100_000 }, { status: 'Đã giao', total: 250_000 }, { status: 'Đã giao', total: 50_000 },
      { status: 'Đã hủy', total: 999_000 }, { status: 'Đang giao', total: 10_000 },
    ]);
    expect(kpis).toEqual({ total: 5, value: 410_000, waiting: 1, done: 2, cancelled: 1 });
    expect(orderKpis([])).toEqual({ total: 0, value: 0, waiting: 0, done: 0, cancelled: 0 });
  });

  it('count the quick ranges back from today, both ends included', () => {
    expect(daysBack('2026-12-09', 7)).toBe('2026-12-03');
    expect(daysBack('2026-12-09', 30)).toBe('2026-11-10');
    expect(daysBack('2026-03-01', 1)).toBe('2026-03-01');
  });
});

describe('customer tiles', () => {
  const at = Date.parse('2026-12-09T05:00:00Z');
  const shoppers = [
    { kept_orders: 0, spent: 0, last_order_at: null, created_at: '2026-12-01T00:00:00' },             // new, never bought
    { kept_orders: 1, spent: 400_000, last_order_at: '2026-12-05T00:00:00', created_at: '2026-01-02T00:00:00' },
    { kept_orders: 3, spent: 6_000_000, last_order_at: '2026-08-01T00:00:00', created_at: '2025-05-02T00:00:00' },  // VIP, at risk
    { kept_orders: 2, spent: 1_600_000, last_order_at: '2026-11-20T00:00:00', created_at: '2026-11-15T00:00:00' },  // new, returning
  ];

  it('average and repeat over the buyers only', () => {
    const kpis = customerKpis(shoppers, at);
    expect(kpis.total).toBe(4);
    expect(kpis.buyers).toBe(3);
    expect(kpis.averageSpend).toBe(Math.round(8_000_000 / 3));
    expect(kpis.repeatRate).toBeCloseTo(2 / 3);
    expect(kpis.vip).toBe(1);
    expect(kpis.atRisk).toBe(1);
    expect(kpis.newShoppers).toBe(2);
  });

  it('give zeros, not NaN, when nobody bought', () => {
    const kpis = customerKpis([shoppers[0]], at);
    expect(kpis.averageSpend).toBe(0);
    expect(kpis.repeatRate).toBe(0);
  });
});
