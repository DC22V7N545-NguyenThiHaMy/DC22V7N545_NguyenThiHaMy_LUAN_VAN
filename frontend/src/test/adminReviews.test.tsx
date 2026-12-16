import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/api';
import { AdminShell } from '../components/admin/adminUi';
import { ReviewsSection } from '../pages/admin/Operations';

vi.mock('../api/api', async original => ({ ...await original<typeof import('../api/api')>(), api: vi.fn() }));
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

it('opens the review overview and the full list from the menu search, keeping the page link selected', async () => {
  const sidebar = renderReviews('?loc=tat-ca');
  const page = sidebar.getByRole('link', { name: 'Đánh giá sản phẩm' });
  expect(await screen.findByText('Chưa có đánh giá nào.')).toBeInTheDocument();
  expect(page).toHaveAttribute('aria-current', 'page');
  // The review filters are not sidebar links any more (plan 2026-12-09-admin-sidebar-trim); the menu search still opens them.
  expect(sidebar.queryByRole('link', { name: 'Tổng quan đánh giá' })).not.toBeInTheDocument();
  const search = sidebar.getByRole('searchbox', { name: 'Tìm mục quản trị' });

  fireEvent.change(search, { target: { value: 'tong quan danh gia' } });
  fireEvent.click(sidebar.getByRole('link', { name: /^Tổng quan đánh giá/ }));
  expect(await screen.findByText('Tổng lượt đánh giá')).toBeInTheDocument();
  expect(sidebar.getByRole('link', { name: 'Đánh giá sản phẩm' })).toHaveAttribute('aria-current', 'page');

  fireEvent.change(search, { target: { value: 'tat ca danh gia' } });
  fireEvent.click(sidebar.getByRole('link', { name: /^Tất cả đánh giá/ }));
  expect(await screen.findByText('Chưa có đánh giá nào.')).toBeInTheDocument();
  expect(sidebar.getByRole('link', { name: 'Đánh giá sản phẩm' })).toHaveAttribute('aria-current', 'page');
});

it.each(['', '?loc=tong-quan'])('selects the review overview on direct entry (%j)', async search => {
  const sidebar = renderReviews(search);
  expect(await screen.findByText('Tổng lượt đánh giá')).toBeInTheDocument();
  expect(sidebar.getByRole('link', { name: 'Đánh giá sản phẩm' })).toHaveAttribute('aria-current', 'page');
});
