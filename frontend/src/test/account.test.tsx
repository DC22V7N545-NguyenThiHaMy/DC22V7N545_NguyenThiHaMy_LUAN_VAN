import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { AccountPage, OrdersPage } from '../pages/Account';
import type { Order } from '../types';

vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({
  user: { id: 2, full_name: 'Khách thử nghiệm', email: 'test@example.com', phone: '0901234567', preferences: {} },
  toast, go: useNavigate(),
}) }));

const order: Order = {
  id: 38, total: 420000, status: 'Đã giao', full_name: 'Khách thử nghiệm', phone: '0901234567',
  address: 'Địa chỉ riêng đơn số 38', created_at: '2026-12-07T08:00:00', items: [],
  payment_method: 'cod', payment_status: 'Thanh toán khi nhận hàng',
  events: [{ status: 'Đã giao', note: 'Đã nhận hàng', created_at: '2026-12-08T08:00:00' }],
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.mocked(api).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it('opens only the selected account panel from its URL and menu', async () => {
  vi.mocked(api).mockResolvedValue({ available: [], used: [], expired: [] });
  render(<MemoryRouter initialEntries={['/tai-khoan#ho-so']}><AccountPage /></MemoryRouter>);
  const menu = screen.getByRole('navigation', { name: 'Menu tài khoản' });

  expect(screen.getByRole('heading', { name: 'Hồ sơ cá nhân', level: 1 })).toBeInTheDocument();
  expect(screen.getByLabelText('Số điện thoại')).toHaveValue('0901234567');
  expect(within(menu).getByRole('link', { name: 'Hồ sơ cá nhân' })).toHaveAttribute('aria-current', 'page');
  expect(api).not.toHaveBeenCalled();

  fireEvent.click(within(menu).getByRole('link', { name: 'Voucher của tôi' }));
  expect(await screen.findByText('Hiện chưa có mã nào dùng được.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Voucher của tôi', level: 1 })).toBeInTheDocument();
  expect(screen.queryByLabelText('Số điện thoại')).toBeNull();
  expect(vi.mocked(api).mock.calls).toEqual([['/vouchers']]);
});

it('filters orders and opens details for only the selected order', async () => {
  vi.mocked(api).mockResolvedValue([order, { ...order, id: 41, status: 'Đang giao', address: 'Địa chỉ riêng đơn số 41' }]);
  render(<MemoryRouter initialEntries={['/don-hang']}><OrdersPage /></MemoryRouter>);
  await screen.findByRole('link', { name: 'Xem chi tiết đơn #HYMA00038' });

  const status = screen.getByRole('navigation', { name: 'Lọc đơn theo trạng thái' });
  fireEvent.click(within(status).getByRole('button', { name: /Hoàn thành/ }));
  expect(screen.queryByRole('link', { name: 'Xem chi tiết đơn #HYMA00041' })).toBeNull();
  expect(screen.queryByText(order.address)).toBeNull();

  fireEvent.click(screen.getByRole('link', { name: 'Xem chi tiết đơn #HYMA00038' }));
  expect(screen.getByRole('heading', { name: 'Chi tiết đơn hàng', level: 1 })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Vận chuyển' })).toHaveTextContent(order.address);
  expect(screen.getByRole('region', { name: 'Lịch sử trạng thái' })).toHaveTextContent('Đã nhận hàng');
  expect(screen.getByLabelText('Chọn đơn hàng')).toHaveValue('38');
  expect(screen.getByRole('link', { name: 'Chi tiết đơn hàng' })).toHaveAttribute('aria-current', 'page');

  fireEvent.change(screen.getByLabelText('Chọn đơn hàng'), { target: { value: '41' } });
  const shipping = screen.getByRole('region', { name: 'Vận chuyển' });
  expect(shipping).toHaveTextContent('Địa chỉ riêng đơn số 41');
  expect(shipping).not.toHaveTextContent(order.address);
});
