import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { CartDrawer } from '../components/CartDrawer';
import { EMPTY_CART, type Cart, type Product } from '../types';

// "+" in the bag at what the size has left (owner, 18/12/2026): it looks off and a press says why, without a request.
const product = {
  id: 1, name: 'Áo cardigan', description: '', price: 420000, original_price: null, gender: 'Nữ', color: 'Nâu', material: 'Len',
  style: 'Nữ tính', season: 'Thu', thumbnail: '/static/images/cardigan.jpg', category_id: 1, brand_id: 1, category: 'Áo',
  brand: 'HỲ.MA', stock: 5, created_at: '2026-12-08', is_new: true, images: [], variants: [{ id: 12, size: 'M', color: 'Nâu', stock: 5 }],
} as Product;
const app = vi.hoisted(() => ({
  user: { id: 2 }, cart: { items: [], total: 0, shipping: 0, count: 0 } as Cart, setCart: vi.fn(), excludedCartVariants: new Set<number>(),
  cartOpen: true, closeCart: vi.fn(), toast: vi.fn(), go: vi.fn(),
}));
vi.mock('../context', () => ({ useApp: () => app }));
vi.mock('../api/api', async original => ({ ...await original<typeof import('../api/api')>(), api: vi.fn() }));

function bagWith(quantity: number): Cart {
  return { ...EMPTY_CART, items: [{ id: 7, quantity, size: 'M', stock: 5, variant_id: 12, product }], total: 420000 * quantity, count: quantity };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api).mockReset().mockImplementation(async () => app.cart);
});

it('tells the shopper the size has no more when "+" is pressed at the stock', () => {
  app.cart = bagWith(5);
  render(<CartDrawer />);
  const plus = screen.getByRole('button', { name: 'Tăng số lượng Áo cardigan' });
  expect(plus).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(plus);

  expect(app.toast).toHaveBeenCalledWith('Size M chỉ còn 5 sản phẩm.', true);
  expect(api).not.toHaveBeenCalledWith('/cart/7', expect.anything());
});

it('still raises the quantity below the stock', () => {
  app.cart = bagWith(2);
  render(<CartDrawer />);
  const plus = screen.getByRole('button', { name: 'Tăng số lượng Áo cardigan' });
  expect(plus).not.toHaveAttribute('aria-disabled');
  fireEvent.click(plus);

  expect(api).toHaveBeenCalledWith('/cart/7', { method: 'PATCH', body: { quantity: 3 } });
});

it('says how many are left when a larger number is typed', () => {
  app.cart = bagWith(2);
  render(<CartDrawer />);
  const field = screen.getByRole('textbox', { name: 'Số lượng Áo cardigan' });
  fireEvent.change(field, { target: { value: '9' } });
  fireEvent.blur(field);

  expect(app.toast).toHaveBeenCalledWith('Size M chỉ còn 5 sản phẩm.', true);
  expect(api).toHaveBeenCalledWith('/cart/7', { method: 'PATCH', body: { quantity: 5 } });
});
