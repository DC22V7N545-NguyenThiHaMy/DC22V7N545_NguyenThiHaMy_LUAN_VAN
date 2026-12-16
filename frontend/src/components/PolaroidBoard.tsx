import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { api } from '../api/api';
import { useApp } from '../context';
import { categoryGroup, money, motionAllowed, priceNow, saleOff, SEASONS, seasonLabel, STYLES, wasPrice } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePhone } from '../hooks/usePhone';
import type { Product, ProductPage } from '../types';
import { lineTitle } from './ClothesLine';
import { A } from './common';

/**
 * "Tất cả áo" opens on a table of instant photos (owner's sample, 28/11/2026): the newest designs printed as polaroids in
 * cream or black frames, dropped at an angle and overlapping, with a few words lying between them. Every photo is a link
 * to its design; "xem hết" scrolls to the grid below and "xáo ảnh khác" deals another set from the newest 24.
 *
 * Places are in % of the table (x, w of its width, y of its height); `r` is the tilt in degrees. `pic` picks which of the
 * design's photos is printed (its main photo, the second one, or the last, usually a close-up) so the table mixes model
 * shots, flat lays and details. Styles: .polaroid-board in editorial.css.
 */
interface Slot { x: number; y: number; w: number; r: number; dark?: boolean; shape: 'tall' | 'square' | 'wide'; pic: 'main' | 'second' | 'last' }
interface Spot { x: number; y: number; r: number; size: 's' | 'm' | 'l' }
interface Numbers { total: number; kinds: number }
/** The words that change from one page to the next: how the kinds are counted, the call to pick one, what it shows, and
 *  the big word in the middle (`lead`, by default from the order: "vừa về" for the newest). */
interface Copy { kinds: (n: Numbers) => string; pick: string; noun: string; lead?: string; studio?: string }
type BoardSort = 'newest' | 'bestselling' | 'popular' | 'discount';
/** What one table shows: the products it deals from (`filter`, an API query), its words, its order. `sale`: the offers
 *  page, whose photos wear a red "−%" stamp and their price, and whose big word is the deepest cut on the table. */
export interface BoardSpec { filter: string; copy: Copy; sort: BoardSort; group?: string; sale?: boolean }
const SORTS: Record<BoardSort, { meta: string; lead: string; aria: string }> = {
  discount: { meta: 'giảm nhiều nhất trước', lead: 'giá đẹp', aria: 'giảm nhiều nhất' },
  newest: { meta: 'mới nhất trước', lead: 'vừa về', aria: 'mới nhất' },
  bestselling: { meta: 'bán chạy trước', lead: 'bán chạy', aria: 'bán chạy nhất' },
  popular: { meta: 'yêu thích trước', lead: 'yêu thích', aria: 'được yêu thích nhất' },
};

/** Group pages (format.ts GROUP_PAGES) that open on the table (owner, 28/11/2026: tops first, then the other three). */
// The count goes on two lines ("5 kiểu" / "đầm váy"): the gap left of the big photo is about nine letters wide.
const COPY: Record<string, Copy> = {
  'top,outer': { kinds: n => `${n.kinds} kiểu\náo`, pick: 'chọn một chiếc', noun: 'áo' },
  'bottom': { kinds: n => `${n.kinds} kiểu\nquần`, pick: 'chọn một chiếc', noun: 'quần' },
  'dress,skirt,set': { kinds: n => `${n.kinds} kiểu\nđầm váy`, pick: 'chọn một chiếc', noun: 'đầm, váy và set' },
  // The home page's ĐẦM window (09/12/2026); the table came to every page without a clothesline the same day (owner).
  'dress': { kinds: n => `${n.total} mẫu\nđầm`, pick: 'chọn một chiếc', noun: 'đầm' },
  // Clips, rings and sunglasses are "món", not "chiếc"; the count of pieces says more here than the two categories.
  'accessory': { kinds: n => `${n.total} món`, pick: 'chọn một món', noun: 'túi và phụ kiện' },
};
/** Two clothing categories open on the same table instead of their clothesline (owner, 06/12/2026: "Đầm dự tiệc" and
 *  "Set đồ & Áo dài" like "Tất cả áo"). Keyed by the category's name, so its id does not matter. The count is of designs. */
const CATEGORY_COPY: Record<string, Copy> = {
  'Đầm dự tiệc': { kinds: n => `${n.total} mẫu\nđầm tiệc`, pick: 'chọn một chiếc', noun: 'đầm dự tiệc' },
  'Set đồ & Áo dài': { kinds: n => `${n.total} bộ set\n& áo dài`, pick: 'chọn một bộ', noun: 'set đồ và áo dài' },
};
export const hasCategoryBoard = (name: string) => name in CATEGORY_COPY;

/** Since 09/12/2026 (owner: "thiết kế phần trong ảnh của trang tất cả áo cho tất cả các trang còn lại trang nào ko có dây
 *  treo sản phẩm") every catalogue page that has no clothesline opens on the table too: the whole catalogue and its
 *  orders, offers, seasons, styles, genders, and the categories without a wire (shoes, bags, accessories). Not a search:
 *  its results are the answer, not a window to browse. The table deals from what makes the page (its category, group,
 *  season, style, gender, offers), not from the filters picked in the column, so it does not reshuffle at every click. */
const PAGE_KEYS = ['group', 'gender', 'season', 'style', 'sale', 'brand'];
const ACCESSORY = new Set(['Phụ kiện', 'Túi']);
// The count's second line sits in a gap about nine letters wide; a longer name says "thiết kế" instead.
const shortNoun = (name: string) => (name.length <= 9 ? name.toLowerCase() : 'thiết kế');

/** The table of a category with no clothesline, or whose wire has too few hangers to be drawn. */
export function categoryBoard(category: { id: number; name: string }): BoardSpec {
  const copy = CATEGORY_COPY[category.name] ?? {
    kinds: (n: Numbers) => `${n.total} mẫu\n${shortNoun(category.name)}`, noun: category.name.toLowerCase(),
    pick: category.name === 'Giày' ? 'chọn một đôi' : ACCESSORY.has(category.name) ? 'chọn một món' : 'chọn một chiếc',
  };
  return { filter: `category=${category.id}`, copy, sort: 'newest' };
}

/** The table at the top of a catalogue page, or null when the page has none (a search, the season chooser, a clothesline). */
export function boardFor(params: URLSearchParams, category?: { id: number; name: string }): BoardSpec | null {
  if (params.get('q')) return null;
  if (category) return hasCategoryBoard(category.name) || !lineTitle(category.name) ? categoryBoard(category) : null;
  const group = params.get('group') || '';
  if (group in COPY) return { filter: `group=${encodeURIComponent(group)}`, copy: COPY[group], sort: 'newest', group };
  const browse = params.get('browse');
  if ((browse === 'season' || browse === 'style') && !params.get(browse)) return null;  // BrowsePolaroidBoard
  const sale = params.get('sale') === 'true';
  // The offers page deals its deepest cuts first (owner, 09/12/2026: "sửa lại trang sale"), as its grid does by default.
  const sort: BoardSort = params.get('sort') === 'bestselling' || params.get('sort') === 'popular' ? params.get('sort') as BoardSort : sale ? 'discount' : 'newest';
  const filter = new URLSearchParams(PAGE_KEYS.flatMap(key => (params.get(key) ? [[key, params.get(key)!]] : [])));
  const gender = params.get('gender') || '';
  return {
    filter: filter.toString(), sort, sale,
    copy: sale
      ? { kinds: n => `${n.total} món\nđang giảm`, pick: 'chọn một món', noun: 'đang giảm giá', studio: 'hỳ.ma sale' }
      : { kinds: n => `${n.total}\nthiết kế`, pick: gender === 'Phụ kiện' ? 'chọn một món' : 'chọn một chiếc', noun: '' },
  };
}

const WIDE_SLOTS: Slot[] = [
  { x: 3.5, y: 26, w: 9, r: -4, shape: 'square', pic: 'second' },
  { x: 17, y: 3, w: 17.5, r: -12, shape: 'tall', pic: 'last' },
  { x: 14.5, y: 52, w: 12.5, r: -9, dark: true, shape: 'square', pic: 'second' },
  { x: 31.5, y: 41, w: 17, r: 3, dark: true, shape: 'tall', pic: 'main' },
  { x: 42.5, y: 19, w: 14, r: 2, shape: 'tall', pic: 'main' },
  { x: 51.5, y: 28, w: 21, r: -3, shape: 'wide', pic: 'second' },
  { x: 59.5, y: 4, w: 12, r: 15, dark: true, shape: 'square', pic: 'main' },
  { x: 71, y: 25, w: 9, r: -6, shape: 'tall', pic: 'main' },
  { x: 68.5, y: 58, w: 10.5, r: -3, dark: true, shape: 'square', pic: 'second' },
  { x: 83.5, y: 29, w: 9.5, r: 8, shape: 'square', pic: 'last' },
];
// The words sit in the gaps the photos leave (checked on a 1440px screenshot), so each stays readable. In order: the
// count, the big word, the studio, the call to pick one.
const WIDE_WORDS: Spot[] = [
  { x: 1.5, y: 9, r: -7, size: 'm' },
  { x: 39, y: 4, r: -3, size: 'l' },
  { x: 75, y: 8, r: -4, size: 'm' },
  { x: 49.5, y: 80, r: -5, size: 'm' },
];
const PHONE_SLOTS: Slot[] = [
  { x: 5, y: 9, w: 39, r: -8, shape: 'tall', pic: 'main' },
  { x: 47, y: 4, w: 31, r: 9, dark: true, shape: 'square', pic: 'second' },
  { x: 69, y: 30, w: 26, r: -5, shape: 'square', pic: 'last' },
  { x: 40, y: 38, w: 36, r: 3, shape: 'wide', pic: 'second' },
  { x: 5, y: 58, w: 31, r: 6, dark: true, shape: 'square', pic: 'main' },
  { x: 48, y: 62, w: 34, r: -4, dark: true, shape: 'tall', pic: 'main' },
];
// A phone has no gap wide enough for more than one word; the count is in the line above the table. The page title above
// already says "Tất cả áo", so the table says what it shows: the newest designs.
const PHONE_WORDS: Spot[] = [
  { x: 8, y: 2, r: -6, size: 'm' },
];

const frameStyle = ({ x, y, w, r }: Slot, index: number) => ({
  '--x': x + '%', '--y': y + '%', '--w': w + '%', '--r': r + 'deg', '--i': index,
} as CSSProperties);

const scrollToCatalog = () => document.getElementById('catalog-results')?.scrollIntoView({
  behavior: motionAllowed() ? 'smooth' : 'auto', block: 'start',
});

const photo = (p: Product, pic: Slot['pic']) => {
  const list = p.images?.length ? p.images : [p.thumbnail];
  return pic === 'second' ? list[1] ?? list[0] : pic === 'last' ? list[list.length - 1] : p.thumbnail;
};

/** `count` designs: the first ones as they come (newest first), or a fresh random draw after a shuffle. */
function deal(items: Product[], count: number, round: number) {
  if (!round) return items.slice(0, count);
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, count);
}

/** One photo on the table: where it lies (`slot`), how high in the pile (`layer`: 0 at the bottom, also the order it drops
 *  in), where it leads, what is written on it. */
interface Frame { key: string | number; slot: Slot; layer: number; href: string; label: string; src: string; caption: string; stamp?: string; sub?: ReactNode }

/** The table itself, shared by the design tables and the season one so they look alike: the line above (`order`, `total`),
 *  the words in the gaps (in the order of WIDE_WORDS / PHONE_WORDS), the photos, and the line below. */
function PolaroidTable({ label, order, total, words, frames, phone, round, onShuffle }: {
  label: string; order: string; total: number; words: string[]; frames: Frame[]; phone: boolean; round: number; onShuffle: () => void;
}) {
  const spots = phone ? PHONE_WORDS : WIDE_WORDS;
  return (
    <section className="polaroid-board" aria-label={label}>
      <div className="polaroid-meta" aria-hidden="true">
        <span>hỳ.ma</span><span>{order}</span><span>{total} thiết kế</span><span>2026</span>
      </div>
      <div className="polaroid-table" key={round}>
        {spots.map((spot, i) => words[i] ? (
          <span key={i} className={`polaroid-word is-${spot.size}`} aria-hidden="true"
            style={{ '--x': spot.x + '%', '--y': spot.y + '%', '--r': spot.r + 'deg' } as CSSProperties}>{words[i]}</span>
        ) : null)}
        {frames.map(frame => (
          <A key={frame.key} href={frame.href} className={`polaroid is-${frame.slot.shape}${frame.slot.dark ? ' is-dark' : ''}`}
            style={frameStyle(frame.slot, frame.layer)} aria-label={frame.label}>
            <span className="polaroid-photo"><img src={frame.src} alt="" loading="lazy" decoding="async" /></span>
            {frame.stamp && <span className="polaroid-off" aria-hidden="true">{frame.stamp}</span>}
            {/* A design's Vietnamese name (01/12/2026: no English half) or a season; a long one ends in "…". */}
            <span className="polaroid-caption">{frame.caption}</span>
            {frame.sub && <span className="polaroid-sub" aria-hidden="true">{frame.sub}</span>}
          </A>
        ))}
      </div>
      <div className="polaroid-meta is-foot">
        <button type="button" onClick={scrollToCatalog}>xem hết</button>
        <span aria-hidden="true">{frames.length} / {total}</span>
        <button type="button" onClick={onShuffle}>xáo ảnh khác</button>
      </div>
    </section>
  );
}

/** The table described by `spec` (boardFor / categoryBoard). */
export function PolaroidBoard({ spec }: { spec: BoardSpec }) {
  const { categories } = useApp();
  const phone = usePhone();
  const [round, setRound] = useState(0);
  const { filter, copy, sort, group = '', sale = false } = spec;
  const query = `${filter ? filter + '&' : ''}sort=${sort}&limit=24`;
  const { data } = useAsync(() => api<ProductPage>(`/products?${query}`), [query]);
  const slots = phone ? PHONE_SLOTS : WIDE_SLOTS;
  // Dealt again only when the data, the shuffle button or the screen width changes, so re-renders keep the same photos.
  const hand = useMemo(() => (data ? deal(data.items, slots.length, round) : []), [data, round, slots.length]);
  if (!data || data.items.length < slots.length) return null;

  // The offers page names its deepest cut ("giảm đến 45%"); the table is dealt from the deepest 24, so it is among them.
  const deepest = sale ? Math.max(0, ...data.items.map(saleOff)) : 0;
  const lead = deepest ? `giảm đến\n${deepest}%` : copy.lead ?? SORTS[sort].lead;
  const kinds = new Set(group.split(','));
  const numbers: Numbers = { total: data.total, kinds: categories.filter(c => kinds.has(categoryGroup(c.name) ?? '') && c.count !== 0).length };
  const frames = hand.map((p, i): Frame => {
    const off = sale ? saleOff(p) : 0;
    return {
      key: p.id, slot: slots[i], layer: i, href: `/san-pham/${p.id}`, src: photo(p, slots[i].pic), caption: p.name,
      label: `${p.name}, ${money(priceNow(p))}${off ? `, giảm ${off}%` : ''}`,
      stamp: off ? `−${off}%` : undefined, sub: off ? <>{money(priceNow(p))} <s>{money(wasPrice(p)!)}</s></> : undefined,
    };
  });
  return <PolaroidTable label={`Những thiết kế ${copy.noun ? copy.noun + ' ' : ''}${SORTS[sort].aria}, bày như ảnh chụp lấy liền`}
    order={SORTS[sort].meta} total={data.total} frames={frames} phone={phone} round={round} onShuffle={() => setRound(r => r + 1)}
    words={phone ? [lead] : [copy.kinds(numbers), lead, copy.studio ?? 'hỳ.ma studio', copy.pick]} />;
}

/**
 * The "Tất cả …" pages of a browse field (owner, 09/12/2026): first "Tất cả các mùa" ("mở đầu bằng bảng ảnh polaroid giống
 * trang Tất cả áo nhưng lấy các danh mục theo mùa làm chính thể hiện lên ảnh"), then "Tất cả phong cách" the same way
 * ("làm tương tự cho trang phong cách"). The same table as "Tất cả áo", but every photo stands for a value of the field:
 * printed from its own newest designs, captioned with it, leading to its page; the first frame of each value also carries
 * its count, and "xáo ảnh khác" draws other designs of each value.
 *
 * Seasons: the season the shop is in takes the biggest frame (Dec–Feb winter, Mar–May spring, Jun–Aug summer, Sep–Nov
 * autumn), then the seasons after it, then "Quanh năm" (the all-year designs). Styles: the one with most designs first.
 */
export function seasonsFrom(month: number) {
  const cycle = SEASONS.filter(season => season !== 'Quanh năm');
  const now = Math.floor(((month + 10) % 12) / 3);
  return [...cycle.map((_, k) => cycle[(now + k) % cycle.length]), 'Quanh năm'];
}
/** The values in the order they take the frames: as given, or the one with most designs first (a tie keeps the given order). */
export function rankValues<T extends { total: number }>(values: T[], byCount: boolean) {
  return byCount ? [...values].sort((a, b) => b.total - a.total) : values;
}

// For each slot of the layout: the value (by rank, 0 takes the biggest frame) and which of its two photos it prints
// (0: the first, with the count; 1: the second, on a small frame far from the first).
type Layout = [rank: number, photo: 0 | 1][];
// Five seasons on ten frames: each twice. A phone has six frames, so the season the shop is in shows twice there.
const SEASON_WIDE: Layout = [[4, 1], [0, 0], [1, 1], [3, 0], [1, 0], [2, 0], [3, 1], [4, 0], [0, 1], [2, 1]];
const SEASON_PHONE: Layout = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1]];
// Six styles on ten frames: each once on the bigger frames, the four with most designs a second time on the small ones.
const STYLE_WIDE: Layout = [[1, 1], [0, 0], [4, 0], [2, 0], [3, 0], [1, 0], [5, 0], [2, 1], [3, 1], [0, 1]];
const STYLE_PHONE: Layout = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]];
// How high each slot lies in the pile. On a design table a later slot lies higher; here the caption is the point, so a few
// frames are lifted over the neighbour that hid it (checked from 360 to 1920px): on a wide screen the big frame over the
// two below it, and the small tall one over the square under it (a tablet wraps its words on two lines); on a phone the
// small square over the wide frame, and the wide one over the frame under it.
const WIDE_LAYERS = [0, 3, 2, 1, 4, 5, 6, 8, 7, 9];
const PHONE_LAYERS = [0, 1, 4, 3, 5, 2];
// Read once when the shop loads: a page left open across a season's first day keeps the old order until the next visit.
const SHOP_SEASONS = seasonsFrom(new Date().getMonth());

type BrowseField = 'season' | 'style';
interface Chooser {
  values: string[]; byCount: boolean; caption: (value: string) => string; wide: Layout; phone: Layout;
  label: string; order: string; words: (kinds: number) => string[]; phoneWord: string;
}
const CHOOSERS: Record<BrowseField, Chooser> = {
  season: {
    values: SHOP_SEASONS, byCount: false, caption: seasonLabel, wide: SEASON_WIDE, phone: SEASON_PHONE,
    label: 'Tủ đồ theo mùa, bày như ảnh chụp lấy liền: chọn một mùa', order: 'mới nhất mỗi mùa',
    words: n => [`${n} tủ đồ\ntheo mùa`, 'xuân hạ\nthu đông', 'hỳ.ma studio', 'chọn một mùa'], phoneWord: 'chọn một mùa',
  },
  // "Gu" is the shop's word for a style (the filter column's "Gu của bạn"); the big words are the first half of its motto.
  style: {
    values: STYLES, byCount: true, caption: style => style, wide: STYLE_WIDE, phone: STYLE_PHONE,
    label: 'Tủ đồ theo phong cách, bày như ảnh chụp lấy liền: chọn một gu', order: 'mới nhất mỗi phong cách',
    words: n => [`${n} gu\nđể chọn`, 'mặc điều\nbạn yêu', 'hỳ.ma studio', 'chọn một gu'], phoneWord: 'chọn một gu',
  },
};

/** The table of "Tất cả các mùa" (`field` season) or "Tất cả phong cách" (`field` style). */
export function BrowsePolaroidBoard({ field, search }: { field: BrowseField; search: string }) {
  const chooser = CHOOSERS[field];
  const phone = usePhone();
  const [round, setRound] = useState(0);
  const { data } = useAsync(() => Promise.all(chooser.values.map(value =>
    api<ProductPage>(`/products?${field}=${encodeURIComponent(value)}&sort=newest&limit=12`)
      .then(page => ({ value, total: page.total, items: page.items })))), [field]);
  const ranked = useMemo(() => (data ? rankValues(data, chooser.byCount) : []), [data, chooser]);
  // Two designs per value, dealt again only on a shuffle (or new data), as on the design tables.
  const hands = useMemo(() => ranked.map(value => deal(value.items, 2, round)), [ranked, round]);
  if (!data) return null;

  const total = ranked.reduce((sum, value) => sum + value.total, 0);
  const slots = phone ? PHONE_SLOTS : WIDE_SLOTS;
  const layers = phone ? PHONE_LAYERS : WIDE_LAYERS;
  const frames = (phone ? chooser.phone : chooser.wide).flatMap(([rank, which], index): Frame[] => {
    const value = ranked[rank];
    const design = hands[rank]?.[which] ?? hands[rank]?.[0];
    if (!value || !design) return [];  // a value with no design yet is left off the table
    const slot = slots[index];
    const params = new URLSearchParams(search);
    params.set(field, value.value);
    params.delete('page');
    const name = chooser.caption(value.value);
    const count = `${value.total} thiết kế`;
    return [{
      key: `${value.value}-${which}-${design.id}`, slot, layer: layers[index], href: `/san-pham?${params}`, caption: name,
      // The first frame prints a model shot (a flat lay on the wide one, which would crop a person); the second a flat lay.
      src: photo(design, which === 0 && slot.shape !== 'wide' ? 'main' : 'second'),
      label: `${name}, ${count}`, sub: which === 0 ? count : undefined,
    }];
  });
  if (!frames.length) return null;
  const kinds = ranked.filter(value => value.total > 0).length;
  return <PolaroidTable label={chooser.label} order={chooser.order} total={total} frames={frames} phone={phone} round={round}
    onShuffle={() => setRound(r => r + 1)} words={phone ? [chooser.phoneWord] : chooser.words(kinds)} />;
}
