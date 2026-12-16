import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { api } from '../api/api';
import { type CategoryGroup, categoryGroup, money, priceNow, saleOff, titleParts } from '../lib/format';
import { useAsync } from '../hooks/useAsync';
import { usePhone } from '../hooks/usePhone';
import { Icon } from './icons';
import type { ProductPage } from '../types';
import hangers from '../data/hangerManifest.json';
import { A } from './common';

/**
 * The category "clothesline" (owner's spec images, 23/11/2026): every clothing category (not bags, shoes or accessories)
 * opens with its designs hanging on a sagging wire, each on a hanger with a black NEW tag or a red sale tag. The hangers
 * stay where they hang (owner: "các mẫu trên dây treo không được di chuyển"): choosing one, by clicking it or with the
 * arrows, only opens it wide to face you, and its neighbours make room. Under the wire: the chosen design's name and
 * price (red when on sale). Clicking the open one goes to its page. Since 29/11/2026 (owner) each hanger carries the
 * design's second photo, the garment shot alone, its plain ground taken away by scripts/make_hangers.py
 * (hangerManifest.json lists the ones that came out clean); before, the garment was cut out of the model photo.
 */
const LINE_TITLES: Record<string, string> = {
  'Áo & sơ mi': 'Tops',
  'Quần': 'Bottoms',
  'Áo khoác': 'Outerwears',
  'Đầm & váy': 'Dresses',
  'Bộ trang phục': 'Sets',
  // The owner's categories (25/11/2026).
  'Áo thun': 'T-shirts',
  'Áo sơ mi': 'Shirts',
  'Áo sweater': 'Knitwear',
  // Renamed after the owner's Excel (26/11/2026).
  'Sơ mi & Blouse': 'Shirts & Blouses',
  'Áo sơ mi & Blouse': 'Shirts & Blouses',
  // The rest of the Excel names (26/11/2026: two skirt categories and the set/áo dài pair merged).
  'Đầm dạo phố': 'Day Dresses',
  'Chân váy': 'Skirts',
  'Set đồ & Áo dài': 'Sets & Áo Dài',
  'Áo len & Cardigan': 'Knitwear',
  'Quần tây & ống rộng': 'Trousers',
  'Quần jeans': 'Jeans',
  'Quần dài': 'Trousers',
  'Quần short': 'Shorts',
  'Chân váy ngắn': 'Mini Skirts',
  'Chân váy dài': 'Long Skirts',
  'Váy ngắn': 'Mini Dresses',
  'Áo kiểu': 'Blouses',
  'Đầm công sở': 'Office Dresses',
  'Đầm dự tiệc': 'Party Dresses',
  'Áo dài': 'Áo Dài',
};
// A clothing category added later still gets a clothesline, titled by its kind of garment; shoes and accessories never do.
const GROUP_TITLES: Partial<Record<CategoryGroup, string>> = { top: 'Tops', bottom: 'Bottoms', skirt: 'Skirts', dress: 'Dresses', outer: 'Outerwears', set: 'Sets' };

/** The clothesline's title for a category, or undefined when the category has no clothesline (shoes, bags, accessories). */
export const lineTitle = (categoryName: string) => LINE_TITLES[categoryName] ?? GROUP_TITLES[categoryGroup(categoryName) as CategoryGroup];

const SHAPES = hangers as Record<string, number[]>;
const stem = (path: string) => path.split('/').pop()!.replace(/\.[a-z]+$/i, '');
/** The stem of a design's second photo, the one its hanger carries ('' when it has only one photo). */
const second = (p: { images?: string[] }) => (p.images && p.images.length > 1 ? stem(p.images[1]) : '');
// The wire is the curve y = 10 + 96·f·(1 − f) in a 100-unit box (WIRE, a quadratic curve); the hooks rest on it.
const WIRE = 'M0,10 Q50,58 100,10';
const sag = (x: number) => { const f = x / 100; return 10 + 96 * f * (1 - f); };
const off = saleOff;
// Hangers per wire: 9 on a wide screen, 5 on a phone. The open one takes OPEN times a closed one's room (the reference
// screenshot: about 8% of the width per closed hanger, 23% for the open one), between 6.5% and 93.5% of the width.
const WIDE = 9;
const NARROW = 5;
const OPEN = 2.9;
const EDGE = 6.5;

/** Where each hanger's hook sits, in % of the width, when `open` is the open one. */
function spots(count: number, open: number) {
  const unit = (100 - 2 * EDGE) / (count - 1 + OPEN);
  let left = EDGE;
  return Array.from({ length: count }, (_, i) => { const room = (i === open ? OPEN : 1) * unit; const x = left + room / 2; left += room; return x; });
}

/** `fallback` takes the wire's place when fewer than three designs have a clean hanger shot (09/12/2026: the table). */
export function ClothesLine({ categoryId, categoryName, fallback }: { categoryId: number; categoryName: string; fallback?: ReactNode }) {
  const { data } = useAsync(() => api<ProductPage>(`/products?category=${categoryId}&sort=newest&limit=60`), [categoryId]);
  const phone = usePhone();
  const items = (data?.items || []).filter(p => SHAPES[second(p)]).slice(0, phone ? NARROW : WIDE);
  const [selected, setSelected] = useState(-1);
  useEffect(() => setSelected(-1), [categoryId]);
  if (items.length < 3) return data ? fallback ?? null : null;
  const open = selected < 0 || selected >= items.length ? Math.floor((items.length - 1) / 2) : selected;
  const step = (by: number) => setSelected((open + by + items.length) % items.length);
  const xs = spots(items.length, open);
  const shown = items[open];
  const cut = off(shown);
  // The wire's big serif title is the Vietnamese category name (owner, 26/11/2026: no English word over the clothesline);
  // LINE_TITLES still decides which categories get a clothesline.
  const title = categoryName;
  const [before, italic, after] = titleParts(title);
  return (
    <section className="clothes-line" aria-label={`${title}: các thiết kế treo trên dây`}
      onKeyDown={event => { if (event.key === 'ArrowLeft') step(-1); if (event.key === 'ArrowRight') step(1); }}>
      <div className="clothes-line-head">
        <h2 className="clothes-line-title">{before}{italic && <> <em>{italic}</em></>}{after && <> {after}</>}</h2>
      </div>
      <div className="clothes-line-stage">
        <svg className="clothes-line-wire" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="clothes-line-fade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#c4c4c4" /><stop offset=".08" stopColor="#8f8f8f" />
            <stop offset=".92" stopColor="#8f8f8f" /><stop offset="1" stopColor="#c4c4c4" /></linearGradient></defs>
          <path className="wire-shadow" d={WIRE} vectorEffect="non-scaling-stroke" />
          <path className="wire-body" d={WIRE} vectorEffect="non-scaling-stroke" stroke="url(#clothes-line-fade)" />
          <path className="wire-light" d={WIRE} vectorEffect="non-scaling-stroke" />
        </svg>
        {items.map((p, i) => {
          const isOpen = i === open;
          const [w, h] = SHAPES[second(p)];
          const sale = off(p);
          const style = { '--x': xs[i] + '%', '--y': sag(xs[i]), '--turn': isOpen ? '0deg' : i < open ? '50deg' : '-50deg',
            zIndex: isOpen ? 30 : 20 - Math.abs(i - open), '--sway-delay': `${-(i % 5) * 0.7}s` } as CSSProperties;
          const body = (
            <span className="clothes-line-sway">
              <svg className="clothes-line-hook" viewBox="0 0 24 44" aria-hidden="true"><path d="M12 44V30c0-4 7-5 7-14a7 7 0 1 0-14 0" /></svg>
              {sale ? <span className="clothes-line-tag is-sale"><i />-{sale}%</span> : p.is_new ? <span className="clothes-line-tag"><i />NEW</span> : null}
              <img className="clothes-line-garment" src={`/static/images/hanger/${second(p)}.webp`} alt="" width={w} height={h} loading="lazy" decoding="async" />
            </span>
          );
          const common = { className: `clothes-line-item${isOpen ? ' is-current' : ''}`, style, 'data-index': i };
          return isOpen
            ? <A key={p.id} href={`/san-pham/${p.id}`} {...common} aria-label={`${p.name}, ${money(priceNow(p))}: xem chi tiết`}>{body}</A>
            : <button key={p.id} type="button" {...common} aria-label={`Mở rộng ${p.name}`} onClick={() => setSelected(i)}>{body}</button>;
        })}
      </div>
      <div className="clothes-line-nav">
        <button type="button" className="clothes-line-arrow" aria-label="Mở thiết kế bên trái" onClick={() => step(-1)}><Icon name="chevron-down" /></button>
        <p aria-live="polite"><A href={`/san-pham/${shown.id}`}>{shown.name}</A> <span className={cut ? 'is-sale' : ''}>{money(priceNow(shown))}</span></p>
        <button type="button" className="clothes-line-arrow" aria-label="Mở thiết kế bên phải" onClick={() => step(1)}><Icon name="chevron-down" /></button>
      </div>
    </section>
  );
}
