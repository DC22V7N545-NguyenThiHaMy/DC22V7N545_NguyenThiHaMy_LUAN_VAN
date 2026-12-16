import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Assistant } from '../components/Assistant';

const toast = vi.fn();
vi.mock('../api/api', async importOriginal => ({ ...await importOriginal<typeof import('../api/api')>(), api: vi.fn(async () => ({ items: [] })) }));
vi.mock('../components/ProductDetail', () => ({ useQuickView: () => vi.fn() }));
vi.mock('../context', () => ({
  useApp: () => ({ user: null, ready: true, favorites: new Set<number>(), toggleFavorite: vi.fn(), providers: {}, categories: [], toast }),
}));

const show = () => render(<MemoryRouter><Assistant /></MemoryRouter>);

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); toast.mockReset();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;   // jsdom has no scrolling
});
afterEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('hides the launcher behind a tab on the edge and brings it back (owner, 10/12/2026)', () => {
  const { unmount } = show();
  expect(screen.getByTitle('Hỏi trợ lý')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Ẩn trợ lý HỲ.MA' }));
  expect(screen.queryByTitle('Hỏi trợ lý')).toBeNull();
  const tab = screen.getByRole('button', { name: 'Hiện trợ lý HỲ.MA' });
  expect(document.activeElement).toBe(tab);
  expect(localStorage.getItem('hyma_assistant_hidden')).toBe('1');
  expect(toast).toHaveBeenCalledOnce();
  unmount();

  // The choice holds on the next page or visit.
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Hiện trợ lý HỲ.MA' }));
  expect(document.activeElement).toBe(screen.getByTitle('Hỏi trợ lý'));
  expect(screen.queryByRole('button', { name: 'Hiện trợ lý HỲ.MA' })).toBeNull();
  expect(localStorage.getItem('hyma_assistant_hidden')).toBeNull();
});
