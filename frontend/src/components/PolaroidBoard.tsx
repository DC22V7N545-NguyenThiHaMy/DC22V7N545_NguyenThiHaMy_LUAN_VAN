import { useMemo, useState, type CSSProperties } from 'react';
import { api } from '../api';
import { useApp } from '../context';
import { categoryGroup, money, motionAllowed, priceNow, seasonLabel } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePhone } from '../hooks/usePhone';
import type { Product, ProductPage } from '../types';
import { A } from './common';
import { Img } from './Img';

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
interface Word { x: number; y: number; r: number; size: 's' | 'm' | 'l'; text: (n: Numbers, copy: Copy) => string }
interface Numbers { total: number; kinds: number }
/** The words that change from one group page to the next: how the kinds are counted, the call to pick one, what it shows. */
interface Copy { kinds: (n: Numbers) => string; pick: string; noun: string }

/** Group pages (format.ts GROUP_PAGES) that open on the table (owner, 28/11/2026: tops first, then the other three). */
// The count goes on two lines ("5 kiểu" / "đầm váy"): the gap left of the big photo is about nine letters wide.
const COPY: Record<string, Copy> = {
  'top,outer': { kinds: n => `${n.kinds} kiểu\náo`, pick: 'chọn một chiếc', noun: 'áo' },
  'bottom': { kinds: n => `${n.kinds} kiểu\nquần`, pick: 'chọn một chiếc', noun: 'quần' },
  'dress,skirt,set': { kinds: n => `${n.kinds} kiểu\nđầm váy`, pick: 'chọn một chiếc', noun: 'đầm, váy và set' },
  // Clips, rings and sunglasses are "món", not "chiếc"; the count of pieces says more here than the two categories.
  'accessory': { kinds: n => `${n.total} món`, pick: 'chọn một món', noun: 'túi và phụ kiện' },
};
export const hasPolaroidBoard = (group: string) => group in COPY;
/** Two clothing categories open on the same table instead of their clothesline (owner, 06/12/2026: "Đầm dự tiệc" and
 *  "Set đồ & Áo dài" like "Tất cả áo"). Keyed by the category's name, so its id does not matter. The count is of designs. */
const CATEGORY_COPY: Record<string, Copy> = {
  'Đầm dự tiệc': { kinds: n => `${n.total} mẫu
đầm tiệc`, pick: 'chọn một chiếc', noun: 'đầm dự tiệc' },
  'Set đồ & Áo dài': { kinds: n => `${n.total} bộ set
& áo dài`, pick: 'chọn một bộ', noun: 'set đồ và áo dài' },
};
export const hasCategoryBoard = (name: string) => name in CATEGORY_COPY;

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
// The words sit in the gaps the photos leave (checked on a 1440px screenshot), so each stays readable.
const WIDE_WORDS: Word[] = [
  { x: 1.5, y: 9, r: -7, size: 'm', text: (n, copy) => copy.kinds(n) },
  { x: 39, y: 4, r: -3, size: 'l', text: () => 'vừa về' },
  { x: 75, y: 8, r: -4, size: 'm', text: () => 'hỳ.ma studio' },
  { x: 49.5, y: 80, r: -5, size: 'm', text: (_, copy) => copy.pick },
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
const PHONE_WORDS: Word[] = [
  { x: 8, y: 2, r: -6, size: 'm', text: () => 'vừa về' },
];

const SEASON_FRAMES: (Omit<Slot, 'pic'> & { season: string; image: string })[] = [
  { season: 'Xuân', image: 'journal-mood-feminine', x: 4, y: 17, w: 22, r: -10, shape: 'tall' },
  { season: 'Hạ', image: 'journal-mood-linen', x: 23, y: 39, w: 19, r: 7, shape: 'square', dark: true },
  { season: 'Thu', image: 'hero-rail-bordeaux', x: 40, y: 10, w: 21, r: -7, shape: 'tall' },
  { season: 'Đông', image: 'auth-winter', x: 60, y: 31, w: 22, r: 9, shape: 'tall', dark: true },
  { season: 'Quanh năm', image: 'editorial-mood-blazer', x: 80, y: 14, w: 16, r: -7, shape: 'square' },
];

const frameStyle = ({ x, y, w, r }: Omit<Slot, 'pic'>, index: number) => ({
  '--x': x + '%', '--y': y + '%', '--w': w + '%', '--r': r + 'deg', '--i': index,
} as CSSProperties);

const scrollToCatalog = () => document.getElementById('catalog-results')?.scrollIntoView({
  behavior: motionAllowed() ? 'smooth' : 'auto', block: 'start',
});

export function SeasonPolaroidBoard({ search }: { search: string }) {
  return (
    <section className="polaroid-board season-polaroid-board" aria-label="Khám phá tủ đồ theo mùa">
      <div className="polaroid-table">
        <span className="polaroid-word is-m">Chọn một mùa</span>
        {SEASON_FRAMES.map((frame, i) => {
          const params = new URLSearchParams(search);
          params.set('season', frame.season);
          params.delete('page');
          return (
            <A key={frame.season} href={`/san-pham?${params}`} className={`polaroid is-${frame.shape}${frame.dark ? ' is-dark' : ''}`} style={frameStyle(frame, i)}>
              <span className="polaroid-photo">
                <Img src={`/static/images/${frame.image}.jpg`} alt="" sizes="(max-width: 700px) 44vw, 22vw" loading="lazy" decoding="async" />
              </span>
              <span className="polaroid-caption">{seasonLabel(frame.season)}</span>
            </A>
          );
        })}
      </div>
      <div className="polaroid-meta is-foot">
        <button type="button" onClick={scrollToCatalog}>Xem tất cả sản phẩm</button>
      </div>
    </section>
  );
}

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

/** A group page (`group`, e.g. "top,outer") or one category (`category`, see CATEGORY_COPY). */
export function PolaroidBoard({ group = '', category }: { group?: string; category?: { id: number; name: string } }) {
  const { categories } = useApp();
  const phone = usePhone();
  const [round, setRound] = useState(0);
  const filter = category ? `category=${category.id}` : `group=${encodeURIComponent(group)}`;
  const { data } = useAsync(() => api<ProductPage>(`/products?${filter}&sort=newest&limit=24`), [filter]);
  const slots = phone ? PHONE_SLOTS : WIDE_SLOTS;
  const words = phone ? PHONE_WORDS : WIDE_WORDS;
  // Dealt again only when the data, the shuffle button or the screen width changes, so re-renders keep the same photos.
  const hand = useMemo(() => (data ? deal(data.items, slots.length, round) : []), [data, round, slots.length]);
  if (!data || data.items.length < slots.length) return null;

  const copy = category ? CATEGORY_COPY[category.name] : COPY[group];
  const kinds = new Set(group.split(','));
  const numbers: Numbers = { total: data.total, kinds: categories.filter(c => kinds.has(categoryGroup(c.name) ?? '') && c.count !== 0).length };
  return (
    <section className="polaroid-board" aria-label={`Những thiết kế ${copy.noun} mới nhất, bày như ảnh chụp lấy liền`}>
      <div className="polaroid-meta" aria-hidden="true">
        <span>hỳ.ma</span><span>mới nhất trước</span><span>{data.total} thiết kế</span><span>2026</span>
      </div>
      <div className="polaroid-table" key={round}>
        {words.map((word, i) => (
          <span key={i} className={`polaroid-word is-${word.size}`} aria-hidden="true"
            style={{ '--x': word.x + '%', '--y': word.y + '%', '--r': word.r + 'deg' } as CSSProperties}>{word.text(numbers, copy)}</span>
        ))}
        {hand.map((p, i) => {
          const slot = slots[i];
          return (
            <A key={p.id} href={`/san-pham/${p.id}`} className={`polaroid is-${slot.shape}${slot.dark ? ' is-dark' : ''}`} style={frameStyle(slot, i)}
              aria-label={`${p.name}, ${money(priceNow(p))}`}>
              <span className="polaroid-photo"><img src={photo(p, slot.pic)} alt="" loading="lazy" decoding="async" /></span>
              {/* The product's Vietnamese name (01/12/2026: the names no longer carry an English half); a long one ends in "…". */}
              <span className="polaroid-caption">{p.name}</span>
            </A>
          );
        })}
      </div>
      <div className="polaroid-meta is-foot">
        <button type="button" onClick={scrollToCatalog}>xem hết</button>
        <span aria-hidden="true">{hand.length} / {data.total}</span>
        <button type="button" onClick={() => setRound(r => r + 1)}>xáo ảnh khác</button>
      </div>
    </section>
  );
}
