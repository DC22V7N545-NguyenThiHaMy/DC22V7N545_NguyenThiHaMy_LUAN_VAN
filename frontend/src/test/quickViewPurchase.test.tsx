import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { ProductGrid } from '../components/common';
import { ProductDetailView } from '../components/ProductDetail';
import { EMPTY_CART, type Cart, type Product } from '../types';

const app = vi.hoisted(() => ({
  favorites: new Set<number>(),
  cart: { items: [], total: 0, shipping: 0, count: 0 } as Cart,
  requireLogin: vi.fn(() => true),
  setCart: vi.fn(),
  closeModal: vi.fn(),
  go: vi.fn(),
  openCart: vi.fn(),
  toast: vi.fn(),
}));
vi.mock('../context', () => ({ useApp: () => app }));
vi.mock('../api/api', async original => ({ ...await original<typeof import('../api/api')>(), api: vi.fn() }));

const product: Product = {
  id: 1, name: 'Áo cardigan', description: '', price: 420000, original_price: null,
  gender: 'Nữ', color: 'Nâu', material: 'Len', style: 'Nữ tính', season: 'Thu', thumbnail: '/static/images/cardigan.jpg',
  category_id: 1, brand_id: 1, category: 'Áo', brand: 'HỲ.MA', stock: 9, created_at: '2026-12-08', is_new: true, images: [],
  variants: [{ id: 11, size: 'S', color: 'Nâu', stock: 4 }, { id: 12, size: 'M', color: 'Nâu', stock: 5 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  app.cart = EMPTY_CART;
  vi.mocked(api).mockReset().mockResolvedValue(EMPTY_CART);
});

it('buys the selected size and quantity from quick view and opens checkout for that variant', async () => {
  render(<ProductDetailView p={product} modal />);
  fireEvent.click(screen.getByRole('button', { name: 'Size M, còn 5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng chọn mua' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mua ngay' }));

  expect(api).toHaveBeenCalledWith('/cart', { method: 'POST', body: { variant_id: 12, quantity: 2 } });
  await waitFor(() => expect(app.go).toHaveBeenCalledWith('/thanh-toan?chon=12'));
  expect(app.closeModal).toHaveBeenCalledOnce();
  expect(app.openCart).not.toHaveBeenCalled();
});

it('shows an error and keeps quick view open when the cart update fails', async () => {
  vi.mocked(api).mockRejectedValueOnce(new Error('Không đủ hàng trong kho.'));
  render(<ProductDetailView p={product} modal />);
  const buy = screen.getByRole('button', { name: 'Mua ngay' });
  fireEvent.click(buy);

  expect(buy).toBeDisabled();
  await waitFor(() => expect(app.toast).toHaveBeenCalledWith('Không đủ hàng trong kho.', true));
  expect(buy).toBeEnabled();
  expect(app.closeModal).not.toHaveBeenCalled();
  expect(app.go).not.toHaveBeenCalled();
});

it('disables Buy now in quick view when all sizes are out of stock', () => {
  render(<ProductDetailView p={{ ...product, stock: 0, variants: product.variants.map(variant => ({ ...variant, stock: 0 })) }} modal />);
  expect(screen.getByRole('button', { name: 'Mua ngay' })).toBeDisabled();
});

it('offers both purchase actions in the catalogue and opens quick view to choose a size', () => {
  const openQuick = vi.fn();
  render(<ProductGrid items={[product]} catalog onQuick={openQuick} />);
  expect(screen.getByRole('button', { name: `Thêm ${product.name} vào giỏ` })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: `Mua ngay ${product.name}` }));

  expect(openQuick).toHaveBeenCalledWith(product.id);
  expect(api).not.toHaveBeenCalled();
});

it('checks out only the available variant for a single-size card and blocks a duplicate cart update', async () => {
  const openQuick = vi.fn();
  render(<ProductGrid items={[{ ...product, variants: [product.variants[0]] }]} onQuick={openQuick} />);
  const buy = screen.getByRole('button', { name: `Mua ngay ${product.name}` });
  fireEvent.click(buy);
  fireEvent.click(buy);

  expect(api).toHaveBeenCalledExactlyOnceWith('/cart', { method: 'POST', body: { variant_id: 11, quantity: 1 } });
  await waitFor(() => expect(app.go).toHaveBeenCalledWith('/thanh-toan?chon=11'));
  expect(openQuick).not.toHaveBeenCalled();
});

it('lets the shopper pick more than 20 when the size has them', async () => {
  const roomy = { ...product, variants: [{ id: 13, size: 'S', color: 'Nâu', stock: 335 }] };
  render(<ProductDetailView p={roomy} modal />);
  const field = screen.getByRole('textbox', { name: 'Số lượng chọn mua' });
  fireEvent.change(field, { target: { value: '334' } });
  fireEvent.blur(field);
  const plus = screen.getByRole('button', { name: 'Tăng số lượng chọn mua' });
  expect(plus).not.toHaveAttribute('aria-disabled');
  fireEvent.click(plus);
  expect(field).toHaveValue('335');
  expect(app.toast).not.toHaveBeenCalled();
  // At the most "+" looks off, and pressing it again says why instead of doing nothing.
  expect(plus).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(plus);
  expect(field).toHaveValue('335');
  expect(app.toast).toHaveBeenCalledWith('Size S chỉ còn 335 sản phẩm, bạn đã chọn tối đa.', true);
  fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));

  expect(api).toHaveBeenCalledWith('/cart', { method: 'POST', body: { variant_id: 13, quantity: 335 } });
  await waitFor(() => expect(app.openCart).toHaveBeenCalledOnce());
});

it('takes what the bag already holds for the size off the most one can pick', () => {
  app.cart = { ...EMPTY_CART, items: [{ id: 7, quantity: 3, size: 'M', stock: 5, variant_id: 12, product }], count: 3 };
  render(<ProductDetailView p={product} modal />);
  fireEvent.click(screen.getByRole('button', { name: 'Size M, còn 5' }));
  expect(screen.getByText('Size M: còn hàng (5) · giỏ hàng đã có 3')).toBeInTheDocument();
  const field = screen.getByRole('textbox', { name: 'Số lượng chọn mua' });
  fireEvent.change(field, { target: { value: '5' } });
  fireEvent.blur(field);

  expect(field).toHaveValue('2');
  const message = 'Size M còn 5 sản phẩm, giỏ hàng đã có 3 nên bạn chỉ chọn thêm được tối đa 2.';
  expect(app.toast).toHaveBeenCalledWith(message, true);
  const plus = screen.getByRole('button', { name: 'Tăng số lượng chọn mua' });
  expect(plus).toHaveAttribute('aria-disabled', 'true');
  vi.mocked(app.toast).mockClear();
  fireEvent.click(plus);
  expect(field).toHaveValue('2');
  expect(app.toast).toHaveBeenCalledWith(message, true);
});

it('says the bag already holds all that is left when nothing more can be added', () => {
  app.cart = { ...EMPTY_CART, items: [{ id: 7, quantity: 5, size: 'M', stock: 5, variant_id: 12, product }], count: 5 };
  render(<ProductDetailView p={product} modal />);
  fireEvent.click(screen.getByRole('button', { name: 'Size M, còn 5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng chọn mua' }));
  const message = 'Giỏ hàng đã có đủ 5 sản phẩm size M, là toàn bộ số còn lại. Bấm “Mua ngay” để đặt hàng.';

  expect(screen.getByRole('textbox', { name: 'Số lượng chọn mua' })).toHaveValue('1');
  expect(app.toast).toHaveBeenCalledWith(message, true);
  vi.mocked(app.toast).mockClear();
  fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));
  expect(app.toast).toHaveBeenCalledWith(message, true);
  expect(api).not.toHaveBeenCalled();
});

it('goes on to checkout with what the bag holds when Buy now finds the size already all in the bag', () => {
  app.cart = { ...EMPTY_CART, items: [{ id: 7, quantity: 5, size: 'M', stock: 5, variant_id: 12, product }], count: 5 };
  render(<ProductDetailView p={product} modal />);
  fireEvent.click(screen.getByRole('button', { name: 'Size M, còn 5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mua ngay' }));

  expect(api).not.toHaveBeenCalled();
  expect(app.closeModal).toHaveBeenCalledOnce();
  expect(app.go).toHaveBeenCalledWith('/thanh-toan?chon=12');
  expect(app.toast).not.toHaveBeenCalled();
});
