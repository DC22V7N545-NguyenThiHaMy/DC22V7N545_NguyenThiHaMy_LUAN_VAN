import type { WalletVoucher } from '../types';

export const money = (n: number | null | undefined) => new Intl.NumberFormat('vi-VN').format(n || 0) + '₫';

/** What a voucher gives, in one line: "Giảm 10% · tối đa 100.000₫", "Giảm 50.000₫", "Miễn phí vận chuyển · tối đa 30.000₫".
 *  Shared by the voucher wallet (Tài khoản) and the codes offered at checkout. */
export function voucherOffer(v: WalletVoucher) {
  if (v.kind === 'shipping') return `Miễn phí vận chuyển · tối đa ${money(v.value)}`;
  if (v.kind === 'percent') return `Giảm ${v.value}%${v.max_discount ? ` · tối đa ${money(v.max_discount)}` : ''}`;
  return `Giảm ${money(v.value)}`;
}

// The API returns naive UTC timestamps; add the Z so they are not read as local time.
export const formatDate = (value: string) => new Date(value.endsWith('Z') ? value : value + 'Z').toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export const formatTime = (value: string) => new Date(value.endsWith('Z') ? value : value + 'Z').toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
/** The Việt Nam calendar day (yyyy-mm-dd) of a stored UTC time, as the reports count days (plan 2026-12-02-report-days-in-vietnam-time). */
export const localDay = (value: string) => new Date(value.endsWith('Z') ? value : value + 'Z').toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export const num = (n: number | null | undefined) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n || 0);
/** A ratio (0.902) as a Vietnamese percentage, decimal comma: "90,2%", so it never reads like a thousands dot ("1.224"). */
export const percent = (ratio: number, digits = 1) => `${(ratio * 100).toFixed(digits).replace('.', ',')}%`;
/** A plain decimal with a comma ("0,75"); with `digits`, a fixed number of them ("0,383"). */
export const decimal = (value: number, digits?: number) => (digits === undefined ? String(value) : value.toFixed(digits)).replace('.', ',');

/** 2026-09-24 -> 24/09/2026 (the dashboard returns ISO dates). */
export const formatDay = (iso: string) => iso.split('-').reverse().join('/');

export const orderCode = (id: number) => 'HYMA' + String(id).padStart(5, '0');
/** A design's SKU, as on its product page and in the admin header search: HYMA-00012 for product 12. */
export const productSku = (id: number) => 'HYMA-' + String(id).padStart(5, '0');
/** How an order is paid, in the words of the orders page and the order confirmation. */
export const PAYMENT_LABEL: Record<string, string> = { cod: 'Thanh toán khi nhận hàng', vietqr: 'Chuyển khoản VietQR', payos: 'payOS' };

export const colorHex: Record<string, string> = {'Đỏ rượu':'#823944','Đỏ':'#b5493d','Trắng':'#eeede6','Xanh':'#71828f','Kem':'#e2d9ba','Vàng':'#d8b747','Be':'#c7b8a0','Đen':'#1c1c1c','Nâu':'#a67655','Hồng':'#d8a7af','Bạc':'#b5b8ba','Xám than':'#505252','Xanh dương':'#668aa9','Xám':'#a0a4a3','Vàng ánh kim':'#c1a361','Tím':'#9581ae','Xanh navy':'#333d60','Hồng tím':'#b577a1','Xanh lá':'#82966d','Xanh bạc hà':'#8cc7bb','Đồng':'#b3825c','Xám thép':'#78858a','Khaki':'#a4a07c','Đa sắc':'conic-gradient(#b5493d, #d8b747, #82966d, #668aa9, #9581ae, #b5493d)','Cam':'#cc8a54',
  // 28/11/2026 (owner): shades the product photos show that the list lacked.
  'Xanh ngọc':'#3aa6a0','Xanh rêu':'#5f6b45','Xanh da trời':'#9cc3df','Xanh cốm':'#a9bf5a','Vàng mù tạt':'#c49a2c','Nâu bò':'#b0814f','Nâu socola':'#4f3326','Hồng đào':'#eaa98f','Hồng phấn':'#efc7cf','Hồng đất':'#b97b6e','Đỏ gạch':'#a9523f','Đỏ cam':'#d65a37','Tím nhạt':'#c3b3dc','Tím than':'#3e3556','Tím mận':'#6d3459','Xám nâu':'#8a7f75',
  // Houndstooth / check in black and white (owner, 28/11/2026): drawn half black, half white, not as one grey.
  'Đen trắng':'linear-gradient(135deg, #1c1c1c 50%, #eeede6 50%)'};
// The colours offered when choosing (admin form, filters, profile). "Xanh" alone is ambiguous in Vietnamese (blue or
// green): products now say Xanh dương, Xanh lá or Xanh navy; the key above only keeps older data drawn (owner, 25/11/2026).
// The swatch of "Đen" was a dark grey too close to "Xám than"; "Đa sắc" (multicolour) is a colour wheel, not one colour.
export const COLOR_CHOICES = Object.keys(colorHex).filter(name => name !== 'Xanh');

// Women's fashion only (owner, 25/11/2026): clothes are 'Nữ', shoes, bags and accessories 'Phụ kiện'. Men's and unisex
// pieces were switched off, so the "who is it for" choice became "what kind of piece", shown with these labels.
type Priced = { price: number; original_price?: number | null; current_price?: number };
/** What a shopper pays now: after a running sale program (plan 2026-12-05-admin-l3-sales-campaigns), else the shop price. */
export const priceNow = (p: Priced) => p.current_price ?? p.price;
/** The struck-through price: the original price when it is above the shop price, else the shop price during a sale program; null when nothing is off. */
export const wasPrice = (p: Priced) => {
  const was = p.original_price && p.original_price > p.price ? p.original_price : p.price;
  return was > priceNow(p) ? was : null;
};
/** `price` less `percent`, rounded down to 1.000đ: the server's rule (services/pricing.discounted), for the admin's preview only. */
export const saleDiscounted = (price: number, percent: number) => Math.max(Math.floor(Math.floor(price * (100 - percent) / 100) / 1000) * 1000, Math.min(price, 1000));
/** Percent off, 0 when there is no real sale (no original price above the price and no running sale program). */
export const saleOff = (p: Priced) => {
  const was = wasPrice(p);
  return was ? Math.round((1 - priceNow(p) / was) * 100) : 0;
};

export const GENDERS = ['Nữ', 'Phụ kiện'];
const GENDER_LABELS: Record<string, string> = { 'Nữ': 'Quần áo', 'Phụ kiện': 'Giày, túi & phụ kiện' };
export const genderLabel = (gender: string) => GENDER_LABELS[gender] ?? gender;

export type CategoryGroup = 'top' | 'bottom' | 'skirt' | 'dress' | 'outer' | 'set' | 'shoes' | 'accessory';
// The kind of garment a category holds, from its name: the same rules as category_group in app/repositories/catalog.py,
// so the owner's categories (Áo thun, Quần jeans, Chân váy ngắn, Váy ngắn…) and the original ones are read alike.
const CATEGORY_GROUPS: [CategoryGroup, string[]][] = [
  ['shoes', ['giày', 'dép', 'sandal', 'bốt', 'boots']],
  ['accessory', ['túi', 'balo', 'ba lô', 'phụ kiện', 'mũ', 'nón', 'kính', 'thắt lưng', 'trang sức', 'ví', 'khăn', 'tất', 'đồng hồ']],
  ['skirt', ['chân váy']],
  ['bottom', ['quần']],
  ['outer', ['áo khoác', 'áo blazer', 'blazer', 'áo vest', 'áo măng tô']],
  ['set', ['bộ', 'set', 'jumpsuit']],
  ['dress', ['đầm', 'váy', 'áo dài']],
  ['top', ['áo', 'sơ mi', 'blouse']],
];
export const categoryGroup = (name: string | null | undefined): CategoryGroup | null => {
  const clean = (name || '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  return CATEGORY_GROUPS.find(([, starts]) => starts.some(start => clean.startsWith(start)))?.[0] ?? null;
};

const CATALOG_COLUMNS: [title: string, groups: CategoryGroup[], href: string][] = [
  ['Áo', ['top', 'outer'], '/san-pham?group=top,outer'],
  ['Quần', ['bottom'], '/san-pham?group=bottom'],
  ['Đầm & váy', ['dress', 'skirt', 'set'], '/san-pham?group=dress,skirt,set'],
  ['Giày, túi & phụ kiện', ['shoes', 'accessory'], `/san-pham?gender=${encodeURIComponent('Phụ kiện')}`],
];

/** The storefront's display groups and their order, independent of the saved category hierarchy. */
export function catalogCategoryColumns<T extends { name: string }>(categories: T[]) {
  return CATALOG_COLUMNS.map(([title, groups, href]) => ({
    title, href,
    items: groups.flatMap(group => categories.filter(c => categoryGroup(c.name) === group)),
  })).filter(col => col.items.length);
}
/**
 * Categories in tree order (plan 2026-12-05-admin-l2-categories-collections): each top-level one, then its children,
 * keeping the list's order. Two levels only; a child whose parent is not in the list is shown at the top level.
 */
export function categoryTree<T extends { id: number; parent_id?: number | null }>(list: T[]): { item: T; depth: 0 | 1 }[] {
  const ids = new Set(list.map(c => c.id));
  const top = list.filter(c => !c.parent_id || !ids.has(c.parent_id));
  return top.flatMap(c => [{ item: c, depth: 0 as const }, ...list.filter(x => x.parent_id === c.id).map(x => ({ item: x, depth: 1 as const }))]);
}
/** Catalogue page titles for whole groups (`/san-pham?group=…`). */
export const GROUP_PAGES: [group: string, label: string][] = [
  ['top,outer', 'Tất cả áo'],
  ['bottom', 'Tất cả quần'],
  ['dress,skirt,set', 'Tất cả đầm & váy'],
  ['dress', 'Tất cả đầm'],  // the home page's ĐẦM window (09/12/2026)
  ['accessory', 'Túi & phụ kiện'],
];
/** Small linking words that take the italic serif in a catalogue title, as "by" in "Shop *by* Category". */
const TITLE_LINKS = new Set(['&', 'cho', 'của', 'mọi', 'cả', 'đang', 'mùa', 'nhiều', 'làm', 'quanh', 'theo', 'và', 'từ', 'ở']);
/**
 * A catalogue title as the owner's "Shop *by* Category" sample (26/11/2026): mono words around one italic serif word.
 * The italic one is the first linking word after the first word ("Túi *&* phụ kiện", "Kết quả *cho* “…”", "Tất *cả* áo"),
 * else the second word ("Áo *thun*"). One word has no italic.
 */
export const titleParts = (title: string): [before: string, italic: string, after: string] => {
  const words = title.split(' ');
  if (words.length < 2) return [title, '', ''];
  let at = words.findIndex((word, i) => i > 0 && TITLE_LINKS.has(word.toLowerCase()));
  if (at < 0) at = 1;
  return [words.slice(0, at).join(' '), words[at], words.slice(at + 1).join(' ')];
};
export const groupPageLabel = (group: string) => GROUP_PAGES.find(([g]) => g === group)?.[1];
// 25/11/2026: + Đường phố (streetwear: graphic tees, baggy denim, camo) and Cổ điển (vintage / retro), which the catalog
// needed; "Năng động" stays for sporty, casual pieces.
export const STYLES = ['Nữ tính', 'Thanh lịch', 'Tối giản', 'Năng động', 'Đường phố', 'Cổ điển'];
/** Product seasons, same values and order as app/services/seasons.py; 'Quanh năm' is the all-year value. */
export const SEASONS = ['Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm'];
export const seasonLabel = (season: string) => (season === 'Quanh năm' ? season : 'Mùa ' + season);
/** Common Vietnamese family names (only ones rarely used as given names), to tell "Nguyễn Văn An" from "Linh Nguyễn". */
const FAMILY_NAMES = new Set(['nguyễn', 'trần', 'lê', 'phạm', 'hoàng', 'huỳnh', 'phan', 'vũ', 'võ', 'đặng', 'bùi', 'đỗ', 'hồ', 'ngô', 'dương', 'lý', 'đinh', 'trương', 'trịnh', 'đoàn', 'lưu', 'tạ', 'quách', 'kiều']);
/**
 * The name to greet someone by, or '' when there is none worth using (callers then say "bạn"):
 * admin accounts ("Quản trị HỲ.MA" is a role, not a name) and generated names with digits ("Khách mô phỏng 01").
 * Vietnamese order "Nguyễn Văn An" → "An"; "Linh Nguyễn" → "Linh"; any other two-word name is kept whole.
 */
export const callName = (user: { full_name: string; role?: string } | null | undefined) => {
  if (!user || user.role === 'admin') return '';
  const words = user.full_name.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (!words.length || words.some(w => /\d/.test(w))) return '';
  if (words.length === 1) return words[0];
  const family = (w: string) => FAMILY_NAMES.has(w.toLocaleLowerCase('vi'));
  if (family(words[0])) return words[words.length - 1];
  if (family(words[words.length - 1])) return words[0];
  return words.length === 2 ? words.join(' ') : words[words.length - 1];
};

export const motionAllowed = () =>!window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Pages where people decide or pay: cart, checkout, account and sign-in, orders, notifications and the admin.
 * Document §12: loading, toast and focus feedback only there; no tilt, 3D, parallax or page opening/veil, and no WebGL loaded.
 */
export const calmRoute = (pathname = typeof location === 'undefined' ? '/' : location.pathname) =>
  /^\/(gio-hang|thanh-toan|tai-khoan|don-hang|doi-tra|diem-thuong|thong-bao|quan-tri)(\/|$)/.test(pathname);
