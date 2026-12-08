import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { AdminShell } from '../pages/admin/adminUi';

vi.mock('../api', () => ({ api: vi.fn(async () => ({ count: 3 })) }));
vi.mock('../context', async () => {
  const { useNavigate } = await import('react-router');
  return { useApp: () => ({ user: { id: 1, role: 'admin' }, go: useNavigate() }) };
});

it('finds pages in closed groups by unaccented words and restores the selected group on navigation', async () => {
  render(<MemoryRouter initialEntries={['/quan-tri']}><AdminShell section=""><div /></AdminShell></MemoryRouter>);
  const nav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  const search = nav.getByRole('searchbox', { name: 'Tìm mục quản trị' });
  expect(await nav.findByTitle('3 đơn hàng đang xử lý')).toBeInTheDocument();

  fireEvent.change(search, { target: { value: 'bao hanh' } });
  const warranty = nav.getByRole('link', { name: /Quản lý bảo hành.*Bán hàng/ });
  expect(warranty).toHaveAttribute('href', '/quan-tri/bao-hanh');
  fireEvent.click(warranty);
  expect(search).toHaveValue('');
  expect(nav.getByRole('button', { name: 'Bán hàng' })).toHaveAttribute('aria-expanded', 'true');
  expect(nav.getByRole('link', { name: 'Quản lý bảo hành' })).toHaveAttribute('aria-current', 'page');

  fireEvent.change(search, { target: { value: 'thong bao' } });
  expect(nav.getAllByRole('link')).toHaveLength(2);
  expect(nav.getByRole('link', { name: 'Thông báo Marketing › Chiến dịch' })).toHaveAttribute('href', '/quan-tri/thong-bao');
  expect(nav.getByRole('link', { name: 'Thông báo Hệ thống › Cài đặt' })).toHaveAttribute('href', '/quan-tri/cai-dat#thong-bao');
  fireEvent.change(search, { target: { value: 'xyzzy' } });
  expect(nav.getByRole('status')).toHaveTextContent('Không tìm thấy mục phù hợp');
  fireEvent.keyDown(search, { key: 'Escape' });
  expect(search).toHaveValue('');
});
