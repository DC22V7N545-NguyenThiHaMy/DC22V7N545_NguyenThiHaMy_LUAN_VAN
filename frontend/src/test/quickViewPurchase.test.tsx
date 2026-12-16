import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { ProductGrid } from '../components/common';
import { ProductDetailView } from '../components/ProductDetail';
import { EMPTY_CART, type Product } from '../types';

const app = vi.hoisted(() => ({
  favorites: new Set<number>(),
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
