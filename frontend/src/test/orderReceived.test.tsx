import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { OrdersPage } from '../pages/Account';
import { OrderDetail } from '../pages/admin/OrderDetail';
import type { AdminOrder, Order } from '../types';

// "Đã nhận được hàng" is the customer's (owner, 18/12/2026; plan 2026-12-18-customer-confirms-delivery): the button is in
// their orders, the admin has no "Hoàn thành đơn".
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
const app = vi.hoisted(() => ({ toast: vi.fn(), confirmAction: vi.fn(), showModal: vi.fn(), closeModal: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({
  user: { id: 2, full_name: 'Khách thử nghiệm', email: 'test@example.com', phone: '0901234567', preferences: {} },
  ...app, go: useNavigate(),
}) }));

const shipping: Order = {
  id: 41, total: 420000, status: 'Đang giao', full_name: 'Khách thử nghiệm', phone: '0901234567',
  address: 'Địa chỉ mô phỏng', created_at: '2026-12-10T08:00:00', items: [],
  payment_method: 'cod', payment_status: 'Thanh toán khi nhận hàng', cancellable: false,
  receivable: true, auto_complete_at: '2026-12-19T08:00:00',
  events: [{ status: 'Đang giao', note: 'Đơn hàng đã được bàn giao cho đơn vị vận chuyển.', created_at: '2026-12-12T08:00:00' }],
};
const done: Order = { ...shipping, status: 'Đã giao', payment_status: 'Đã thanh toán', receivable: false, auto_complete_at: null };

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.clearAllMocks();
  vi.mocked(api).mockReset();
});
// Unmount first: a page still settling runs its effects (motionAllowed reads matchMedia) before the stub goes.
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function ordersPage() {
  return render(<MemoryRouter initialEntries={['/don-hang']}><OrdersPage /></MemoryRouter>);
}

it('lets the customer confirm receipt of an order on its way', async () => {
  vi.mocked(api).mockImplementation(async (path: string) => (path === '/orders/41/received' ? done : [shipping]) as never);
  app.confirmAction.mockResolvedValue(true);
  ordersPage();
  const confirm = await screen.findByRole('button', { name: 'Đã nhận được hàng' });
  expect(screen.getByText(/đơn tự hoàn thành ngày 19\/12\/2026 nếu bạn chưa xác nhận/)).toBeInTheDocument();
  fireEvent.click(confirm);

  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders/41/received', { method: 'POST' }));
  expect(app.confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bạn đã nhận được đơn #HYMA00041?', confirmLabel: 'Đã nhận được hàng' }));
  await waitFor(() => expect(app.toast).toHaveBeenCalledWith('Cảm ơn bạn! Đơn hàng đã hoàn thành.'));
});

it('does nothing when the customer backs out, and shows no button once the order is complete', async () => {
  vi.mocked(api).mockResolvedValue([shipping, { ...done, id: 38 }]);
  app.confirmAction.mockResolvedValue(false);
  ordersPage();
  const buttons = await screen.findAllByRole('button', { name: 'Đã nhận được hàng' });
  expect(buttons).toHaveLength(1);
  fireEvent.click(buttons[0]);

  await waitFor(() => expect(app.confirmAction).toHaveBeenCalledOnce());
  expect(api).not.toHaveBeenCalledWith('/orders/41/received', expect.anything());
  expect(app.toast).not.toHaveBeenCalled();
});

it('gives the admin no way to complete an order on its way, only to record a failed delivery', () => {
  const order = { ...shipping, customer_email: 'test@example.com' } as AdminOrder;
  render(<MemoryRouter><OrderDetail initialOrder={order} canEdit onChange={vi.fn()} /></MemoryRouter>);

  expect(screen.queryByRole('button', { name: 'Hoàn thành đơn' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Ghi nhận giao thất bại' })).toHaveClass('outline');
  expect(screen.getByText(/Chờ khách xác nhận đã nhận hàng · đơn tự hoàn thành ngày 19\/12\/2026 nếu khách chưa xác nhận\./)).toBeInTheDocument();
});
