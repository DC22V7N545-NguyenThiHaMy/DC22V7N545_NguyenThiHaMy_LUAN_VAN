import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { CheckoutPage } from '../pages/Cart';
import type { Cart, VoucherWallet, WalletVoucher } from '../types';

// The shopper's own codes under the checkout code field (11/12/2026): a click applies, a second click takes it off, and a
// code the order cannot use yet is locked with its reason.
const app = vi.hoisted(() => ({ go: () => {}, setCart: () => {}, toast: () => {} }));
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({
  ...app, user: { id: 2, full_name: 'Khách thử nghiệm', email: 'test@example.com', phone: '0901234567' }, providers: { vietqr: false, payos: false },
}) }));

const code = (c: string, kind: WalletVoucher['kind'], value: number, min_order: number): WalletVoucher =>
  ({ code: c, description: '', kind, value, min_order, max_discount: null, expires_at: null, remaining: null });
const wallet: VoucherWallet = {
  available: [code('HYMA10', 'percent', 10, 500000), code('CHAOBAN', 'fixed', 50000, 300000), code('FREESHIP', 'shipping', 30000, 0)],
  used: [], expired: [],
};
const cartOf = (total: number, shipping: number) => ({
  items: [{ id: 1, quantity: 1, size: 'M', stock: 5, variant_id: 11,
    product: { id: 7, name: 'Váy thử nghiệm', thumbnail: '/static/images/thu.jpg', color: 'Đen', price: total, sale_price: null } }],
  total, shipping, count: 1,
}) as unknown as Cart;

function serve(cart: Cart) {
  vi.mocked(api).mockReset().mockImplementation((async (path: string) => {
    if (path === '/cart') return cart;
    if (path === '/vouchers') return wallet;
    if (path === '/shipping/zones') return { free_from: 999000, zones: [] };
    if (path === '/points') return { balance: 0, earned: 0, tier: null, next: null, rate: 0, redeem_rate: 0, entries: [] };
    if (path === '/addresses') return { limit: 5, addresses: [] };
    if (path.startsWith('/cart/voucher?')) {
      const applied = new URLSearchParams(path.split('?')[1]).get('code');
      return { code: applied, description: 'Giảm 50.000đ cho đơn từ 300.000đ', discount: 50000, shipping_discount: 0, subtotal: cart.total, shipping: cart.shipping, total: cart.total + cart.shipping - 50000 };
    }
    throw new Error(`unexpected ${path}`);
  }) as typeof api);
}

beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })));
afterEach(() => vi.unstubAllGlobals());

it('applies a wallet code with one click, takes it off with a second, and locks a code the order is too small for', async () => {
  serve(cartOf(400000, 30000));
  render(<MemoryRouter initialEntries={['/thanh-toan']}><CheckoutPage /></MemoryRouter>);

  const list = await screen.findByRole('list', { name: 'Mã của bạn · chọn để áp dụng' });
  const picks = within(list).getAllByRole('button');
  // Usable codes first, then the locked one.
  expect(picks.map(b => b.dataset.voucherPick)).toEqual(['CHAOBAN', 'FREESHIP', 'HYMA10']);
  expect(picks[2]).toBeDisabled();
  expect(picks[2]).toHaveTextContent('Mua thêm 100.000₫ để dùng mã này');

  fireEvent.click(picks[0]);
  await waitFor(() => expect(picks[0]).toHaveAttribute('aria-pressed', 'true'));
  expect(vi.mocked(api).mock.calls.some(([path]) => path.startsWith('/cart/voucher?') && path.includes('code=CHAOBAN'))).toBe(true);
  expect(screen.getByRole('textbox', { name: 'Mã giảm giá' })).toHaveValue('CHAOBAN');
  expect(screen.getByText('Giảm giá · mã CHAOBAN')).toBeInTheDocument();

  fireEvent.click(picks[0]);
  expect(picks[0]).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('textbox', { name: 'Mã giảm giá' })).toHaveValue('');
});

it('locks the free-shipping code when the order already ships free', async () => {
  serve(cartOf(1000000, 0));
  render(<MemoryRouter initialEntries={['/thanh-toan']}><CheckoutPage /></MemoryRouter>);

  const freeship = await screen.findByRole('button', { name: /FREESHIP/ });
  expect(freeship).toBeDisabled();
  expect(freeship).toHaveTextContent('Đơn này đã được miễn phí vận chuyển');
  expect(screen.getByRole('button', { name: /HYMA10/ })).toBeEnabled();
});
