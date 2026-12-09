import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api';
import { AdminShell } from '../pages/admin/adminUi';
import { ReviewsSection } from '../pages/admin/Operations';

vi.mock('../api', async original => ({ ...await original<typeof import('../api')>(), api: vi.fn() }));
vi.mock('../context', async () => {
  const { useNavigate } = await import('react-router');
  return { useApp: () => ({ user: { id: 1, role: 'admin' }, go: useNavigate() }) };
});

const reviewPath = '/quan-tri/danh-gia-khach';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/admin/review-moderation') return { on: false };
    if (path === '/admin/orders/pending-count') return { count: 0 };
    return [];
  });
});

const renderReviews = (search = '') => {
  render(<MemoryRouter initialEntries={[reviewPath + search]}>
    <AdminShell section="danh-gia-khach"><ReviewsSection /></AdminShell>
  </MemoryRouter>);
  return within(screen.getByRole('navigation', { name: 'Quản trị' }));
};

it('opens the review overview from the sidebar and keeps the selected menu item in sync', async () => {
  const sidebar = renderReviews('?loc=tat-ca');
  const overview = sidebar.getByRole('link', { name: 'Tổng quan đánh giá' });
  const all = sidebar.getByRole('link', { name: 'Tất cả đánh giá' });
  expect(await screen.findByText('Chưa có đánh giá nào.')).toBeInTheDocument();
  expect(all).toHaveAttribute('aria-current', 'page');

  fireEvent.click(overview);
  expect(await screen.findByText('Tổng lượt đánh giá')).toBeInTheDocument();
  expect(overview).toHaveAttribute('aria-current', 'page');
  expect(all).not.toHaveAttribute('aria-current');

  fireEvent.click(all);
  expect(await screen.findByText('Chưa có đánh giá nào.')).toBeInTheDocument();
  expect(all).toHaveAttribute('aria-current', 'page');
});

it.each(['', '?loc=tong-quan'])('selects the review overview on direct entry (%j)', async search => {
  const sidebar = renderReviews(search);
  expect(await screen.findByText('Tổng lượt đánh giá')).toBeInTheDocument();
  expect(sidebar.getByRole('link', { name: 'Tổng quan đánh giá' })).toHaveAttribute('aria-current', 'page');
});
