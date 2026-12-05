import { useEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Bar, BarChart as RBarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { A } from '../../components/common';
import { Img } from '../../components/Img';
import permissionList from '../../../../app/services/admin_permissions.json';
import { useApp } from '../../context';
import { formatDate } from '../../format';
import { Icon } from '../../icons';
import type { ModelRun, User } from '../../types';

/** An icon-only admin action (owner, 01/12/2026: every action button shows only its icon): outlined for edit (pencil),
 *  view (eye), put back on sale / undo (arrow back), confirm (check) and clear filters (funnel crossed out); a red trash can
 *  for delete (owner, 02/12/2026, in place of the filled red ×). The label is the button's accessible name and its tooltip; a disabled button's tooltip
 *  says why (`reason`). */
// receive (tray with an arrow): write a goods-in slip (plan 2026-12-01-stock-receipts-and-sales-stats).
// up, down, remove: order the designs of a collection (plan 2026-12-05-admin-l2-categories-collections).
const ACTION_ICONS = { edit: 'edit', view: 'eye', restore: 'restore', undo: 'restore', confirm: 'check', clear: 'filter-off', archive: 'archive', receive: 'receive', up: 'arrow-up', down: 'arrow-down', remove: 'close', delete: 'trash' } as const;
export function IconAction({ kind, label, reason, ...props }: { kind: keyof typeof ACTION_ICONS; label: string; reason?: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title'>) {
  // edit, view and restore share the outlined look (is-edit); only delete is filled.
  return (
    <button type="button" {...props} className={`icon-action ${kind === 'delete' ? 'is-delete' : 'is-edit'}`} aria-label={label} title={reason ? `${label}: ${reason}` : label}>
      <Icon name={ACTION_ICONS[kind]} />
    </button>
  );
}

/* The admin sidebar in the owner's nine groups ("Cấu trúc Sidebar quản trị đầy đủ", 05/12/2026). A group opens and
   closes; the group holding the page on screen opens by itself. Each link goes to a page or a tab that exists (a filter
   tab `?loc=`, a page tab `#id`, or a block `#id` on the page). An entry with no href is a feature HỲ.MA does not have
   yet: it is shown greyed with "Sắp có" and cannot be clicked (owner's choice; the list is in
   .claude/plans/2026-12-05-admin-backlog.md). Pages that exist but are not in the owner's table (brands, method &
   evidence, A/B test, data, behaviour) sit in the group they belong to, so none of them is lost.
   Since 05/12/2026 every entry has a page; "Thuộc tính" (#16) was taken out at the owner's request ("ẩn mục #16"): colour,
   material and style stay columns of the product, edited in its form. */
interface NavLeaf { label: string; href?: string }
interface NavSub { label: string; href?: string; items?: NavLeaf[] }
interface NavGroup { key: string; label: string; icon: string; subs: NavSub[] }
const Q = '/quan-tri';
const ADMIN_NAV: NavGroup[] = [
  { key: 'tong-quan', label: 'Tổng quan', icon: 'grid', subs: [{ label: 'Dashboard', href: Q }] },
  { key: 'ban-hang', label: 'Bán hàng', icon: 'cart', subs: [
    { label: 'Đơn hàng', items: [
      { label: 'Tất cả đơn hàng', href: `${Q}/don-hang?loc=tat-ca` }, { label: 'Chờ xác nhận tiền', href: `${Q}/don-hang?loc=chuyen-khoan` },
      { label: 'Đang xử lý', href: `${Q}/don-hang?loc=cho-giao` }, { label: 'Đang giao', href: `${Q}/don-hang?loc=dang-giao` },
      { label: 'Đã giao', href: `${Q}/don-hang?loc=da-giao` }, { label: 'Đã hủy', href: `${Q}/don-hang?loc=da-huy` }] },
    { label: 'Đổi trả & hoàn tiền', items: [{ label: 'Yêu cầu đổi trả', href: `${Q}/doi-tra?loc=dang-xu-ly` }, { label: 'Yêu cầu hoàn tiền', href: `${Q}/doi-tra?loc=hoan-tien` }, { label: 'Lịch sử xử lý', href: `${Q}/doi-tra?loc=lich-su` }] },
    { label: 'Thanh toán', items: [{ label: 'Giao dịch', href: `${Q}/giao-dich` }, { label: 'Đối soát', href: `${Q}/doi-soat` }] },
  ] },
  { key: 'san-pham', label: 'Sản phẩm', icon: 'shirt', subs: [
    { label: 'Sản phẩm', items: [
      { label: 'Tất cả sản phẩm', href: `${Q}/san-pham?loc=tat-ca` }, { label: 'Thêm sản phẩm', href: `${Q}/san-pham/moi` },
      { label: 'Biến thể sản phẩm', href: `${Q}/bien-the` }] },
    { label: 'Danh mục', items: [{ label: 'Tất cả danh mục', href: `${Q}/danh-muc` }, { label: 'Thương hiệu', href: `${Q}/thuong-hieu` }, { label: 'Danh mục cha', href: `${Q}/danh-muc?loc=cha` }, { label: 'Danh mục con', href: `${Q}/danh-muc?loc=con` }] },
    { label: 'Bộ sưu tập', items: [{ label: 'Tất cả bộ sưu tập', href: `${Q}/bo-suu-tap` }, { label: 'Đang hiển thị', href: `${Q}/bo-suu-tap?loc=dang-hien` }] },
    { label: 'Kho hàng', items: [
      { label: 'Tồn kho', href: `${Q}#ton-kho` }, { label: 'Nhập kho', href: `${Q}/san-pham?loc=phieu-nhap` },
      { label: 'Xuất kho', href: `${Q}/xuat-kho` }, { label: 'Kiểm kê', href: `${Q}/kiem-ke` }, { label: 'Lịch sử biến động', href: `${Q}/bien-dong-kho` }] },
    { label: 'Nhà cung cấp', href: `${Q}/nha-cung-cap` },
  ] },
  { key: 'khach-hang', label: 'Khách hàng', icon: 'users', subs: [
    { label: 'Khách hàng', items: [
      { label: 'Danh sách khách hàng', href: `${Q}/nguoi-dung` }, { label: 'Hành vi & tương tác', href: `${Q}/tuong-tac` },
      { label: 'Phân nhóm khách hàng', href: `${Q}/nhom-khach` }, { label: 'Thành viên', href: `${Q}/thanh-vien` }] },
    { label: 'Đánh giá', items: [{ label: 'Tất cả đánh giá', href: `${Q}/danh-gia-khach` }, { label: 'Chờ duyệt', href: `${Q}/danh-gia-khach?loc=cho-duyet` }, { label: 'Báo cáo vi phạm', href: `${Q}/danh-gia-khach?loc=bi-bao-cao` }] },
  ] },
  { key: 'marketing', label: 'Marketing', icon: 'megaphone', subs: [
    { label: 'Khuyến mãi', items: [{ label: 'Voucher', href: `${Q}/ma-giam-gia` }, { label: 'Flash Sale', href: `${Q}/flash-sale` }, { label: 'Chương trình giảm giá', href: `${Q}/chuong-trinh-giam-gia` }] },
    { label: 'Chiến dịch', items: [{ label: 'Email marketing', href: `${Q}/email-marketing` }, { label: 'Thông báo', href: `${Q}/thong-bao` }, { label: 'Chiến dịch quảng bá', href: `${Q}/chien-dich#hieu-qua` }] },
  ] },
  { key: 'ai', label: 'Trí tuệ nhân tạo', icon: 'brain', subs: [
    { label: 'Hệ thống gợi ý', items: [
      { label: 'Tổng quan AI', href: `${Q}/ai#trang-thai` }, { label: 'Lọc cộng tác', href: `${Q}/ai#ai-cf` }, { label: 'CLIP đa phương thức', href: `${Q}/ai#ai-clip` },
      { label: 'Cấu hình đề xuất', href: `${Q}/ai#cau-hinh` }, { label: 'Đánh giá mô hình', href: `${Q}/danh-gia` }, { label: 'Nhật ký xử lý', href: `${Q}/ai#lich-su` },
      { label: 'Phương pháp & bằng chứng', href: `${Q}/phuong-phap` }, { label: 'Thử nghiệm A/B', href: `${Q}/online` }, { label: 'Dữ liệu', href: `${Q}/dataset` }] },
  ] },
  { key: 'noi-dung', label: 'Nội dung website', icon: 'layout', subs: [
    // Trang chủ: its running strip (plan 2026-12-05-admin-l4-site-content); Menu: its own links and the "Sản phẩm" cards (plan 2026-12-05-admin-l6-suppliers-menu-pages).
    { label: 'Giao diện website', items: [{ label: 'Trang chủ', href: `${Q}/noi-dung#dai-thong-bao` }, { label: 'Banner', href: `${Q}/noi-dung#banner` }, { label: 'Menu', href: `${Q}/noi-dung#menu` }, { label: 'Footer', href: `${Q}/noi-dung#footer` }, { label: 'Theme', href: `${Q}/cai-dat#giao-dien` }] },
    { label: 'Bài viết', items: [{ label: 'Danh sách bài viết', href: `${Q}/bai-viet` }, { label: 'Danh mục bài viết', href: `${Q}/bai-viet#chuyen-muc` }] },
    { label: 'Trang tĩnh', href: `${Q}/trang-tinh` },
    { label: 'Thư viện media', href: `${Q}/media` },
  ] },
  { key: 'phan-tich', label: 'Phân tích', icon: 'chart', subs: [
    { label: 'Báo cáo', items: [
      { label: 'Doanh thu', href: `${Q}/thong-ke` }, { label: 'Đơn hàng', href: `${Q}/thong-ke#don-hang` }, { label: 'Sản phẩm', href: `${Q}/thong-ke#ban-chay` },
      { label: 'Khách hàng', href: `${Q}/thong-ke#khach-hang` }, { label: 'Tồn kho', href: `${Q}/thong-ke#sap-het` }, { label: 'Hiệu quả marketing', href: `${Q}/chien-dich#hieu-qua` }] },
  ] },
  { key: 'he-thong', label: 'Hệ thống', icon: 'settings', subs: [
    { label: 'Nhân viên', items: [{ label: 'Danh sách nhân viên', href: `${Q}/nguoi-dung?loc=quan-tri` }, { label: 'Vai trò & phân quyền', href: `${Q}/vai-tro` }, { label: 'Nhật ký hoạt động', href: `${Q}/nhat-ky` }] },
    { label: 'Cài đặt', items: [
      { label: 'Cửa hàng', href: `${Q}/cai-dat#cua-hang` }, { label: 'Vận chuyển', href: `${Q}/cai-dat#giao-hang` }, { label: 'Thanh toán', href: `${Q}/cai-dat#thanh-toan` },
      { label: 'Thông báo', href: `${Q}/cai-dat#thong-bao` }, { label: 'SEO', href: `${Q}/cai-dat#seo` }, { label: 'Bảo mật', href: `${Q}/cai-dat#bao-mat` },
      { label: 'Tích hợp', href: `${Q}/cai-dat#tich-hop` }] },
  ] },
];
/** The page title of each admin section, used as the browser tab title. */
const SECTION_TITLES: Record<string, string> = {
  '': 'Tổng quan', 'don-hang': 'Đơn hàng', 'san-pham': 'Sản phẩm', 'thong-ke': 'Thống kê', 'danh-muc': 'Danh mục', 'thuong-hieu': 'Thương hiệu',
  'ma-giam-gia': 'Mã giảm giá', 'nguoi-dung': 'Người dùng', 'tuong-tac': 'Tương tác', ai: 'Mô hình gợi ý', 'danh-gia': 'Đánh giá mô hình',
  'phuong-phap': 'Phương pháp & bằng chứng', online: 'Thử nghiệm A/B', dataset: 'Dữ liệu', 'cai-dat': 'Cài đặt',
  'giao-dich': 'Giao dịch', 'doi-soat': 'Đối soát', 'bien-the': 'Biến thể sản phẩm', 'nhat-ky': 'Nhật ký hoạt động',
  'bien-dong-kho': 'Lịch sử biến động kho', 'danh-gia-khach': 'Tất cả đánh giá', 'nhom-khach': 'Phân nhóm khách hàng', 'thong-bao': 'Thông báo', media: 'Thư viện media', 'xuat-kho': 'Xuất kho', 'kiem-ke': 'Kiểm kê', 'bo-suu-tap': 'Bộ sưu tập', 'noi-dung': 'Nội dung website', 'bai-viet': 'Bài viết',
  'nha-cung-cap': 'Nhà cung cấp', 'trang-tinh': 'Trang tĩnh',
  'vai-tro': 'Vai trò & phân quyền', 'doi-tra': 'Đổi trả & hoàn tiền', 'thanh-vien': 'Thành viên', 'flash-sale': 'Flash Sale', 'chuong-trinh-giam-gia': 'Chương trình giảm giá', 'email-marketing': 'Email marketing', 'chien-dich': 'Chiến dịch quảng bá',
};
export const sectionTitle = (section: string) => SECTION_TITLES[section];

const sectionOf = (href: string) => href.split(/[?#]/)[0].replace(/^\/quan-tri\/?/, '').split('/')[0];

/* Permissions (plan 2026-12-05-admin-l5-roles): one per sidebar group, listed once in app/services/admin_permissions.json
   for the server and this page. Each page needs one of its keys; an admin holds all of them. This only hides what the
   server would refuse anyway (403): the server checks every request. A page missing here is an admin's only. */
export const PERMISSIONS = permissionList as { key: string; label: string }[];
export const NAV_GROUP_KEYS = ADMIN_NAV.map(g => g.key);
/** Every page the sidebar links, by group (for the test that each one names its permission). */
export const NAV_SECTIONS = ADMIN_NAV.map(g => ({ key: g.key, sections: [...new Set(g.subs.flatMap(s => [s.href, ...(s.items ?? []).map(l => l.href)]).filter((h): h is string => !!h).map(sectionOf))] }));
export const SECTION_PERMISSIONS: Record<string, string[]> = {
  '': ['tong-quan'],
  'don-hang': ['ban-hang'], 'giao-dich': ['ban-hang'], 'doi-soat': ['ban-hang', 'phan-tich'], 'doi-tra': ['ban-hang'],
  'san-pham': ['san-pham'], 'bien-the': ['san-pham'], 'danh-muc': ['san-pham'], 'thuong-hieu': ['san-pham'], 'bo-suu-tap': ['san-pham'],
  'xuat-kho': ['san-pham'], 'kiem-ke': ['san-pham'], 'bien-dong-kho': ['san-pham'], 'nha-cung-cap': ['san-pham'],
  'nguoi-dung': ['khach-hang', 'he-thong'], 'tuong-tac': ['khach-hang'], 'nhom-khach': ['khach-hang'], 'danh-gia-khach': ['khach-hang'], 'thanh-vien': ['khach-hang'],
  'ma-giam-gia': ['marketing'], 'flash-sale': ['marketing'], 'chuong-trinh-giam-gia': ['marketing'], 'email-marketing': ['marketing'],
  'thong-bao': ['marketing'], 'chien-dich': ['marketing', 'phan-tich'],
  ai: ['ai'], 'danh-gia': ['ai'], 'phuong-phap': ['ai'], online: ['ai'], dataset: ['ai'],
  'noi-dung': ['noi-dung'], 'bai-viet': ['noi-dung'], media: ['noi-dung'], 'trang-tinh': ['noi-dung'],
  'thong-ke': ['phan-tich'],
  'nhat-ky': ['he-thong'], 'cai-dat': ['he-thong'], 'vai-tro': ['he-thong'],
};
/** The user holds one of `keys` (an admin holds all). */
export const holds = (user: User | null | undefined, ...keys: string[]) => user?.role === 'admin' || keys.some(k => user?.permissions?.includes(k));
/** The user may open the admin page `section`. */
export const canOpen = (user: User | null | undefined, section: string) => user?.role === 'admin' || (section in SECTION_PERMISSIONS && holds(user, ...SECTION_PERMISSIONS[section]));
// Downloads: the report holds every table (Phân tích); each CSV follows its data (routes/admin.py EXPORT_PERMISSIONS).
const DOWNLOAD_PERMISSIONS: Record<string, string[]> = {
  'report.xlsx': ['phan-tich'], orders: ['ban-hang', 'phan-tich'], products: ['san-pham', 'phan-tich'], interactions: ['khach-hang', 'ai', 'phan-tich'],
  evaluations: ['ai', 'phan-tich'], rec_events: ['ai', 'phan-tich'],
};
export const canDownload = (user: User | null | undefined, href: string) => holds(user, ...(DOWNLOAD_PERMISSIONS[href.split('?')[0].split('/').pop() ?? ''] ?? []));
/** The sidebar for this user: the groups they hold. "Tồn kho" is a part of the dashboard; without Tổng quan it leads to
 *  the low-stock designs instead, so a stock clerk still has it. */
export const navFor = (user: User | null | undefined): NavGroup[] => {
  const swap = (href?: string) => (href === `${Q}#ton-kho` && !canOpen(user, '') ? `${Q}/san-pham?loc=sap-het` : href);
  return ADMIN_NAV.filter(g => holds(user, g.key)).map(g => ({ ...g, subs: g.subs.map(s => ({ ...s, href: swap(s.href), items: s.items?.map(l => ({ ...l, href: swap(l.href) })) })) }));
};
/** The first page of each sidebar group the user may open, for the "no access" page. */
export const openGroups = (user: User | null | undefined) => navFor(user).flatMap(g => {
  const href = g.subs.flatMap(s => [s.href, ...(s.items ?? []).map(l => l.href)]).find(h => h && canOpen(user, sectionOf(h)));
  return href ? [{ key: g.key, label: g.label, href }] : [];
});
/** The link the address points at: same page, then the same filter tab (none = "tat-ca") and the same #part. Several
 *  links can share a page; the best match wins, and a link to the bare page wins when the address has no extras. */
function activeHref(pathname: string, search: string, hash: string) {
  const loc = new URLSearchParams(search).get('loc') || '';
  let best: string | undefined; let bestScore = -1;
  for (const href of ADMIN_NAV.flatMap(g => g.subs.flatMap(s => [s.href, ...(s.items ?? []).map(l => l.href)]))) {
    if (!href) continue;
    const [path, rest = ''] = href.split('#');
    const [bare, query = ''] = path.split('?');
    if (bare !== pathname.replace(/\/$/, '') && !(bare === Q && pathname === `${Q}/`)) continue;
    const linkLoc = new URLSearchParams(query).get('loc') || '';
    if (linkLoc && linkLoc !== loc && !(linkLoc === 'tat-ca' && !loc)) continue;
    if (rest && '#' + rest !== hash) continue;
    const score = (linkLoc ? 2 : 0) + (rest ? 1 : 0) + (linkLoc === loc ? 1 : 0);
    if (score > bestScore) { best = href; bestScore = score; }
  }
  return best;
}
const PAGE_SIZE = 20;
const WRAP = new Set(['Mô tả', 'Điều kiện', 'Ghi chú']);
// 'Loại', 'Giá trị' (02/12/2026): the voucher table's type and value wrap in a narrow column, so "Thao tác" stays on a 1440px screen.
// 'Danh mục cha', 'Nhóm' (plan 2026-12-05-admin-l2-categories-collections): the category tree's six columns fit at 1440px.
const TIGHT = new Set(['Biến thể', 'Danh mục', 'Danh mục cha', 'Nhóm', 'Mùa', 'Nhập gần nhất', 'Size', 'Loại', 'Giá trị', 'Người nhập']);
// Columns holding numbers: right-aligned so digits line up.
const NUMERIC = new Set(['Số sản phẩm', 'Phiếu nhập', 'Giá bán', 'Giá', 'Tồn kho', 'Tổng tiền', 'Điểm tương tác', 'Đã bán', 'Doanh thu', 'Đơn tối thiểu', 'Đã dùng', 'Trọng số', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi', 'Số lượng', 'Giá nhập', 'Giá vốn', 'Lãi gộp', 'Tồn còn', 'Bán/ngày', 'Còn đủ bán', 'Đơn', 'Tiền hàng', 'Độ mới (bit)', 'Độ đa dạng', 'Độ phủ catalog', 'NDCG (validation)', 'Hit Rate (validation)', 'Số trình duyệt', 'Số tài khoản', 'Giỏ hoặc mua', 'Mua', 'Không quan tâm', 'Tổng tồn', 'Chênh lệch']);
/** Search ignores case and Vietnamese accents. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

export const methodLabels: Record<string, string> = {
  collaborative: 'Lọc cộng tác', als: 'ALS (phân rã ma trận)', ease: 'EASE (hồi quy item)', rp3beta: 'RP3β (bước đi ngẫu nhiên)', clip: 'CLIP', hybrid: 'Hybrid',
  popular: 'Phổ biến (baseline)', preferences: 'Theo sở thích (chưa có lịch sử)',
};
export const eventLabels: Record<string, string> = { view: 'Lượt xem', favorite: 'Yêu thích', cart: 'Thêm giỏ', purchase: 'Mua mô phỏng' };
export const runLabels: Record<string, string> = { 'generate-embeddings': 'Tạo đặc trưng CLIP', 'rebuild-cf': 'Xây dựng lọc cộng tác', evaluate: 'Đánh giá mô hình' };
export const statusLabels = { completed: 'Hoàn tất', running: 'Đang xử lý', failed: 'Có lỗi' };

// When each section's data last arrived from the server (document §14: numbers always carry their time).
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
export function markFetched(section: string) {
  fetchedAt.set(section, Date.now());
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function DataStamp({ section }: { section: string }) {
  const at = useSyncExternalStore(subscribe, () => fetchedAt.get(section) ?? 0);
  if (!at) return null;
  const when = new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  return <p className="admin-stamp"><Icon name="clock" /> Số liệu lấy từ máy chủ lúc {when} · tải lại trang để cập nhật</p>;
}

export function AdminShell({ section, children }: { section: string; children: ReactNode }) {
  const { user } = useApp();
  const { pathname, search, hash, key } = useLocation();
  // Staff see the groups their role holds, and in them the pages they may open (plan 2026-12-05-admin-l5-roles).
  const nav = navFor(user);
  const shown = (href?: string) => !href || canOpen(user, sectionOf(href));
  const active = activeHref(pathname, search, hash);
  // The group to open: the one holding the active link, or failing that a link to this section (the product editor).
  const home = nav.find(g => g.subs.some(s => [s.href, ...(s.items ?? []).map(l => l.href)].some(h => h && (h === active || (!active && sectionOf(h) === section)))))?.key;
  // One group open at a time (owner, 05/12/2026: "Không cần hiển thị mọi menu con trên sidebar cùng lúc").
  const [open, setOpen] = useState<string | undefined>(home);
  // Phones: the tree folds into one button above the page.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (home) setOpen(home);
    setMenuOpen(false);
  }, [key, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  // A link to a block of a page (#ai-cf, #giao-hang): bring it into view once the page has drawn it. Tab ids
  // (#cau-hinh) are not element ids, so nothing scrolls for those; the tab opens instead (Tabs).
  useEffect(() => {
    if (!hash) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target || ++tries > 40) {
        window.clearInterval(timer);
        target?.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [key, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (group: string) => setOpen(current => (current === group ? undefined : group));
  const link = (label: string, href: string, className: string) => (
    <A key={label} href={href} className={href === active ? `${className} active` : className} aria-current={href === active ? 'page' : undefined}>{label}</A>
  );
  const soon = (label: string, className: string) => (
    <span key={label} className={`${className} is-soon`} aria-disabled="true">{label}<small>Sắp có</small></span>
  );
  const currentLabel = ADMIN_NAV.flatMap(g => g.subs.flatMap(s => [s, ...(s.items ?? [])])).find(l => l.href && l.href === active)?.label ?? sectionTitle(section) ?? 'Quản trị';
  return (
    <div className="admin-wrapper">
      <aside className={menuOpen ? 'admin-sidebar is-menu-open' : 'admin-sidebar'}>
        <button type="button" className="admin-menu-toggle" aria-expanded={menuOpen} aria-controls="admin-nav" onClick={() => setMenuOpen(v => !v)}>
          <Icon name="menu" /><span><small>Menu quản trị</small>{currentLabel}</span><Icon name="chevron-down" className="admin-menu-chevron" />
        </button>
        <nav aria-label="Quản trị" id="admin-nav" className="admin-nav-tree">
          {nav.map(group => {
            const isOpen = open === group.key;
            return (
              <div className={isOpen ? 'admin-nav-group is-open' : 'admin-nav-group'} key={group.key}>
                <button type="button" className={group.key === home ? 'admin-nav-head is-current' : 'admin-nav-head'} aria-expanded={isOpen} aria-controls={`admin-nav-${group.key}`} onClick={() => toggle(group.key)}>
                  <Icon name={group.icon} /><span>{group.label}</span><Icon name="chevron-down" className="admin-nav-chevron" />
                </button>
                {isOpen && (
                  <div className="admin-nav-body" id={`admin-nav-${group.key}`}>
                    {group.subs.filter(sub => shown(sub.href) && (!sub.items || sub.items.some(leaf => shown(leaf.href)))).map(sub => (
                      <div className="admin-nav-sub" key={sub.label}>
                        {sub.href ? link(sub.label, sub.href, 'admin-nav-subhead') : sub.items ? <span className="admin-nav-subhead">{sub.label}</span> : soon(sub.label, 'admin-nav-subhead')}
                        {sub.items?.filter(leaf => shown(leaf.href)).map(leaf => (leaf.href ? link(leaf.label, leaf.href, 'admin-nav-leaf') : soon(leaf.label, 'admin-nav-leaf')))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {/* A real button, seen at a glance (owner, 26/11/2026); it was white on white in the light theme and hidden on phones. */}
        <A href="/" className="admin-back admin-switch"><Icon name="bag" /><span><small>Rời quản trị</small>Về cửa hàng</span><Icon name="arrow" /></A>
      </aside>
      <section className="admin-main"><DataStamp section={section} />{children}</section>
    </div>
  );
}

/**
 * Tabs that narrow a table to one group, each with its count; the chosen tab lives in the address (`?loc=`), so another
 * page can link straight to it.
 */
export function useFilterTab(defaultKey: string) {
  const { search } = useLocation();
  return new URLSearchParams(search).get('loc') || defaultKey;
}

export function FilterTabs({ tabs, current, label }: { tabs: { key: string; label: string; count?: number; urgent?: boolean }[]; current: string; label: string }) {
  const { pathname } = useLocation();
  return (
    <nav className="filter-tabs" aria-label={label}>
      {tabs.map(t => (
        <A key={t.key} href={`${pathname}?loc=${t.key}`} aria-current={t.key === current ? 'true' : undefined} className={t.urgent && t.count ? 'is-urgent' : undefined}>
          {t.label}{t.count !== undefined && <span>{t.count}</span>}
        </A>
      ))}
    </nav>
  );
}

/** Save text the page already holds (a run's results) as a file; nothing is fetched again. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminHead({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="admin-head"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

/** "Export" (owner, 03/12/2026): a button that opens a short list of files to download (the CSV of this table, the Excel
 *  report). It closes on a choice, on a click elsewhere and on Escape (focus back on the button). */
export function ExportMenu({ files: all }: { files: { href: string; label: string; hint: string }[] }) {
  const { user } = useApp();
  const files = all.filter(f => canDownload(user, f.href));
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onClick = (event: MouseEvent) => { if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false; };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);
  if (!files.length) return null;
  return (
    <details className="export-menu" ref={menu}>
      <summary className="button outline small"><Icon name="download" /> Export</summary>
      <div className="export-menu-list">
        {files.map(f => (
          <a key={f.href} href={f.href} download onClick={() => { if (menu.current) menu.current.open = false; }}>
            <span className="export-type" aria-hidden="true">{f.href.includes('.xlsx') ? 'XLSX' : 'CSV'}</span>
            <span><b>{f.label}</b><small>{f.hint}</small></span>
          </a>
        ))}
      </div>
    </details>
  );
}

/** `search` holds the searchable text of each row and turns the search box on; long tables are paged. `cards` (lists of
 * records whose first column names the row) turns each row into a card on phones, every other cell labelled with its
 * column, so nothing hides off to the side; tables of figures to compare across rows keep scrolling sideways instead.
 * `tools` (a date range, say) sits on the search row, so a list has one toolbar instead of several stacked panels. */
export function Table({ headers, rows, search, searchLabel = 'Tìm trong bảng', cards = false, empty = 'Chưa có dữ liệu', tools }: { headers: string[]; rows: ReactNode[][]; search?: string[]; searchLabel?: string; cards?: boolean; empty?: string; tools?: ReactNode }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const wanted = plain(query.trim());
  // Rows keep their original index as key, so a row's uncontrolled controls (order status) never show another row's value.
  const matches = rows.map((row, index) => ({ row, index })).filter(({ index }) => !wanted || plain(search?.[index] ?? '').includes(wanted));
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  // Sentences (a description, a voucher's condition) wrap; kept on one line they pushed the actions off a 1440px screen.
  // Short lists (sizes, a category, a season) may break onto a second line, so the product list fits a 1440px screen (01/12/2026).
  const numeric = (j: number) => (NUMERIC.has(headers[j]) ? 'num' : WRAP.has(headers[j]) ? 'wrap' : TIGHT.has(headers[j]) ? 'tight' : undefined);
  return (
    <>
      {(search || tools) && (
        <div className="admin-table-tools">
          {search && <input className="admin-table-search" type="search" value={query} placeholder={searchLabel} aria-label={searchLabel} onChange={event => { setQuery(event.target.value); setPage(0); }} />}
          {tools}
          {search && <span className="admin-table-count">{matches.length} / {rows.length} dòng</span>}
        </div>
      )}
      {/* A table wider than its box scrolls; keyboard users reach the scroll box with Tab (WCAG 2.1.1). */}
      <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={`Bảng ${headers.slice(0, 3).join(", ").toLowerCase()}`}>
        <table className={cards ? 'admin-table is-cards' : 'admin-table'}>
          <thead><tr>{headers.map((h, j) => <th key={h} className={numeric(j)}>{h}</th>)}</tr></thead>
          <tbody>
            {shown.length
              ? shown.map(({ row, index }) => <tr key={index}>{row.map((cell, j) => <td key={j} className={numeric(j)} data-label={cards ? headers[j] : undefined}>{cell}</td>)}</tr>)
              : <tr><td colSpan={headers.length} className="table-empty">{wanted ? 'Không có dòng nào khớp. Thử từ khóa khác.' : empty}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="admin-pager">
          <span>Trang {current + 1} / {pages}</span>
          <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>Trang trước</button>
          <button type="button" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Trang sau</button>
        </div>
      )}
    </>
  );
}

/**
 * Rows of label, bar and value; the best value carries the accent, the rest stay quiet. Best is the largest, or the
 * smallest for a measure where less is better (`lowerIsBetter`, e.g. response time).
 */
export function BarChart({ items, percent = false, precision = 1, format, lowerIsBetter = false }: { items: { label: string; value: number; note?: string; muted?: boolean }[]; percent?: boolean; precision?: number; format?: (value: number) => string; lowerIsBetter?: boolean }) {
  const max = Math.max(...items.map(i => i.value), 0.001);
  // A muted row (for instance a sample still too small to read) can never be the highlighted best.
  const counted = items.filter(i => !i.muted).map(i => i.value);
  const best = counted.length ? (lowerIsBetter ? Math.min(...counted) : Math.max(...counted)) : null;
  return (
    <div className="bar-chart">
      {items.map(i => (
        <div className={`bar-row${!i.muted && i.value === best ? ' is-top' : ''}${i.muted ? ' is-muted' : ''}`} key={i.label}>
          <span>{i.label}{i.note && <small className="bar-note">{i.note}</small>}</span>
          <div className="bar-track"><div className="bar-value" style={{ width: `${Math.max(0, i.value / max * 100)}%` }} /></div>
          <span>{format ? format(i.value) : percent ? (i.value * 100).toFixed(precision).replace('.', ',') + '%' : Number(i.value).toFixed(precision).replace('.', ',')}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * One series over time as columns: total and best day above, first and last date below, the hovered day's value in the
 * header. Every value is also in a table under "Xem từng ngày".
 */
// The value axis in short Vietnamese form ("1,2 Tr", "350 N").
const compactNumber = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (value: number) => compactNumber.format(value);

export function ColumnChart({ items, format, label }: { items: { label: string; value: number }[]; format: (value: number) => string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!items.length) return null;
  const max = Math.max(...items.map(i => i.value), 0.001);
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const best = items.reduce((a, b) => (b.value > a.value ? b : a));
  const shown = hover === null ? null : items[hover];
  return (
    <figure className="column-chart">
      <div className="column-chart-summary" aria-live="polite">
        <div><span>Tổng {items.length} ngày</span><b>{format(total)}</b></div>
        <div><span>{shown ? shown.label : `Cao nhất · ${best.label}`}</span><b>{format(shown ? shown.value : best.value)}</b></div>
      </div>
      {/* Drawn with Recharts (plan 2026-12-02-frontend-libraries): a muted grid, dates and a compact value axis, columns
          in the accent's tint, the best day in lime and the hovered day in ink. Colours come from the CSS classes, since an
          SVG fill attribute cannot read a CSS variable. The hovered day also shows in the summary above. */}
      <div className="column-chart-plot is-recharts" role="img" aria-label={`${label}: tổng ${format(total)}, cao nhất ${best.label} với ${format(best.value)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={items} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%"
            onMouseMove={state => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex))} onMouseLeave={() => setHover(null)}>
            <CartesianGrid vertical={false} className="column-chart-grid" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} interval="preserveStartEnd" tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} domain={[0, (dataMax: number) => Math.max(dataMax, max)]} tickCount={4} />
            <Tooltip cursor={false} isAnimationActive={false} content={({ active, payload }) => active && payload?.length
              ? <div className="column-chart-tip"><span>{payload[0].payload.label}</span><b>{format(Number(payload[0].value))}</b></div> : null} />
            <Bar dataKey="value" isAnimationActive={false} maxBarSize={22}
              shape={(bar: { x?: number; y?: number; width?: number; height?: number; index?: number }) => {
                const index = bar.index ?? -1;
                const cls = `column-chart-rect${items[index] === best ? ' is-best' : ''}${hover === index ? ' is-hover' : ''}`;
                const height = Math.max(bar.height ?? 0, 2);
                return <rect className={cls} x={bar.x} y={(bar.y ?? 0) + (bar.height ?? 0) - height} width={bar.width} height={height} rx={3} />;
              }} />
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <details className="column-chart-table">
        <summary>Xem từng ngày</summary>
        {/* A head row like every other table of the site (25/11/2026): "Ngày" and what is counted ("Tương tác", "Doanh thu"). */}
        <table><thead><tr><th scope="col">Ngày</th><th scope="col" className="num">{label.split(' theo ngày')[0]}</th></tr></thead>
          <tbody>{items.map(i => <tr key={i.label}><th scope="row">{i.label}</th><td className="num">{format(i.value)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function RunList({ runs }: { runs: ModelRun[] }) {
  if (!runs.length) return <p className="form-hint">Chưa có tác vụ nào được thực hiện.</p>;
  return (
    <>
      {runs.map(r => (
        <div className="run-item" key={r.id}>
          <span>{runLabels[r.kind] || r.kind} · #{r.id}</span>
          <span className={`status-pill ${r.status}`}>{statusLabels[r.status]}</span>
          <p>{r.message} · {formatDate(r.created_at)}</p>
        </div>
      ))}
    </>
  );
}

/** A product's photo and name; `meta` (category · season) sits under the name as a second, quieter line. */
export function ProductCell({ thumbnail, name, meta }: { thumbnail: string; name: string; meta?: ReactNode }) {
  return <div className="admin-product-cell"><Img src={thumbnail} alt="" sizes="48px" />{meta ? <span className="admin-product-name">{name}<small>{meta}</small></span> : name}</div>;
}

/**
 * Tabs for a long admin page (owner, 02/12/2026: "tổ chức lại bằng các tab, biểu đồ và khu vực có thể mở rộng"). The open
 * tab is kept in the address (#id), so a link or a reload lands on it; arrow keys, Home and End move between tabs. Only
 * the open tab's content is drawn.
 */
export interface TabDef { id: string; label: string; count?: ReactNode; content: () => ReactNode }
export function Tabs({ tabs, label }: { tabs: TabDef[]; label: string }) {
  const fromHash = () => tabs.find(t => '#' + t.id === window.location.hash)?.id ?? tabs[0]?.id;
  const [current, setCurrent] = useState(fromHash);
  const list = useRef<HTMLDivElement>(null);
  // A sidebar link to another tab of this page (/quan-tri/ai#cau-hinh while on #trang-thai) opens that tab; a link
  // to a block (#ai-cf) or to the bare page opens the first one.
  // `hash` too: a hash typed in the address bar arrives as a pop with the same key ('default') as the page load.
  const { key, hash } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setCurrent(fromHash());
  }, [key, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (id: string, focus = false) => {
    setCurrent(id);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`);
    if (focus) list.current?.querySelector<HTMLButtonElement>(`#tab-${id}`)?.focus();
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex(t => t.id === current);
    const next = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    open(tabs[(next + tabs.length) % tabs.length].id, true);
  };
  const shown = tabs.find(t => t.id === current) ?? tabs[0];
  if (!shown) return null;
  return (
    <div className="admin-tabs">
      <div className="admin-tablist" role="tablist" aria-label={label} ref={list} onKeyDown={onKey}>
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`tabpanel-${t.id}`} aria-selected={t.id === shown.id}
            tabIndex={t.id === shown.id ? 0 : -1} onClick={() => open(t.id)}>
            {t.label}{t.count !== undefined && <span className="admin-tab-count">{t.count}</span>}
          </button>
        ))}
      </div>
      <div className="admin-tabpanel" role="tabpanel" id={`tabpanel-${shown.id}`} aria-labelledby={`tab-${shown.id}`} tabIndex={0}>{shown.content()}</div>
    </div>
  );
}

/** A part of a long page that opens on demand: a title, a short line on what is inside, then the content. */
export function Fold({ title, meta, open = false, children }: { title: string; meta?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details className="admin-fold" open={open}>
      <summary><span className="admin-fold-title">{title}</span>{meta && <span className="admin-fold-meta">{meta}</span>}<Icon name="chevron-down" /></summary>
      <div className="admin-fold-body">{children}</div>
    </details>
  );
}

/** KPI cards: a label, one figure and what it compares to; no sparklines or icons added to fill them. */
export function StatTiles({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; tone?: 'up' | 'down' }[] }) {
  return (
    <div className="admin-stat-tiles">
      {items.map(item => (
        <div key={item.label} className="admin-stat-tile">
          <span>{item.label}</span>
          <b>{item.value}</b>
          {item.note && <small className={item.tone ? `is-${item.tone}` : undefined}>{item.note}</small>}
        </div>
      ))}
    </div>
  );
}
