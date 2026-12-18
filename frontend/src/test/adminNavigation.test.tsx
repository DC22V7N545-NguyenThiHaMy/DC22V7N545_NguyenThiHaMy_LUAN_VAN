import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { usePhone } from '../hooks/usePhone';
import { AdminShell } from '../components/admin/adminUi';

vi.mock('../api/api', () => ({ api: vi.fn(async () => ({ count: 3 })) }));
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
  const warranty = nav.getByRole('link', { name: /Bảo hành.*Bán hàng/ });
  expect(warranty).toHaveAttribute('href', '/quan-tri/bao-hanh');
  fireEvent.click(warranty);
  expect(search).toHaveValue('');
  expect(nav.getByRole('button', { name: 'Bán hàng' })).toHaveAttribute('aria-expanded', 'true');
  expect(nav.getByRole('link', { name: 'Bảo hành' })).toHaveAttribute('aria-current', 'page');

  fireEvent.change(search, { target: { value: 'thong bao' } });
  expect(nav.getAllByRole('link')).toHaveLength(3);
  expect(nav.getByRole('link', { name: 'Dải thông báo trang chủ Nội dung website › Giao diện website' })).toHaveAttribute('href', '/quan-tri/noi-dung#dai-thong-bao');
  expect(nav.getByRole('link', { name: 'Thông báo cho khách Marketing' })).toHaveAttribute('href', '/quan-tri/thong-bao');
  // A settings tab that is no longer in the sidebar is still found, under the page it opens on.
  expect(nav.getByRole('link', { name: 'Thông báo hệ thống Hệ thống › Cài đặt' })).toHaveAttribute('href', '/quan-tri/cai-dat#thong-bao');
  fireEvent.change(search, { target: { value: 'van chuyen' } });
  expect(nav.getByRole('link', { name: 'Vận chuyển Hệ thống › Cài đặt' })).toHaveAttribute('href', '/quan-tri/cai-dat#giao-hang');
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
  // "Tổng quan" is one page, so its icon is a link (owner, 18/12/2026); the other groups are buttons.
  expect(nav.getAllByRole('link').map(l => l.getAttribute('aria-label'))).toEqual(['Tổng quan']);
  expect(nav.getByRole('button', { name: 'Bán hàng' })).toHaveTextContent(/^$/);

  unmount();
  const desktop = render(shell);
  expect(screen.getByRole('button', { name: 'Mở rộng thanh bên' })).toBeInTheDocument();
  const restoredNav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  const salesGroup = restoredNav.getByRole('button', { name: 'Bán hàng' });
  fireEvent.click(salesGroup);
  expect(salesGroup).toHaveAttribute('aria-expanded', 'true');
  expect(restoredNav.getByRole('link', { name: 'Bảo hành' })).toBeInTheDocument();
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

it('opens the phone menu as a drawer from its button, and closes it from inside', async () => {
  vi.mocked(usePhone).mockReturnValue(true);
  render(<MemoryRouter initialEntries={['/quan-tri']}><AdminShell section=""><div /></AdminShell></MemoryRouter>);
  const toggle = screen.getByRole('button', { name: /Menu quản trị/ });
  const nav = screen.getByRole('navigation', { name: 'Quản trị', hidden: true });
  expect(nav).toHaveAttribute('inert');

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(nav).not.toHaveAttribute('inert');
  const close = within(nav).getByRole('button', { name: 'Đóng menu quản trị' });
  expect(close).toHaveFocus();
  expect(document.documentElement.style.overflow).toBe('hidden');

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(nav).toHaveAttribute('inert');
  expect(document.documentElement.style.overflow).toBe('');

  fireEvent.click(toggle);
  fireEvent.click(within(nav).getByRole('button', { name: 'Đóng menu quản trị' }));
  expect(toggle).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(toggle);
  fireEvent.click(within(nav).getByRole('button', { name: 'Bán hàng' }));
  fireEvent.click(within(nav).getByRole('link', { name: /^Đơn hàng/ }));
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect((await screen.findAllByTitle('3 đơn hàng đang xử lý')).length).toBeGreaterThan(0);
});

it('lists one link per page in ten groups and lights up a page link from its hidden filter', async () => {
  render(<MemoryRouter initialEntries={['/quan-tri/don-hang?loc=da-giao']}><AdminShell section="don-hang"><div /></AdminShell></MemoryRouter>);
  const nav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  expect(nav.getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('href', '/quan-tri');
  expect(nav.getAllByRole('button', { name: /./ }).map(b => b.textContent)).toEqual(['Bán hàng', 'Sản phẩm', 'Kho hàng', 'Khách hàng', 'Marketing', 'Thống kê', 'Trí tuệ nhân tạo', 'Nội dung website', 'Hệ thống']);
  expect(nav.getByRole('link', { name: /^Đơn hàng/ })).toHaveAttribute('aria-current', 'page');
  expect(nav.queryByRole('link', { name: 'Đã giao' })).not.toBeInTheDocument();
  fireEvent.click(nav.getByRole('button', { name: 'Kho hàng' }));
  expect(nav.getAllByRole('link').map(l => l.textContent)).toEqual(['Tổng quan', 'Tổng quan kho', 'Nhập kho', 'Xuất kho', 'Kiểm kê', 'Lịch sử biến động', 'Nhà cung cấp']);
  await nav.findByRole('button', { name: 'Kho hàng' });
});

it('opens the overview straight from "Tổng quan", with no sub-menu under it', async () => {
  render(<MemoryRouter initialEntries={['/quan-tri']}><AdminShell section=""><div /></AdminShell></MemoryRouter>);
  const nav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
  const overview = nav.getByRole('link', { name: 'Tổng quan' });
  expect(overview).toHaveAttribute('href', '/quan-tri');
  expect(overview).toHaveAttribute('aria-current', 'page');
  expect(overview).toHaveClass('admin-nav-head', 'is-current');
  expect(nav.queryByRole('button', { name: 'Tổng quan' })).toBeNull();
  expect(nav.queryByText('Tổng quan cửa hàng')).toBeNull();
  await nav.findByTitle('3 đơn hàng đang xử lý');
  // The menu search still finds it, with no group name repeated after it.
  fireEvent.change(nav.getByRole('searchbox', { name: 'Tìm mục quản trị' }), { target: { value: 'tong quan' } });
  expect(nav.getAllByRole('link')[0]).toHaveTextContent(/^Tổng quan\s*$/);
});
