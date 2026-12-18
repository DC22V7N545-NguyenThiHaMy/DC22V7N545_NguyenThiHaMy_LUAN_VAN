import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { OrdersSection } from '../pages/admin/Orders';
import type { AdminOrder } from '../types';

// The admin order list's status tabs fit one row (owner, 18/12/2026): seven tabs, "Đã xác nhận" counted under "Đang chuẩn bị",
// and a transfer waiting to be checked shown as a line under the tabs instead of a tab of its own.
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
const app = vi.hoisted(() => ({ toast: vi.fn(), confirmAction: vi.fn(), showModal: vi.fn(), closeModal: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({
  user: { id: 1, role: 'admin', full_name: 'Quản trị', email: 'admin@example.com', preferences: {} },
  ...app, go: useNavigate(),
}) }));

const order = (id: number, status: string, extra: Partial<AdminOrder> = {}) => ({
  id, total: 300000, status, full_name: `Khách ${id}`, phone: '0901234567', address: 'Địa chỉ mô phỏng',
  created_at: '2026-12-10T08:00:00', items: [], payment_method: 'cod', payment_status: 'Thanh toán khi nhận hàng',
  customer_email: `khach${id}@example.com`, ...extra,
}) as AdminOrder;
const ORDERS = [
  order(1, 'Chờ xác nhận'),
  order(2, 'Chờ xác nhận', { payment_method: 'vietqr', payment_status: 'Chờ xác nhận chuyển khoản' }),
  order(3, 'Đã xác nhận'), order(4, 'Đang chuẩn bị'), order(5, 'Đang giao'),
  order(6, 'Đã giao'), order(7, 'Đã giao'), order(8, 'Giao hàng thất bại'), order(9, 'Đã hủy'),
];

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.clearAllMocks();
  vi.mocked(api).mockResolvedValue(ORDERS);
});
// Unmount first: a page still settling runs its effects (motionAllowed reads matchMedia) before the stub goes.
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function tabsAt(address: string) {
  render(<MemoryRouter initialEntries={[address]}><OrdersSection /></MemoryRouter>);
  const nav = await screen.findByRole('navigation', { name: 'Lọc đơn hàng theo trạng thái' });
  return within(nav).getAllByRole('link').map(link => link.textContent);
}

it('shows seven status tabs, "Đã xác nhận" counted under "Đang chuẩn bị"', async () => {
  expect(await tabsAt('/quan-tri/don-hang')).toEqual(
    ['Tất cả9', 'Chờ xác nhận2', 'Đang chuẩn bị2', 'Đang giao1', 'Hoàn thành2', 'Giao thất bại1', 'Đã hủy1']);
  const hint = screen.getByText((_, node) => node?.hasAttribute('data-transfer-hint') ?? false);
  expect(hint).toHaveTextContent('1 đơn chuyển khoản chờ xác nhận tiền · Xem');
  expect(within(hint).getByRole('link', { name: 'Xem' })).toHaveAttribute('href', '/quan-tri/don-hang?loc=chuyen-khoan');
});

it('lists both confirmed and packing orders under "Đang chuẩn bị"', async () => {
  await tabsAt('/quan-tri/don-hang?loc=dang-chuan-bi');
  expect(screen.getAllByText('Khách 3').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Khách 4').length).toBeGreaterThan(0);
  expect(screen.queryByText('Khách 1')).toBeNull();
});

it('keeps the overview links working: the filter in use shows after the seven tabs', async () => {
  expect(await tabsAt('/quan-tri/don-hang?loc=chuyen-khoan')).toEqual(
    ['Tất cả9', 'Chờ xác nhận2', 'Đang chuẩn bị2', 'Đang giao1', 'Hoàn thành2', 'Giao thất bại1', 'Đã hủy1', 'Chờ xác nhận tiền1']);
  expect(screen.queryByText((_, node) => node?.hasAttribute('data-transfer-hint') ?? false)).toBeNull();
  expect(screen.getAllByText('Khách 2').length).toBeGreaterThan(0);
  expect(screen.queryByText('Khách 1')).toBeNull();
});

it('opens "Đang xử lý" from the overview as the first three statuses together', async () => {
  expect((await tabsAt('/quan-tri/don-hang?loc=cho-giao')).at(-1)).toBe('Đang xử lý4');
});
