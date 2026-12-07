import { describe, expect, it, vi } from 'vitest';
import type { AdminUser, Order, Product } from '../types';
import { customerReport, duration, orderReport, payState, variantRows } from '../pages/admin/Reports';

vi.mock('../context', () => ({ useApp: () => ({ go: vi.fn() }) }));

const order = (id: number, over: Partial<Order> = {}): Order => ({
  id, total: 100_000, status: 'Đã giao', full_name: 'Khách', phone: '0900000000', address: 'HCM', created_at: '2026-12-01T03:00:00', items: [],
  payment_method: 'cod', payment_status: 'Thanh toán khi nhận hàng', events: [], ...over,
});
const user = (id: number, over: Partial<AdminUser> = {}): AdminUser => ({
  id, name: `Khách ${id}`, email: `k${id}@hyma.vn`, username: null, phone: null, email_verified: true, google_linked: false, facebook_linked: false,
  role: 'user', simulated: false, created_at: '2026-12-01T03:00:00', orders: 0, ...over,
});

describe('admin reports', () => {
  it('counts orders by Việt Nam day, status and payment, and times each step from the logged events', () => {
    const orders = [
      // 17:30 UTC on 30/11 is 00:30 on 01/12 in Việt Nam: inside the range.
      order(1, { created_at: '2026-11-30T17:30:00', items: [{ name: 'Áo', thumbnail: '', size: 'M', quantity: 2, unit_price: 1 }],
        events: [{ status: 'Đã xác nhận', note: '', created_at: '2026-11-30T17:30:00' }, { status: 'Đang giao', note: '', created_at: '2026-12-01T05:30:00' },
          { status: 'Đã giao', note: '', created_at: '2026-12-02T17:30:00' }] }),
      order(2, { status: 'Đã hủy', payment_method: 'payos' }),
      order(3, { status: 'Đã xác nhận', voucher_code: 'HYMA10', items: [{ name: 'Váy', thumbnail: '', size: 'S', quantity: 1, unit_price: 1 }] }),
      // 16:59 UTC on 30/11 is 23:59 on 30/11 in Việt Nam: outside the range.
      order(4, { created_at: '2026-11-30T16:59:00' }),
    ];
    const r = orderReport(orders as Order[], '2026-12-01', '2026-12-07');
    expect(r.placed).toBe(3);
    expect(r.cancelled).toBe(1);
    expect(r.cancelRate).toBeCloseTo(1 / 3);
    expect(r.delivered).toBe(1);
    expect(r.open).toBe(1);
    expect(r.byStatus.map(s => s.count)).toEqual([0, 1, 0, 0, 1, 0, 1]);
    expect(r.byPayment).toEqual([{ method: 'cod', count: 2 }, { method: 'vietqr', count: 0 }, { method: 'payos', count: 1 }]);
    expect(r.unitsPerOrder).toBe(1.5);
    expect(r.voucherShare).toBe(0.5);
    expect(r.toShip).toEqual({ orders: 1, hours: 12 });
    expect(r.toDeliver).toEqual({ orders: 1, hours: 48 });
    expect(duration(12)).toBe('12 giờ');
    expect(duration(48)).toBe('2 ngày');
    expect(duration(0.25)).toBe('15 phút');
  });

  it('reports shoppers only: buyers, returning buyers and accounts made in the range', () => {
    const users = [
      user(1, { orders: 3 }), user(2, { orders: 1, simulated: true, created_at: '2026-10-01T03:00:00' }), user(3), user(4, { role: 'admin', orders: 5 }),
      user(5, { orders: 2, created_at: '2026-12-02T03:00:00' }),
    ];
    const r = customerReport(users, '2026-12-01', '2026-12-07');
    expect(r.total).toBe(4);
    expect(r.simulated).toBe(1);
    expect(r.buyers).toBe(3);
    expect(r.returning).toBe(2);
    expect(r.returnRate).toBeCloseTo(2 / 3);
    expect(r.joined).toBe(3);
    expect(r.joinedByDay).toEqual([{ date: '2026-12-01', count: 2 }, { date: '2026-12-02', count: 1 }]);
    expect(r.top.map(u => u.id)).toEqual([1, 5, 2]);
  });

  it('tells where the money of an order stands', () => {
    expect(payState(order(1, { status: 'Đã giao', payment_status: 'Đã thanh toán' }))).toBe('paid');
    expect(payState(order(2, { status: 'Đã xác nhận' }))).toBe('cod');
    expect(payState(order(3, { status: 'Đã xác nhận', payment_method: 'vietqr', payment_status: 'Chờ xác nhận chuyển khoản' }))).toBe('waiting');
    expect(payState(order(4, { status: 'Đã hủy', payment_method: 'payos', payment_status: 'Chờ thanh toán' }))).toBe('void');
    expect(payState(order(5, { status: 'Đã hủy', payment_method: 'payos', payment_status: 'Đã thanh toán' }))).toBe('refund');
  });

  it('distinguishes expired or failed online payments from a manual cancellation and a later successful payment', () => {
    const failed = { status: 'Thanh toán chưa thành công', note: 'payOS', created_at: '2026-12-07T01:00:00' };
    const expired = { ...failed, status: 'Đã hủy', note: 'Quá hạn thanh toán 30 phút: đơn tự hủy.' };
    const online = { payment_method: 'payos', payment_status: 'Chờ thanh toán' } as const;
    expect(payState(order(1, { ...online, events: [failed] }))).toBe('failed');
    expect(payState(order(2, { ...online, status: 'Đã hủy', events: [expired] }))).toBe('failed');
    expect(payState(order(3, { ...online, status: 'Đã hủy', events: [{ ...expired, note: 'Khách hủy đơn' }] }))).toBe('void');
    expect(payState(order(4, { ...online, payment_status: 'Đã thanh toán', events: [failed] }))).toBe('paid');
  });

  it('lists one row per size', () => {
    const product = { id: 7, name: 'Đầm', variants: [{ id: 1, size: 'S', color: 'Đen', stock: 0 }, { id: 2, size: 'M', color: 'Đen', stock: 4 }] } as Product;
    expect(variantRows([product]).map(r => [r.product.id, r.variant.size])).toEqual([[7, 'S'], [7, 'M']]);
  });
});
