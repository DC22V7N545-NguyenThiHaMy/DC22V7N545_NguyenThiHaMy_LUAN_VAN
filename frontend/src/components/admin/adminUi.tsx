import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type Dispatch, type KeyboardEvent, type ReactNode, type SetStateAction } from 'react';
import { ChevronLeft, ChevronRight, Ellipsis, Table2 } from 'lucide-react';
import { useLocation } from 'react-router';
import { Bar, BarChart as RBarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api/api';
import { A } from '../common';
import { Img } from '../Img';
import permissionList from '../../../../backend/app/services/accounts/admin_permissions.json';
import { useApp } from '../../context';
import { formatDate, formatDay } from '../../lib/format';
import { usePhone } from '../../hooks/usePhone';
import { Icon } from '../icons';
import { ORDER_FILTERS } from '../../constants/orderStatuses';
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

export interface RowMenuItem { label: string; onClick: () => void; danger?: boolean; disabled?: boolean; reason?: string }

/** "⋮": a row's quick actions in a small menu (plan 2026-12-09-admin-reference-ui, G1). It closes after a choice, on
 *  Escape and on a click outside. Items left out (`false`) are not shown; with none left the menu is not drawn. */
const MENU_WIDTH = 184;
type MenuPlace = { left: number; top?: number; bottom?: number };

export function RowMenu({ label, items }: { label: string; items: (RowMenuItem | false | null | undefined)[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Placed on the screen, not in the table: the table's scroll box would clip a list hanging below its last rows.
  const [place, setPlace] = useState<MenuPlace | null>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const menu = ref.current;
      if (menu?.open && !(event.target instanceof Node && menu.contains(event.target))) menu.open = false;
    };
    // A fixed list would drift away from its row when the page or the table scrolls, so it closes instead.
    const drift = (event: Event) => { const menu = ref.current; if (menu?.open && !(event.target instanceof Node && menu.contains(event.target))) menu.open = false; };
    document.addEventListener('pointerdown', close);
    window.addEventListener('scroll', drift, true);
    window.addEventListener('resize', drift);
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', drift, true); window.removeEventListener('resize', drift); };
  }, []);
  const shown = items.filter((item): item is RowMenuItem => !!item);
  if (!shown.length) return null;
  const shut = () => { if (ref.current) ref.current.open = false; };
  return (
    <details className="row-menu" ref={ref} onKeyDown={event => {
      if (event.key === 'Escape' && ref.current?.open) { shut(); ref.current.querySelector('summary')?.focus(); }
    }} onToggle={event => {
      const box = event.currentTarget.open ? event.currentTarget.querySelector('summary')?.getBoundingClientRect() : undefined;
      if (!box) { setPlace(null); return; }
      const left = Math.max(8, Math.min(box.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
      // Near the bottom of the screen the list opens upwards.
      setPlace(window.innerHeight - box.bottom < 40 * shown.length + 24 ? { left, bottom: window.innerHeight - box.top + 4 } : { left, top: box.bottom + 4 });
    }}>
      <summary className="icon-action is-edit" aria-label={label} title={label}><Icon name="more" /></summary>
      <div className="row-menu-list" style={place ? { position: 'fixed', left: place.left, right: 'auto', top: place.top ?? 'auto', bottom: place.bottom ?? 'auto', width: MENU_WIDTH } : undefined}>
        {shown.map(item => <button key={item.label} type="button" className={item.danger ? 'is-danger' : undefined} disabled={item.disabled}
          title={item.disabled ? item.reason : undefined} onClick={() => { shut(); item.onClick(); }}>{item.label}</button>)}
      </div>
    </details>
  );
}

/* The admin sidebar (plan 2026-12-09-admin-sidebar-trim; owner, 09/12/2026: "rút gọn theo đề xuất, Kho tách thành nhóm
   riêng"): ten groups, one link per page, no sub-headings. The filters and tabs inside a page (`?loc=`, `#id`) are not
   listed: they ride on their page's link as `tabs`, so the menu search still finds them ("vận chuyển" → Cài đặt) and
   opening one lights up the page's link. A group opens and closes; the group holding the page on screen opens by itself.
   Until 09/12 the sidebar followed the owner's nine-group table of 05/12/2026 (88 links for 40 pages). An entry with no
   href would be a feature HỲ.MA does not have yet, shown greyed with "Sắp có"; none is left. */
interface NavTab { label: string; href: string }
interface NavLeaf { key?: string; label: string; href?: string; tabs?: NavTab[] }
interface NavSub { key?: string; label: string; href?: string; items?: NavLeaf[] }
/** `single`: the group is one page, so its head is the link and it has no sub-menu (owner, 18/12/2026: "Tổng quan"). */
interface NavGroup { key: string; label: string; icon: string; subs: NavSub[]; single?: true }
const Q = '/quan-tri';
export const REVIEW_OVERVIEW_TAB = 'tong-quan';
/** A group's links as one block with no sub-heading. */
const links = (...items: NavLeaf[]): NavSub[] => [{ label: '', items }];
const leavesOf = (sub: NavSub): NavLeaf[] => sub.items ?? [sub];
/** Every href a group reaches, its pages' hidden tabs included. */
const groupHrefs = (group: NavGroup) => group.subs.flatMap(leavesOf).flatMap(leaf => [leaf.href, ...(leaf.tabs ?? []).map(tab => tab.href)]);
const ADMIN_NAV: NavGroup[] = [
  { key: 'tong-quan', label: 'Tổng quan', icon: 'grid', single: true, subs: links({ label: 'Tổng quan', href: Q }) },
  { key: 'ban-hang', label: 'Bán hàng', icon: 'cart', subs: links(
    { key: 'don-hang', label: 'Đơn hàng', href: `${Q}/don-hang`, tabs: [
      { label: 'Tất cả đơn hàng', href: `${Q}/don-hang?loc=tat-ca` }, { label: 'Đơn đang xử lý', href: `${Q}/don-hang?loc=cho-giao` },
      { label: 'Chờ xác nhận tiền', href: `${Q}/don-hang?loc=chuyen-khoan` },
      ...ORDER_FILTERS.map(({ key, label }) => ({ label, href: `${Q}/don-hang?loc=${key}` }))] },
    { label: 'Đổi trả & hoàn tiền', href: `${Q}/doi-tra`, tabs: [
      { label: 'Yêu cầu chờ xử lý', href: `${Q}/doi-tra?loc=cho-duyet` }, { label: 'Yêu cầu hoàn tiền', href: `${Q}/doi-tra?loc=hoan-tien` },
      { label: 'Lịch sử đổi trả', href: `${Q}/doi-tra?loc=lich-su` }] },
    { label: 'Bảo hành', href: `${Q}/bao-hanh` },
    { label: 'Thanh toán', href: `${Q}/giao-dich` },
    { label: 'Đối soát', href: `${Q}/doi-soat` }) },
  { key: 'san-pham', label: 'Sản phẩm', icon: 'shirt', subs: links(
    { label: 'Tất cả sản phẩm', href: `${Q}/san-pham` },
    { label: 'Thêm sản phẩm', href: `${Q}/san-pham/moi` },
    { label: 'Biến thể', href: `${Q}/bien-the` },
    { label: 'Danh mục', href: `${Q}/danh-muc`, tabs: [{ label: 'Danh mục cha', href: `${Q}/danh-muc?loc=cha` }, { label: 'Danh mục con', href: `${Q}/danh-muc?loc=con` }] },
    { label: 'Thương hiệu', href: `${Q}/thuong-hieu` },
    { label: 'Bộ sưu tập', href: `${Q}/bo-suu-tap`, tabs: [{ label: 'Bộ sưu tập đang hiển thị', href: `${Q}/bo-suu-tap?loc=dang-hien` }] }) },
  { key: 'kho-hang', label: 'Kho hàng', icon: 'box', subs: links(
    { label: 'Tổng quan kho', href: `${Q}/kho-hang`, tabs: [{ label: 'Tồn kho', href: `${Q}/kho-hang?loc=ton-kho` }, { label: 'Cảnh báo tồn kho', href: `${Q}/kho-hang?loc=canh-bao` }] },
    { label: 'Nhập kho', href: `${Q}/kho-hang?loc=nhap-kho` },
    { label: 'Xuất kho', href: `${Q}/xuat-kho` },
    { label: 'Kiểm kê', href: `${Q}/kiem-ke`, tabs: [{ label: 'Điều chỉnh kho', href: `${Q}/kiem-ke?loc=dieu-chinh` }] },
    { label: 'Lịch sử biến động', href: `${Q}/bien-dong-kho` },
    { label: 'Nhà cung cấp', href: `${Q}/nha-cung-cap` }) },
  { key: 'khach-hang', label: 'Khách hàng', icon: 'users', subs: links(
    { label: 'Danh sách khách hàng', href: `${Q}/nguoi-dung` },
    { label: 'Phân nhóm khách hàng', href: `${Q}/nhom-khach` },
    { label: 'Điểm & hạng thành viên', href: `${Q}/thanh-vien` },
    { label: 'Hành vi & tương tác', href: `${Q}/tuong-tac` },
    { label: 'Đánh giá sản phẩm', href: `${Q}/danh-gia-khach`, tabs: [
      { label: 'Tổng quan đánh giá', href: `${Q}/danh-gia-khach?loc=${REVIEW_OVERVIEW_TAB}` }, { label: 'Tất cả đánh giá', href: `${Q}/danh-gia-khach?loc=tat-ca` },
      { label: 'Đánh giá chờ duyệt', href: `${Q}/danh-gia-khach?loc=cho-duyet` }, { label: 'Đánh giá bị báo cáo vi phạm', href: `${Q}/danh-gia-khach?loc=bi-bao-cao` }] }) },
  { key: 'marketing', label: 'Marketing', icon: 'megaphone', subs: links(
    { label: 'Mã giảm giá', href: `${Q}/ma-giam-gia` },
    { label: 'Flash Sale', href: `${Q}/flash-sale` },
    { label: 'Chương trình giảm giá', href: `${Q}/chuong-trinh-giam-gia` },
    { label: 'Email marketing', href: `${Q}/email-marketing` },
    { label: 'Thông báo cho khách', href: `${Q}/thong-bao` },
    { label: 'Chiến dịch quảng bá', href: `${Q}/chien-dich#hieu-qua` }) },
  { key: 'phan-tich', label: 'Thống kê', icon: 'chart', subs: links(
    { label: 'Doanh thu & lợi nhuận', href: `${Q}/thong-ke`, tabs: [
      { label: 'Lợi nhuận', href: `${Q}/thong-ke#loi-nhuan` }, { label: 'Thống kê đơn hàng', href: `${Q}/thong-ke#don-hang` },
      { label: 'Thống kê khách hàng', href: `${Q}/thong-ke#khach-hang` }, { label: 'Thống kê marketing', href: `${Q}/thong-ke#marketing` },
      { label: 'Hiệu quả đề xuất AI', href: `${Q}/thong-ke#goi-y-ai` }] },
    { label: 'Sản phẩm & tồn kho', href: `${Q}/thong-ke#ban-chay`, tabs: [
      { label: 'Thống kê danh mục', href: `${Q}/thong-ke#danh-muc` }, { label: 'Thống kê tồn kho', href: `${Q}/thong-ke#sap-het` }] },
    { label: 'Báo cáo tùy chỉnh', href: `${Q}/thong-ke#tuy-chinh` }) },
  { key: 'ai', label: 'Trí tuệ nhân tạo', icon: 'brain', subs: links(
    { label: 'Mô hình gợi ý', href: `${Q}/ai`, tabs: [
      { label: 'Lọc cộng tác', href: `${Q}/ai#ai-cf` }, { label: 'CLIP đa phương thức', href: `${Q}/ai#ai-clip` },
      { label: 'Cấu hình đề xuất', href: `${Q}/ai#cau-hinh` }, { label: 'Nhật ký xử lý mô hình', href: `${Q}/ai#lich-su` }] },
    { label: 'Đánh giá mô hình', href: `${Q}/danh-gia` },
    { label: 'Phương pháp & bằng chứng', href: `${Q}/phuong-phap` },
    { label: 'Thử nghiệm A/B', href: `${Q}/online` },
    { label: 'Chất lượng dữ liệu', href: `${Q}/dataset` }) },
  { key: 'noi-dung', label: 'Nội dung website', icon: 'layout', subs: links(
    // Trang chủ: its running strip (plan 2026-12-05-admin-l4-site-content); Menu: its own links and the "Sản phẩm" cards (plan 2026-12-05-admin-l6-suppliers-menu-pages).
    { label: 'Giao diện website', href: `${Q}/noi-dung`, tabs: [
      { label: 'Dải thông báo trang chủ', href: `${Q}/noi-dung#dai-thong-bao` }, { label: 'Banner', href: `${Q}/noi-dung#banner` },
      { label: 'Menu', href: `${Q}/noi-dung#menu` }, { label: 'Chân trang', href: `${Q}/noi-dung#footer` }] },
    { label: 'Bài viết', href: `${Q}/bai-viet`, tabs: [{ label: 'Danh mục bài viết', href: `${Q}/bai-viet#chuyen-muc` }] },
    { label: 'Trang tĩnh', href: `${Q}/trang-tinh` },
    { label: 'Thư viện media', href: `${Q}/media` }) },
  { key: 'he-thong', label: 'Hệ thống', icon: 'settings', subs: links(
    { label: 'Cài đặt', href: `${Q}/cai-dat`, tabs: [
      { label: 'Thông tin cửa hàng', href: `${Q}/cai-dat#cua-hang` }, { label: 'Vận chuyển', href: `${Q}/cai-dat#giao-hang` },
      { label: 'Phương thức thanh toán', href: `${Q}/cai-dat#thanh-toan` }, { label: 'Thông báo hệ thống', href: `${Q}/cai-dat#thong-bao` },
      { label: 'Ngưỡng & mục tiêu', href: `${Q}/cai-dat#nguong` }, { label: 'Giao diện sáng tối', href: `${Q}/cai-dat#giao-dien` },
      { label: 'SEO', href: `${Q}/cai-dat#seo` }, { label: 'Bảo mật', href: `${Q}/cai-dat#bao-mat` }, { label: 'Tích hợp', href: `${Q}/cai-dat#tich-hop` }] },
    { label: 'Nhật ký hoạt động', href: `${Q}/nhat-ky` },
    { label: 'Tài khoản quản trị', href: `${Q}/nguoi-dung?loc=quan-tri` }) },
];
/** The page title of each admin section, used as the browser tab title. */
const SECTION_TITLES: Record<string, string> = {
  '': 'Tổng quan', 'don-hang': 'Đơn hàng', 'san-pham': 'Sản phẩm', 'thong-ke': 'Báo cáo và thống kê', 'danh-muc': 'Danh mục', 'thuong-hieu': 'Thương hiệu',
  'ma-giam-gia': 'Mã giảm giá', 'nguoi-dung': 'Người dùng', 'tuong-tac': 'Tương tác', ai: 'Mô hình gợi ý', 'danh-gia': 'Đánh giá mô hình',
  'phuong-phap': 'Phương pháp & bằng chứng', online: 'Thử nghiệm A/B', dataset: 'Chất lượng dữ liệu', 'cai-dat': 'Cài đặt',
  'giao-dich': 'Quản lý thanh toán', 'doi-soat': 'Đối soát', 'bien-the': 'Biến thể sản phẩm', 'nhat-ky': 'Nhật ký hoạt động',
  'bien-dong-kho': 'Lịch sử biến động kho', 'danh-gia-khach': 'Quản lý đánh giá sản phẩm', 'nhom-khach': 'Phân nhóm khách hàng', 'thong-bao': 'Thông báo', media: 'Thư viện media', 'xuat-kho': 'Xuất kho', 'kiem-ke': 'Kiểm kê', 'bo-suu-tap': 'Bộ sưu tập', 'noi-dung': 'Nội dung website', 'bai-viet': 'Bài viết',
  'kho-hang': 'Quản lý kho hàng', 'nha-cung-cap': 'Nhà cung cấp', 'trang-tinh': 'Trang tĩnh',
  'bao-hanh': 'Quản lý bảo hành',
  'doi-tra': 'Đổi trả & hoàn tiền', 'thanh-vien': 'Thành viên', 'flash-sale': 'Flash Sale', 'chuong-trinh-giam-gia': 'Chương trình giảm giá', 'email-marketing': 'Email marketing', 'chien-dich': 'Chiến dịch quảng bá',
};
export const sectionTitle = (section: string) => SECTION_TITLES[section];

const sectionOf = (href: string) => href.split(/[?#]/)[0].replace(/^\/quan-tri\/?/, '').split('/')[0];

/* Shared admin module labels for navigation and activity history. Access depends on the admin account role. */
export const PERMISSIONS = permissionList as { key: string; label: string }[];
export const NAV_GROUP_KEYS = ADMIN_NAV.map(g => g.key);
/** Every page the sidebar links, by group (for the test that each one names its permission). */
export const NAV_SECTIONS = ADMIN_NAV.map(g => ({ key: g.key, sections: [...new Set(groupHrefs(g).filter((h): h is string => !!h).map(sectionOf))] }));
export const SECTION_PERMISSIONS: Record<string, string[]> = {
  '': ['tong-quan'],
  'don-hang': ['ban-hang'], 'giao-dich': ['ban-hang'], 'doi-soat': ['ban-hang', 'phan-tich'], 'doi-tra': ['ban-hang'], 'bao-hanh': ['ban-hang'],
  'san-pham': ['san-pham'], 'bien-the': ['san-pham'], 'danh-muc': ['san-pham'], 'thuong-hieu': ['san-pham'], 'bo-suu-tap': ['san-pham'],
  'kho-hang': ['kho-hang'], 'xuat-kho': ['kho-hang'], 'kiem-ke': ['kho-hang'], 'bien-dong-kho': ['kho-hang'], 'nha-cung-cap': ['kho-hang'],
  'nguoi-dung': ['khach-hang', 'he-thong'], 'tuong-tac': ['khach-hang'], 'nhom-khach': ['khach-hang'], 'danh-gia-khach': ['khach-hang'], 'thanh-vien': ['khach-hang'],
  'ma-giam-gia': ['marketing'], 'flash-sale': ['marketing'], 'chuong-trinh-giam-gia': ['marketing'], 'email-marketing': ['marketing'],
  'thong-bao': ['marketing'], 'chien-dich': ['marketing', 'phan-tich'],
  ai: ['ai'], 'danh-gia': ['ai'], 'phuong-phap': ['ai'], online: ['ai'], dataset: ['ai'],
  'noi-dung': ['noi-dung'], 'bai-viet': ['noi-dung'], media: ['noi-dung'], 'trang-tinh': ['noi-dung'],
  'thong-ke': ['phan-tich'],
  'nhat-ky': ['he-thong'], 'cai-dat': ['he-thong'],
};
/** Only administrators can use admin modules. */
export const holds = (user: User | null | undefined, ..._modules: string[]) => user?.role === 'admin';
/** The user may open the admin page `section`. */
export const canOpen = (user: User | null | undefined, section: string) => holds(user) && Object.hasOwn(SECTION_PERMISSIONS, section);
// Downloads: the report holds every table (Phân tích); each CSV follows its data (routes/admin.py EXPORT_PERMISSIONS).
const DOWNLOAD_PERMISSIONS: Record<string, string[]> = {
  'report.xlsx': ['phan-tich'], orders: ['ban-hang', 'phan-tich'], products: ['san-pham', 'phan-tich'], interactions: ['khach-hang', 'ai', 'phan-tich'],
  evaluations: ['ai', 'phan-tich'], rec_events: ['ai', 'phan-tich'],
};
export const canDownload = (user: User | null | undefined, href: string) => holds(user, ...(DOWNLOAD_PERMISSIONS[href.split('?')[0].split('/').pop() ?? ''] ?? []));

const REPORT_SECTIONS: Record<string, string> = {
  '': '', 'don-hang': 'orders', 'san-pham': 'products', 'danh-muc': 'categories', 'thuong-hieu': 'brands',
  'bien-the': 'variants', 'bo-suu-tap': 'collections', 'kho-hang': 'stock', 'xuat-kho': 'issues', 'kiem-ke': 'stocktakes',
  'bien-dong-kho': 'stock_movements', 'nha-cung-cap': 'suppliers', 'doi-tra': 'returns', 'bao-hanh': 'warranties',
  'giao-dich': 'transactions', 'doi-soat': 'reconciliation', 'nguoi-dung': 'users', 'nhom-khach': 'segments',
  'thanh-vien': 'members', 'danh-gia-khach': 'reviews', 'tuong-tac': 'interactions', 'ma-giam-gia': 'vouchers',
  'flash-sale': 'flash_sales', 'chuong-trinh-giam-gia': 'sale_programs', 'email-marketing': 'email_campaigns',
  'chien-dich': 'campaign_performance', 'thong-bao': 'notifications', ai: 'ai_status', 'danh-gia': 'evaluations',
  'phuong-phap': 'methodology', online: 'online', dataset: 'dataset', 'noi-dung': 'site_content', 'bai-viet': 'articles',
  'trang-tinh': 'pages', media: 'media', 'thong-ke': 'statistics', 'nhat-ky': 'audit', 'cai-dat': 'settings',
};
const DEFAULT_REPORT_PANELS: Record<string, string> = { 'tuong-tac': 'bieu-do', 'phuong-phap': 'tong-quan', 'noi-dung': 'dai-thong-bao', ai: 'trang-thai' };
type ExcelParams = Record<string, string | number>;

export function reportUrl(kind: string, values: ExcelParams = {}) {
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  for (const [key, value] of Object.entries(values)) {
    if (value !== '') params.set(key, String(value));
  }
  return '/api/admin/report.xlsx' + (params.size ? '?' + params.toString() : '');
}

export function pageReport(pathname: string) {
  const path = pathname.replace(/\/$/, '');
  if (path !== Q && !path.startsWith(Q + '/')) return undefined;
  const section = path === Q ? '' : path.slice(Q.length + 1);
  return Object.hasOwn(REPORT_SECTIONS, section) ? { section, kind: REPORT_SECTIONS[section] } : undefined;
}
/** The sidebar groups available to this user. */
export const navFor = (user: User | null | undefined): NavGroup[] => holds(user) ? ADMIN_NAV : [];
/** Match the current page, preferring its selected or default filter and any matching fragment. */
function activeHref(pathname: string, search: string, hash: string) {
  const currentPath = pathname.replace(/\/$/, '');
  const loc = new URLSearchParams(search).get('loc') || '';
  const defaultLoc = currentPath === `${Q}/danh-gia-khach` ? REVIEW_OVERVIEW_TAB : 'tat-ca';
  let best: string | undefined; let bestScore = -1;
  // A hidden tab of a page lights up that page's link.
  for (const leaf of ADMIN_NAV.flatMap(g => g.subs.flatMap(leavesOf))) {
    if (!leaf.href) continue;
    for (const href of [leaf.href, ...(leaf.tabs ?? []).map(tab => tab.href)]) {
      const [path, rest = ''] = href.split('#');
      const [bare, query = ''] = path.split('?');
      if (bare !== currentPath) continue;
      const linkLoc = new URLSearchParams(query).get('loc') || '';
      if (linkLoc && linkLoc !== (loc || defaultLoc)) continue;
      if (rest && '#' + rest !== hash) continue;
      const score = (linkLoc ? 2 : 0) + (rest ? 1 : 0) + (linkLoc === loc ? 1 : 0);
      if (score > bestScore) { best = leaf.href; bestScore = score; }
    }
  }
  return best;
}
const PAGE_SIZE = 20;
const WRAP = new Set(['Mô tả', 'Điều kiện', 'Ghi chú']);
// 'Loại', 'Giá trị' (02/12/2026): the voucher table's type and value wrap in a narrow column, so "Thao tác" stays on a 1440px screen.
// 'Danh mục cha', 'Nhóm' (plan 2026-12-05-admin-l2-categories-collections): the category tree's six columns fit at 1440px.
const TIGHT = new Set(['Biến thể', 'Danh mục', 'Danh mục cha', 'Nhóm', 'Mùa', 'Nhập gần nhất', 'Size', 'Loại', 'Giá trị', 'Người nhập', 'Người nhận hàng', 'Mua gần nhất', 'Bán gần nhất', 'Lên kệ']);
// Columns holding numbers: right-aligned so digits line up.
const NUMERIC = new Set(['Số sản phẩm', 'Phiếu nhập', 'Giá bán', 'Giá', 'Tồn kho', 'Tổng tiền', 'Điểm tương tác', 'Đã bán', 'Doanh thu', 'Đơn tối thiểu', 'Đã dùng', 'Trọng số', 'K', 'Precision', 'Recall', 'NDCG', 'Hit Rate', 'Coverage', 'Thời gian', 'Người xem', 'Hiển thị', 'Nhấp', 'CTR', 'Chuyển đổi', 'Số lượng', 'Giá nhập', 'Giá vốn', 'Lãi gộp', 'Tồn còn', 'Bán/ngày', 'Còn đủ bán', 'Đơn', 'Tiền hàng', 'Độ mới (bit)', 'Độ đa dạng', 'Độ phủ catalog', 'NDCG (validation)', 'Hit Rate (validation)', 'Số trình duyệt', 'Số tài khoản', 'Giỏ hoặc mua', 'Mua', 'Không quan tâm', 'Tổng tồn', 'Chênh lệch',
  // Plans 2026-12-09-slow-sellers and 2026-12-09-admin-reference-ui.
  'Vốn tồn', 'Tổng chi', 'Lượt xem', 'Ngưỡng']);
/** Search ignores case and Vietnamese accents. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

function findNavLinks(groups: NavGroup[], shown: (href: string) => boolean, query: string) {
  const words = query.split(' ');
  const matches = groups.flatMap(group => group.subs.flatMap(sub => {
    const base = group.single ? '' : sub.items && sub.label ? `${group.label} › ${sub.label}` : group.label;
    // A page's hidden tabs are found too, shown under the page they open on.
    const entries = leavesOf(sub).flatMap(leaf => [{ href: leaf.href, label: leaf.label, trail: base },
      ...(leaf.tabs ?? []).map(tab => ({ ...tab, trail: `${base} › ${leaf.label}` }))]);
    return entries.flatMap(({ href, label, trail }) => {
      if (!href || !shown(href)) return [];
      const name = plain(label);
      const text = plain(`${label} ${trail} ${sectionTitle(sectionOf(href)) ?? ''}`).replace(/[^a-z0-9]+/g, ' ');
      const terms = text.trim().split(' ');
      if (!words.every(word => terms.some(term => term.startsWith(word)))) return [];
      const rank = name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : text.includes(query) ? 3 : 4;
      return [{ href, label, trail, rank }];
    });
  }));
  const phraseMatches = matches.filter(match => match.rank < 4);
  return (phraseMatches.length ? phraseMatches : matches).sort((a, b) => a.rank - b.rank);
}

export const methodLabels: Record<string, string> = {
  collaborative: 'Lọc cộng tác', als: 'ALS (phân rã ma trận)', ease: 'EASE (hồi quy item)', rp3beta: 'RP3β (bước đi ngẫu nhiên)', clip: 'CLIP', hybrid: 'Hybrid',
  popular: 'Phổ biến (baseline)', preferences: 'Theo sở thích (chưa có lịch sử)',
};
export const eventLabels: Record<string, string> = { view: 'Lượt xem', favorite: 'Yêu thích', cart: 'Thêm giỏ', purchase: 'Mua mô phỏng' };
export const runLabels: Record<string, string> = { 'generate-embeddings': 'Tạo / cập nhật CLIP', 'rebuild-cf': 'Xuất ma trận CF cosine', evaluate: 'Đánh giá mô hình' };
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

type BreadcrumbTabs = { panel?: string; filter?: string };
const AdminBreadcrumbContext = createContext<Dispatch<SetStateAction<BreadcrumbTabs>> | null>(null);
const SIDEBAR_KEY = 'hyma_admin_sidebar_collapsed';

function useBreadcrumbTab(kind: keyof BreadcrumbTabs, label?: string) {
  const setTabs = useContext(AdminBreadcrumbContext);
  useLayoutEffect(() => {
    if (!setTabs || !label) return;
    setTabs(tabs => ({ ...tabs, [kind]: label }));
    return () => setTabs(tabs => tabs[kind] === label ? { ...tabs, [kind]: undefined } : tabs);
  }, [setTabs, kind, label]);
}

export function AdminShell({ section, children }: { section: string; children: ReactNode }) {
  const { user, go } = useApp();
  const { pathname, search, hash, key } = useLocation();
  const phone = usePhone();
  const [collapsePreference, setCollapsePreference] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === 'true'; } catch { return false; }
  });
  const sidebarCollapsed = !phone && collapsePreference;
  const setSidebarCollapsed = (collapsed: boolean) => {
    setCollapsePreference(collapsed);
    try { localStorage.setItem(SIDEBAR_KEY, String(collapsed)); } catch { /* Keep the in-memory preference. */ }
  };
  const [breadcrumbTabs, setBreadcrumbTabs] = useState<BreadcrumbTabs>({});
  const nav = navFor(user);
  const shown = (href?: string) => !href || canOpen(user, sectionOf(href));
  const active = activeHref(pathname, search, hash);
  // The group to open: the one holding the active link, or failing that a link to this section (the product editor).
  const home = nav.find(g => g.subs.some(s => [s.href, ...(s.items ?? []).map(l => l.href)].some(h => h && (h === active || (!active && sectionOf(h) === section)))))?.key;
  // One group open at a time (owner, 05/12/2026: "Không cần hiển thị mọi menu con trên sidebar cùng lúc").
  const [open, setOpen] = useState<string | undefined>(home);
  // Phones: the tree is a drawer from the left edge, opened by the "Menu quản trị" button (owner, 13/12/2026).
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerOpen = phone && menuOpen;
  const [menuQuery, setMenuQuery] = useState('');
  const menuSearch = useRef<HTMLInputElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!drawerOpen) return;
    drawerClose.current?.focus({ preventScroll: true });
    // The page under the drawer stays put while the menu scrolls.
    const root = document.documentElement, overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuToggle.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    return () => { root.style.overflow = overflow; document.removeEventListener('keydown', onKey); };
  }, [drawerOpen]);
  const query = sidebarCollapsed ? '' : plain(menuQuery).replace(/[^a-z0-9]+/g, ' ').trim();
  const results = query ? findNavLinks(nav, shown, query) : [];
  const maySeeOrders = canOpen(user, 'don-hang');
  const [pendingOrders, setPendingOrders] = useState(0);
  const ordersFetchedAt = useSyncExternalStore(subscribe, () => fetchedAt.get('don-hang') ?? 0);
  useEffect(() => {
    if (!maySeeOrders) return;
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading || document.visibilityState === 'hidden') return;
      loading = true;
      try {
        const { count } = await api<{ count: number }>('/admin/orders/pending-count');
        if (active) setPendingOrders(count);
      } catch {
        // Keep the last count during a transient failure. The next refresh retries.
      } finally {
        loading = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [maySeeOrders, ordersFetchedAt, user?.id]);
  useEffect(() => {
    if (home) setOpen(home);
    setMenuOpen(false);
    setMenuQuery('');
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
  const toggle = (group: string) => {
    if (sidebarCollapsed) {
      setMenuQuery('');
      setSidebarCollapsed(false);
      setOpen(group);
      return;
    }
    setOpen(current => (current === group ? undefined : group));
  };
  const link = (label: string, href: string, className: string, extra?: ReactNode) => (
    <A key={label} href={href} className={href === active ? `${className} active` : className} aria-current={href === active ? 'page' : undefined}>
      <Icon name="corner-down-right" className="admin-nav-branch" />{label}{extra}
    </A>
  );
  const soon = (label: string, className: string) => (
    <span key={label} className={`${className} is-soon`} aria-disabled="true">
      <Icon name="corner-down-right" className="admin-nav-branch" />{label}<small>Sắp có</small>
    </span>
  );
  const orderBadge = maySeeOrders && pendingOrders > 0 ? (
    <span className="admin-order-count" title={`${pendingOrders} đơn hàng đang xử lý`}>
      {pendingOrders}<span className="visually-hidden"> đơn hàng đang xử lý</span>
    </span>
  ) : null;
  const currentLabel = ADMIN_NAV.flatMap(g => g.subs.flatMap(s => [s, ...(s.items ?? [])])).find(l => l.href && l.href === active)?.label ?? sectionTitle(section) ?? 'Quản trị';
  const title = sectionTitle(section) ?? 'Không tìm thấy trang';
  const sectionHref = section ? `${Q}/${section}` : Q;
  const rootHref = canOpen(user, '') ? Q : undefined;
  const linkedTab = active && (pathname.replace(/\/$/, '') !== sectionHref || (hash && active.endsWith(hash))
    || (new URLSearchParams(search).has('loc') && active.includes('?loc='))) ? currentLabel : undefined;
  const editorLabel = section === 'san-pham' && /\/sua\/?$/.test(pathname) ? 'Sửa sản phẩm' : undefined;
  const tab = breadcrumbTabs.filter ?? breadcrumbTabs.panel ?? linkedTab ?? editorLabel;
  const trail = tab && tab !== title ? tab : undefined;
  const sidebarAction = sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên';
  return (
    <div className={sidebarCollapsed ? 'admin-wrapper is-sidebar-collapsed' : 'admin-wrapper'}>
      <aside className={menuOpen ? 'admin-sidebar is-menu-open' : 'admin-sidebar'}>
        {!phone && <div className="admin-sidebar-controls">
          <button type="button" className="admin-sidebar-toggle" aria-label={sidebarAction} title={sidebarAction}
            aria-expanded={!sidebarCollapsed} aria-controls="admin-nav" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            {sidebarCollapsed ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
          </button>
        </div>}
        <button ref={menuToggle} type="button" className="admin-menu-toggle" aria-expanded={drawerOpen} aria-controls="admin-nav" onClick={() => setMenuOpen(v => !v)}>
          <Icon name="menu" /><span><small>Menu quản trị</small>{currentLabel}</span>{!drawerOpen && orderBadge}<Icon name="chevron-down" className="admin-menu-chevron" />
        </button>
        {phone && <div className="admin-drawer-backdrop" hidden={!drawerOpen} aria-hidden="true" onClick={() => setMenuOpen(false)} />}
        <nav aria-label="Quản trị" id="admin-nav" className="admin-nav-tree" inert={phone && !menuOpen ? true : undefined}>
          {phone && <div className="admin-drawer-head">
            <span>Menu quản trị</span>
            <button ref={drawerClose} type="button" aria-label="Đóng menu quản trị" onClick={() => setMenuOpen(false)}><Icon name="close" /></button>
          </div>}
          {!sidebarCollapsed && <form className="admin-nav-search" role="search" aria-label="Tìm mục quản trị" onSubmit={event => {
            event.preventDefault();
            if (results[0]) go(results[0].href);
          }}>
            <Icon name="search" />
            <input ref={menuSearch} type="search" aria-label="Tìm mục quản trị" autoComplete="off" placeholder="Tìm mục quản trị…"
              value={menuQuery} onChange={event => setMenuQuery(event.target.value)} onKeyDown={event => {
                if (event.key === 'Escape' && menuQuery) {
                  event.preventDefault();
                  setMenuQuery('');
                }
              }} />
            {menuQuery && <button type="button" aria-label="Xóa từ khóa menu" onClick={() => { setMenuQuery(''); menuSearch.current?.focus(); }}><Icon name="close" /></button>}
          </form>}
          {query ? (
            <div className="admin-nav-results">
              <p role="status">{results.length ? `${results.length} mục phù hợp` : 'Không tìm thấy mục phù hợp'}</p>
              {results.map(({ href, label, trail }) => (
                <A key={href} href={href} className={href === active ? 'active' : undefined} aria-current={href === active ? 'page' : undefined}>
                  <span>{label}{' '}<small>{trail}</small></span><Icon name="arrow" />
                </A>
              ))}
            </div>
          ) : nav.map(group => {
            const page = group.single ? leavesOf(group.subs[0])[0] : undefined;
            if (page?.href) return shown(page.href) && (
              <div className="admin-nav-group" key={group.key}>
                <A href={page.href} className={group.key === home ? 'admin-nav-head is-current' : 'admin-nav-head'} aria-current={page.href === active ? 'page' : undefined}
                  aria-label={sidebarCollapsed ? group.label : undefined} title={sidebarCollapsed ? group.label : undefined}>
                  <Icon name={group.icon} />
                  {!sidebarCollapsed && <span>{group.label}</span>}
                </A>
              </div>
            );
            const isOpen = !sidebarCollapsed && open === group.key;
            return (
              <div className={isOpen ? 'admin-nav-group is-open' : 'admin-nav-group'} key={group.key}>
                <button type="button" className={group.key === home ? 'admin-nav-head is-current' : 'admin-nav-head'}
                  aria-label={sidebarCollapsed ? group.label : undefined} title={sidebarCollapsed ? group.label : undefined}
                  aria-expanded={isOpen} aria-controls={`admin-nav-${group.key}`} onClick={() => toggle(group.key)}>
                  <Icon name={group.icon} />
                  {!sidebarCollapsed && <><span>{group.label}</span>{group.key === 'ban-hang' && !isOpen && orderBadge}<Icon name="chevron-down" className="admin-nav-chevron" /></>}
                </button>
                {isOpen && (
                  <div className="admin-nav-body" id={`admin-nav-${group.key}`}>
                    {group.subs.filter(sub => shown(sub.href) && (!sub.items || sub.items.some(leaf => shown(leaf.href)))).map(sub => (
                      <div className="admin-nav-sub" key={sub.key ?? sub.label}>
                        {sub.href ? link(sub.label, sub.href, 'admin-nav-subhead') : sub.items ? sub.label && <span className="admin-nav-subhead">{sub.label}</span> : soon(sub.label, 'admin-nav-subhead')}
                        {sub.items?.filter(leaf => shown(leaf.href)).map(leaf => (leaf.href ? link(leaf.label, leaf.href, 'admin-nav-leaf', leaf.key === 'don-hang' && orderBadge) : soon(leaf.label, 'admin-nav-leaf')))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>
      <section className="admin-main">
        <nav className="admin-breadcrumb" aria-label="Đường dẫn quản trị">
          <ol>
            <li>{rootHref ? <A href={rootHref}>Admin</A> : <span>Admin</span>}</li>
            <li>
              <span aria-hidden="true">/</span>
              {trail && canOpen(user, section) ? <A href={sectionHref} title={title}>{title}</A>
                : <span aria-current={trail ? undefined : 'page'} title={title}>{title}</span>}
            </li>
            {trail && <li><span aria-hidden="true">/</span><span aria-current="page" title={trail}>{trail}</span></li>}
          </ol>
        </nav>
        <DataStamp section={section} />
        <AdminBreadcrumbContext.Provider value={setBreadcrumbTabs}>{children}</AdminBreadcrumbContext.Provider>
      </section>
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

/** A table's search box that starts from `?tim=` in the address (the header search's "Xem tất cả" links, 09/12/2026) and
 * follows it when another link changes it; typing in the box does not touch the address. */
export function useUrlQuery(): [string, Dispatch<SetStateAction<string>>] {
  const { search } = useLocation();
  const fromUrl = new URLSearchParams(search).get('tim') ?? '';
  const [query, setQuery] = useState(fromUrl);
  const [seen, setSeen] = useState(fromUrl);
  if (seen !== fromUrl) {
    setSeen(fromUrl);
    setQuery(fromUrl);
  }
  return [query, setQuery];
}

export function FilterTabs({ tabs, current, label }: { tabs: { key: string; label: string; count?: number; urgent?: boolean; href?: string }[]; current: string; label: string }) {
  const { pathname, search } = useLocation();
  const filter = new URLSearchParams(search).get('loc');
  const trackRef = useRef<HTMLElement>(null);
  useBreadcrumbTab('filter', filter === current ? tabs.find(t => t.key === current)?.label : undefined);
  useLayoutEffect(() => {
    const track = trackRef.current;
    const active = track?.querySelector('[aria-current="true"]');
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;
    const trackBounds = track.getBoundingClientRect();
    const tabBounds = active.getBoundingClientRect();
    const left = tabBounds.left - trackBounds.left - track.clientLeft;
    const right = tabBounds.right - trackBounds.left - track.clientLeft - track.clientWidth;
    if (left < 0) track.scrollLeft += Math.floor(left);
    else if (right > 0) track.scrollLeft += Math.ceil(right);
  }, [pathname, current]);
  return (
    <nav ref={trackRef} className="filter-tabs" aria-label={label}>
      {tabs.map(t => (
        <A key={t.key} href={t.href ?? `${pathname}?loc=${t.key}`} aria-current={t.key === current ? 'true' : undefined} className={t.urgent && t.count ? 'is-urgent' : undefined}>
          {t.label}{t.count !== undefined && <span>{t.count}</span>}
        </A>
      ))}
    </nav>
  );
}

export function PaymentTabs({ current, counts }: { current: string; counts?: Record<string, number> }) {
  const tabs = [
    { key: 'tat-ca', label: 'Tất cả giao dịch' },
    { key: 'da-thu', label: 'Đã thanh toán' },
    { key: 'cho-thanh-toan', label: 'Chờ thanh toán', urgent: true },
    { key: 'that-bai', label: 'Thanh toán thất bại', urgent: true },
    { key: 'hoan-tien', label: 'Hoàn tiền' },
    { key: 'doi-soat', label: 'Đối soát' },
    { key: 'phuong-thuc', label: 'Phương thức thanh toán' },
    { key: 'thu-khi-giao', label: 'Thu khi giao' },
    { key: 'da-huy', label: 'Đơn đã hủy' },
  ];
  return <FilterTabs current={current} label="Quản lý thanh toán" tabs={tabs.map(tab => ({
    ...tab, count: counts?.[tab.key],
    href: tab.key === 'doi-soat' ? `${Q}/doi-soat` : `${Q}/giao-dich?loc=${tab.key}`,
  }))} />;
}

/** Save text the page already holds (a run's results) as a file; nothing is fetched again. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminHead({ title, detail, action, excel }: { title: string; detail?: ReactNode; action?: ReactNode; excel?: ExcelParams | false }) {
  const { user } = useApp();
  const { pathname, search } = useLocation();
  const scope = pageReport(pathname);
  const allowed = excel !== false && scope && canOpen(user, scope.section) && (scope.kind || canDownload(user, 'report.xlsx'));
  const controls = allowed ? (
    <div className="admin-head-actions">
      <ReportButton label={scope.kind ? 'Xuất Excel' : 'Xuất toàn bộ Excel'} url={() => {
        const loc = new URLSearchParams(search).get('loc') ?? '';
        const panel = window.location.hash.slice(1) || DEFAULT_REPORT_PANELS[scope.section] || '';
        return reportUrl(scope.kind, { ...(scope.kind ? { tab: loc, panel } : {}), ...excel });
      }} />
      {action}
    </div>
  ) : action;
  return <div className="admin-head"><div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{controls}</div>;
}

export function ReportButton({ url, label = 'Xuất Excel' }: { url: string | (() => string); label?: string }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const download = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const response = await fetch(typeof url === 'function' ? url() : url);
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(typeof error?.detail === 'string' ? error.detail : 'Không tạo được file Excel. Vui lòng thử lại.');
      }
      const name = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'hyma-bao-cao.xlsx';
      const href = URL.createObjectURL(await response.blob());
      const link = Object.assign(document.createElement('a'), { href, download: name });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      toast(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Không tải được file Excel. Vui lòng thử lại.', true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return (
    <button type="button" className="button outline small" disabled={busy} aria-busy={busy || undefined} onClick={() => void download()}>
      <Icon name="download" /><span aria-live="polite">{busy ? 'Đang xuất Excel…' : label}</span>
    </button>
  );
}

type SortCell = { sortValue: string | number | null | undefined; content: ReactNode; kind: 'text' | 'number' | 'date' };
type TableCell = ReactNode | SortCell;
type TableSort = { column: number; direction: 'ascending' | 'descending' };
const tableCollator = new Intl.Collator('vi', { numeric: true, sensitivity: 'accent' });

// Keep the value used for sorting separate from formatted text, badges and row actions.
export function sortCell(value: SortCell['sortValue'], content: ReactNode = value): SortCell {
  return { sortValue: value, content, kind: typeof value === 'number' ? 'number' : 'text' };
}

export function sortDateCell(value: string | null | undefined, content: ReactNode = value ? formatDate(value) : '—'): SortCell {
  const timestamp = value ? Date.parse(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(value) || value.length === 10 ? value : value + 'Z') : NaN;
  return { sortValue: Number.isFinite(timestamp) ? timestamp : null, content, kind: 'date' };
}

const isSortCell = (cell: TableCell): cell is SortCell => typeof cell === 'object' && cell !== null && 'sortValue' in cell;
const tableSortLabel = {
  text: { ascending: 'A → Z', descending: 'Z → A' },
  number: { ascending: 'Thấp → cao', descending: 'Cao → thấp' },
  date: { ascending: 'Cũ → mới', descending: 'Mới → cũ' },
};

/** `search` holds the searchable text of each row and turns the search box on; long tables are paged. `cards` (lists of
 * records whose first column names the row) turns each row into a card on phones, every other cell labelled with its
 * column, so nothing hides off to the side; tables of figures to compare across rows keep scrolling sideways instead.
 * `tools` (a date range, say) sits on the search row, so a list has one toolbar instead of several stacked panels. */
export function Table({ headers, rows, search, searchLabel = 'Tìm trong bảng', cards = false, empty = 'Chưa có dữ liệu', tools, queryState }: { headers: string[]; rows: TableCell[][]; search?: string[]; searchLabel?: string; cards?: boolean; empty?: string; tools?: ReactNode; queryState?: [string, Dispatch<SetStateAction<string>>] }) {
  // `queryState`: a search box owned by the page, e.g. useUrlQuery() so the header search can open it already filtered.
  const [ownQuery, setOwnQuery] = useState('');
  const [query, setQuery] = queryState ?? [ownQuery, setOwnQuery];
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<TableSort | null>(null);
  const wanted = plain(query.trim());
  const sortColumns = headers.map((_, j) => {
    const cell = rows[0]?.[j];
    if (!isSortCell(cell)) return null;
    if (cell.kind !== 'text' || cell.sortValue != null) return cell.kind;
    const defined = rows.find(row => {
      const candidate = row[j];
      return isSortCell(candidate) && candidate.sortValue != null;
    })?.[j];
    return isSortCell(defined) ? defined.kind : cell.kind;
  });
  const activeSort = sort && sortColumns[sort.column] ? sort : null;
  // Keep row keys and search aligned with the input when sorting and paging change its display order.
  const matches = rows.map((row, index) => ({ row, index })).filter(({ index }) => !wanted || plain(search?.[index] ?? '').includes(wanted));
  if (activeSort) {
    const { column, direction } = activeSort;
    const valueOf = (row: TableCell[]) => {
      const cell = row[column];
      return isSortCell(cell) ? cell.sortValue : null;
    };
    matches.sort((left, right) => {
      const a = valueOf(left.row);
      const b = valueOf(right.row);
      if (a == null || a === '') return b == null || b === '' ? 0 : 1;
      if (b == null || b === '') return -1;
      const comparison = typeof a === 'number' && typeof b === 'number' ? a - b : tableCollator.compare(String(a), String(b));
      return direction === 'ascending' ? comparison : -comparison;
    });
  }
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const changeSort = (next: TableSort | null) => { setSort(next); setPage(0); };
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
      {cards && sortColumns.some(Boolean) && (
        <label className="admin-table-sort-mobile">
          <span>Sắp xếp</span>
          <select value={activeSort ? `${activeSort.column}-${activeSort.direction}` : ''} onChange={event => {
            const [column, direction] = event.target.value.split('-');
            changeSort(direction === 'ascending' || direction === 'descending' ? { column: Number(column), direction } : null);
          }}>
            <option value="">Thứ tự mặc định</option>
            {sortColumns.map((kind, j) => kind && (
              <optgroup key={j} label={headers[j]}>
                <option value={`${j}-ascending`}>{headers[j]} · {tableSortLabel[kind].ascending}</option>
                <option value={`${j}-descending`}>{headers[j]} · {tableSortLabel[kind].descending}</option>
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {/* A table wider than its box scrolls; keyboard users reach the scroll box with Tab (WCAG 2.1.1). */}
      <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={`Bảng ${headers.slice(0, 3).join(", ").toLowerCase()}`}>
        <table className={cards ? 'admin-table is-cards' : 'admin-table'}>
          <thead><tr>
            <th scope="col" className="admin-table-index" aria-label="Số thứ tự">STT</th>
            {headers.map((h, j) => {
              const kind = sortColumns[j];
              const direction = activeSort?.column === j ? activeSort.direction : undefined;
              const next = direction === 'ascending' ? 'descending' : direction === 'descending' ? null : 'ascending';
              const label = kind && (next ? `Sắp xếp ${h} · ${tableSortLabel[kind][next]}` : `Khôi phục thứ tự mặc định cho ${h}`);
              return (
                <th key={j} scope="col" className={numeric(j)} aria-sort={direction}>
                  {kind ? <>
                    <span className="admin-table-card-label">{h}</span>
                    <button type="button" className="admin-table-sort" aria-label={label || undefined} title={label || undefined}
                      onClick={() => changeSort(next ? { column: j, direction: next } : null)}>
                      <span>{h}</span><span className="admin-table-sort-arrows" aria-hidden="true" />
                    </button>
                  </> : h}
                </th>
              );
            })}
          </tr></thead>
          <tbody>
            {shown.length
              ? shown.map(({ row, index }, position) => <tr key={index}>
                <td className="admin-table-index" data-label="STT">{current * PAGE_SIZE + position + 1}</td>
                {row.map((cell, j) => <td key={j} className={[numeric(j), j === 0 && 'admin-table-primary'].filter(Boolean).join(' ') || undefined}
                  data-label={cards ? headers[j] : undefined}>{isSortCell(cell) ? cell.content : cell}</td>)}
              </tr>)
              : <tr><td colSpan={headers.length + 1} className="table-empty">{wanted ? 'Không có dòng nào khớp. Thử từ khóa khác.' : empty}</td></tr>}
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

export function ChartView({ label, headers, rows, children }: { label: string; headers: string[]; rows: ReactNode[][]; children: ReactNode }) {
  const [table, setTable] = useState(false);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const close = () => { setOpen(false); toggle.current?.focus(); };
  return <div className="admin-chart-view" data-chart-view={table ? 'table' : 'chart'}>
    <div ref={menu} className="admin-chart-options" onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); close(); } }}>
      <button ref={toggle} type="button" className="admin-chart-toggle" title="Tùy chọn biểu đồ"
        aria-label={`Tùy chọn biểu đồ ${label}`} aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen(value => !value)}>
        <Ellipsis aria-hidden="true" focusable="false" />
      </button>
      {open && <div id={menuId} className="admin-chart-menu">
        <button type="button" onClick={() => { setTable(value => !value); close(); }}>
          {table ? <Icon name="chart" /> : <Table2 aria-hidden="true" focusable="false" />}
          {table ? 'Xem biểu đồ' : 'Xem dưới dạng bảng'}
        </button>
      </div>}
    </div>
    {table ? <div className="admin-chart-data" tabIndex={0}>
      <table>
        <caption className="visually-hidden">{label}</caption>
        <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map((cells, row) => <tr key={row}>{cells.map((cell, index) => index === 0
          ? <th key={index} scope="row">{cell}</th> : <td key={index}>{cell}</td>)}</tr>)
          : <tr><td colSpan={headers.length}>Chưa có dữ liệu.</td></tr>}</tbody>
      </table>
    </div> : children}
  </div>;
}

/**
 * Rows of label, bar and value; the best value carries the accent, the rest stay quiet. Best is the largest, or the
 * smallest for a measure where less is better (`lowerIsBetter`, e.g. response time).
 */
export function BarChart({ items, label = 'Số liệu', percent = false, precision = 1, format, lowerIsBetter = false }: { items: { label: string; value: number; note?: string; muted?: boolean }[]; label?: string; percent?: boolean; precision?: number; format?: (value: number) => string; lowerIsBetter?: boolean }) {
  const max = Math.max(...items.map(i => i.value), 0.001);
  // A muted row (for instance a sample still too small to read) can never be the highlighted best.
  const counted = items.filter(i => !i.muted).map(i => i.value);
  const best = counted.length ? (lowerIsBetter ? Math.min(...counted) : Math.max(...counted)) : null;
  const valueText = format ?? ((value: number) => (percent ? value * 100 : Number(value)).toFixed(precision).replace('.', ',') + (percent ? '%' : ''));
  return (
    <ChartView label={label} headers={['Mục', 'Giá trị']} rows={items.map(item => [<>{item.label}{item.note && <small>{item.note}</small>}</>, valueText(item.value)])}>
    <div className="bar-chart">
      {items.map(i => (
        <div className={`bar-row${!i.muted && i.value === best ? ' is-top' : ''}${i.muted ? ' is-muted' : ''}`} key={i.label}>
          <span>{i.label}{i.note && <small className="bar-note">{i.note}</small>}</span>
          <div className="bar-track"><div className="bar-value" style={{ width: `${Math.max(0, i.value / max * 100)}%` }} /></div>
          <span>{valueText(i.value)}</span>
        </div>
      ))}
    </div>
    </ChartView>
  );
}

/**
 * One series over time as columns: total and best day above, first and last date below, the hovered day's value in the
 * header. The chart menu can show the same series as a table.
 */
// The value axis in short Vietnamese form ("1,2 Tr", "350 N").
const compactNumber = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (value: number) => compactNumber.format(value);

export function ChartBarGradient({ id }: { id: string }) {
  return <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" className="chart-bar-start" />
    <stop offset="100%" className="chart-bar-end" />
  </linearGradient>;
}

export function ColumnChart({ items: days, format, label }: { items: { day: string; value: number }[]; format: (value: number) => string; label: string }) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  if (!days.length) return null;
  const items = days.map(item => ({ ...item, label: formatDay(item.day) }));
  const max = Math.max(...items.map(i => i.value), 0.001);
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const best = items.reduce((a, b) => (b.value > a.value ? b : a));
  const shown = hover === null ? null : items[hover];
  return (
    <ChartView label={label} headers={['Ngày', label.split(' theo ngày')[0]]} rows={items.map(i => [i.label, format(i.value)])}>
    <figure className="column-chart">
      <div className="column-chart-summary" aria-live="polite">
        <div><span>Tổng {items.length} ngày</span><b>{format(total)}</b></div>
        <div><span>{shown ? shown.label : `Cao nhất · ${best.label}`}</span><b>{format(shown ? shown.value : best.value)}</b></div>
      </div>
      {/* The gradient follows the dashboard palette. The hovered day also shows in the summary above. */}
      <div className="column-chart-plot is-recharts" role="img" aria-label={`${label}: tổng ${format(total)}, cao nhất ${best.label} với ${format(best.value)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={items} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%"
            onMouseMove={state => setHover(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex))} onMouseLeave={() => setHover(null)}>
            <defs><ChartBarGradient id={gradient} /></defs>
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
                return <rect className={cls} fill={`url(#${gradient})`} x={bar.x} y={(bar.y ?? 0) + (bar.height ?? 0) - height} width={bar.width} height={height} rx={3} />;
              }} />
          </RBarChart>
        </ResponsiveContainer>
      </div>
    </figure>
    </ChartView>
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
  useBreadcrumbTab('panel', shown && window.location.hash === '#' + shown.id ? shown.label : undefined);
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
