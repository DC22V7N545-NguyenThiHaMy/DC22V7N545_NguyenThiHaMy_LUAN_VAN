import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { CheckoutPage } from '../pages/Cart';
import { OrdersPage } from '../pages/Account';
import type { Order } from '../types';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({ user: { id: 2, full_name: 'Khách thử nghiệm', email: 'test@example.com' }, toast }) }));

const order: Order = {
  id: 38, total: 420000, status: 'Đã xác nhận', full_name: 'Người nhận thử nghiệm', phone: '0901234567',
  address: '12 Đường Thử Nghiệm, TP.HCM', created_at: '2026-12-07T08:00:00', items: [],
  payment_method: 'payos', payment_status: 'Chờ thanh toán',
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  toast.mockReset();
  vi.mocked(api).mockReset().mockResolvedValue([order]);
});
afterEach(() => vi.unstubAllGlobals());

it('shows the pending order and updates to paid when the server returns that status', async () => {
  render(<MemoryRouter initialEntries={['/thanh-toan?don=38&payment=success']}><CheckoutPage /></MemoryRouter>);

  expect(await screen.findByRole('heading', { name: 'Đặt hàng thành công' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Chờ thanh toán');
  expect(screen.getByRole('region', { name: 'Địa chỉ giao hàng' })).toHaveTextContent(order.address);
  expect(screen.getByRole('link', { name: 'Theo dõi đơn hàng' })).toHaveAttribute('href', '/don-hang#don-38');
  expect(screen.getByRole('button', { name: 'Thanh toán qua payOS' })).toBeInTheDocument();

  vi.mocked(api).mockResolvedValue([{ ...order, payment_status: 'Đã thanh toán' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Cập nhật trạng thái' }));
  expect(await screen.findByText('Đã thanh toán')).toHaveClass('is-paid');
  expect(screen.queryByRole('button', { name: 'Thanh toán qua payOS' })).toBeNull();
});

it('keeps the order pending when the order history URL includes a success parameter', async () => {
  render(<MemoryRouter initialEntries={['/don-hang?payment=success']}><OrdersPage /></MemoryRouter>);

  expect(await screen.findByText('payOS · Chờ thanh toán')).toBeInTheDocument();
  expect(toast).not.toHaveBeenCalled();
});
