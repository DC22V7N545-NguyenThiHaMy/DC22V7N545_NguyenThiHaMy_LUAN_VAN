import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import Detail from '../pages/Detail';
import ForYou from '../pages/ForYou';
import { HomeForYou } from '../pages/Home';
import { catalogFallbackMessage } from '../api/recommendationFallback';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../api/track', async importOriginal => ({ ...await importOriginal<typeof import('../api/track')>(), track, recentlyViewed: () => [] }));
vi.mock('../context', () => ({ useApp: () => ({ user: null, favorites: new Set(), go: vi.fn(), openCart: vi.fn(), showModal: vi.fn() }) }));
vi.mock('../components/ProductDetail', () => ({
  ProductDetailView: ({ p }: { p: { name: string } }) => <h1>{p.name}</h1>,
  useQuickView: () => vi.fn(),
}));
vi.mock('../components/ProductReviews', () => ({ ProductReviews: () => null }));
vi.mock('embla-carousel-react', () => ({ default: () => [vi.fn(), undefined] }));

const product = { id: 1, name: 'Áo thử nghiệm', thumbnail: '/static/images/demo.jpg', style: 'Tối giản',
  category: 'Áo', brand: 'HỲ.MA', price: 100000, stock: 5, variants: [], images: [] };

beforeEach(() => {
  track.mockClear();
  vi.mocked(api).mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

it('keeps the product page open and retries only similar products', async () => {
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/products/1') return product;
    if (path.startsWith('/recommendations/outfit/')) return { slots: [] };
    if (path.startsWith('/recommendations/similar/')) throw new Error('Tạm gián đoạn');
    return { items: [] };
  });
  render(<MemoryRouter initialEntries={['/san-pham/1']}><Routes><Route path="/san-pham/:id" element={<Detail />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: product.name })).toBeInTheDocument();
  const retry = await screen.findByRole('button', { name: 'Thử lại' });
  vi.mocked(api).mockResolvedValue({ items: [{ ...product, id: 2, name: 'Áo tương tự' }], status: 'clip' });
  fireEvent.click(retry);
  expect(await screen.findByText('Áo tương tự')).toBeInTheDocument();
  expect(vi.mocked(api).mock.calls.filter(([path]) => path === '/products/1')).toHaveLength(1);
});

it.each([
  ['trang chủ', <HomeForYou key="home" onQuick={vi.fn()} />],
  ['Dành riêng cho bạn', <ForYou key="for-you" />],
])('shows a catalog fallback without sending recommendation clicks on %s', async (_name, page) => {
  vi.mocked(api).mockImplementation(async path => {
    if (path.startsWith('/products?sort=popular&')) return { items: [product] };
    throw new Error('Tạm gián đoạn');
  });
  render(<MemoryRouter>{page}</MemoryRouter>);
  expect(await screen.findByText(catalogFallbackMessage)).toBeInTheDocument();
  const title = screen.getByText(product.name);
  fireEvent.click(title);
  expect(track).not.toHaveBeenCalled();
});
