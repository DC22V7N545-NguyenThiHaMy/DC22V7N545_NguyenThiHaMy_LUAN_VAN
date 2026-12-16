import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { HomeLooks } from '../components/Looks';

vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn() }));
vi.mock('../context', () => ({ useApp: () => ({ requireLogin: vi.fn(), setCart: vi.fn(), openCart: vi.fn(), closeModal: vi.fn(), toast: vi.fn() }) }));

const item = (id: number, thumbnail: string) => ({ id, name: `Món ${id}`, thumbnail, style: 'Tối giản', category: 'Áo', brand: 'HỲ.MA',
  price: 100000, stock: 5, variants: [{ id: id * 10, size: 'M', stock: 5 }], images: [], slot: 'Món chính' });
const look = (id: number, thumbnail: string) => ({ id, number: id, title: `Bộ phối ${id}`, audience: null, style: 'Tối giản', season: 'Quanh năm',
  items: [item(id, thumbnail)], total: 100000, status: 'clip' as const });

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

it('falls back to the AI-paired looks when a fresh catalog has no cut-out models', async () => {
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/looks?limit=8&stage=true') return { looks: [], message: 'Sân khấu' };
    if (path === '/looks?limit=12') return {
      looks: [look(1, '/static/images/catalog-1.jpg'), look(2, '/static/images/catalog-2.jpg'), look(3, '/static/images/catalog-3.jpg'), look(4, '/static/uploads/x.jpg')],
      message: 'Bộ phối do AI ghép',
    };
    throw new Error(`unexpected ${path}`);
  });
  const { container } = render(<MemoryRouter><HomeLooks /></MemoryRouter>);
  expect(await screen.findByText('Bộ phối do AI ghép')).toBeInTheDocument();
  expect(container.querySelector('.look-section')).not.toBeNull();
  expect(vi.mocked(api).mock.calls.map(([path]) => path)).toEqual(['/looks?limit=8&stage=true', '/looks?limit=12']);
});

it('keeps the stage line-up and does not ask for more when it has enough looks', async () => {
  vi.mocked(api).mockResolvedValue({ looks: [look(1, '/a.jpg'), look(2, '/b.jpg'), look(3, '/c.jpg')], message: 'Món người mẫu đang mặc' });
  render(<MemoryRouter><HomeLooks /></MemoryRouter>);
  expect(await screen.findByText('Món người mẫu đang mặc')).toBeInTheDocument();
  expect(vi.mocked(api)).toHaveBeenCalledTimes(1);
});
