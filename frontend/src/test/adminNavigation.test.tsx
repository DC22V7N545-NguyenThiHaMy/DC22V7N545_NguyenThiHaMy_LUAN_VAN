import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { usePhone } from '../hooks/usePhone';
import { AdminShell } from '../pages/admin/adminUi';

vi.mock('../api', () => ({ api: vi.fn(async () => ({ count: 3 })) }));
vi.mock('../hooks/usePhone', () => ({ usePhone: vi.fn() }));
vi.mock('../context', async () => {
  const { useNavigate } = await import('react-router');
  return { useApp: () => ({ user: { id: 1, role: 'admin' }, go: useNavigate() }) };
});

beforeEach(() => {
  localStorage.clear();
  vi.mocked(usePhone).mockReturnValue(false);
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

it('remembers the icon-only sidebar on desktop and opens the selected group from its icon', async () => {
  const shell = <MemoryRouter initialEntries={['/quan-tri']}><AdminShell section=""><div /></AdminShell></MemoryRouter>;
  const { unmount } = render(shell);
  const nav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  await nav.findByTitle('3 đơn hàng đang xử lý');
  const toggle = screen.getByRole('button', { name: 'Thu gọn thanh bên' });
  fireEvent.change(nav.getByRole('searchbox'), { target: { value: 'bao hanh' } });
  fireEvent.click(toggle);
  expect(toggle).toHaveAccessibleName('Mở rộng thanh bên');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(nav.queryByRole('searchbox')).not.toBeInTheDocument();
  expect(nav.queryAllByRole('link')).toHaveLength(0);
  expect(nav.getByRole('button', { name: 'Bán hàng' })).toHaveTextContent(/^$/);

  unmount();
  const desktop = render(shell);
  expect(screen.getByRole('button', { name: 'Mở rộng thanh bên' })).toBeInTheDocument();
  const restoredNav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  const salesGroup = restoredNav.getByRole('button', { name: 'Bán hàng' });
  fireEvent.click(salesGroup);
  expect(salesGroup).toHaveAttribute('aria-expanded', 'true');
  expect(restoredNav.getByRole('link', { name: 'Quản lý bảo hành' })).toBeInTheDocument();
  expect(restoredNav.getByRole('searchbox')).toHaveValue('');
  await restoredNav.findByTitle('3 đơn hàng đang xử lý');
  fireEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh bên' }));
  desktop.unmount();

  vi.mocked(usePhone).mockReturnValue(true);
  render(shell);
  expect(screen.queryByRole('button', { name: 'Mở rộng thanh bên' })).not.toBeInTheDocument();
  const mobileToggle = screen.getByRole('button', { name: /Menu quản trị/ });
  fireEvent.click(mobileToggle);
  expect(mobileToggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('searchbox')).toBeInTheDocument();
  await screen.findByTitle('3 đơn hàng đang xử lý');
});
