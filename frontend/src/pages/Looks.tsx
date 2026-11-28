import { useEffect, useState, type CSSProperties } from 'react';
import { api, errorMessage } from '../api';
import { A, ErrorState, MonoTitle, PageLoading } from '../components/common';
import { Img } from '../components/Img';
import { useApp } from '../context';
import { categoryGroup, money, saleOff } from '../format';
import { useAsync } from '../hooks/useAsync';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { Cart, Look, LookItem, LookPage } from '../types';
import anchorData from '../cutoutAnchors.json';
import garmentShapes from '../garmentManifest.json';

/** Points on each cut-out model, in % of the picture (scripts/make_cutout_anchors.py). */
interface Anchors { size: number[]; head: number[] | null; upper: number[] | null; lower: number[] | null; feet: number[] | null; hand: number[] | null }
const ANCHORS = anchorData as Record<string, Anchors>;
const stemOf = (path: string) => path.split('/').pop()!.replace(/\.[a-z]+$/i, '');
const GARMENTS = garmentShapes as Record<string, number[]>;
/** The piece card's picture, without a background of its own so it sits straight on the card's grey (owner, 23/11/2026:
 *  "tại sao lại có 2 khung"): the garment cut out of the photo (make_garments.py), else the model cut-out
 *  (make_cutouts.py); only a piece with neither shows its photo, filling the whole grey area. */
function piecePicture(item: LookItem): { src: string; cut: boolean } {
  const stem = stemOf(item.thumbnail);
  if (GARMENTS[stem]) return { src: `/static/images/garment/${stem}.webp`, cut: true };
  if (ANCHORS[stem]) return { src: `/static/images/cutout/${stem}.webp`, cut: true };
  return { src: item.thumbnail, cut: false };
}
/** Where a piece sits on the model: the main garment on itself (a top on the chest, a dress or set at the skirt or
 *  trousers), a jacket on the chest, shoes at the feet, a bag or accessory at the hand. */
function anchorOf(item: LookItem, a: Anchors) {
  // By the kind of garment (categoryGroup), so the owner's categories (Áo thun, Quần jeans, Chân váy ngắn…) place too.
  const group = categoryGroup(item.category);
  const kind = item.slot === 'Món chính' ? (group === 'top' ? 'upper' : 'lower')
    : group === 'outer' || group === 'top' ? 'upper'
    : group === 'bottom' || group === 'skirt' ? 'lower'
    : group === 'shoes' ? 'feet' : 'hand';
  const at = [...(a[kind as keyof Anchors] as number[] | null || a.upper || [50, 50])];
  if (kind === 'feet') at[1] = Math.min(at[1], 94) - 3;
  return at;
}
/** Clothes the model wears get a dot; shoes and accessories are suggestions the model does not wear, so they have none
 *  (owner, 23/11/2026: "số quá nhiều"). */
const worn = (item: LookItem) => { const group = categoryGroup(item.category); return group !== 'shoes' && group !== 'accessory'; };
/** The look's pieces in reading order (owner, 23/11/2026: "số phải từ trên xuống dưới theo thứ tự 1, 2…"), from the
 *  top of the model down. Every list on the page (dots, sizes, the bottom bar) uses this order, so dot 1 is piece 01. */
function ordered(look: Look): Look {
  const a = ANCHORS[stemOf(look.cutout || '')];
  if (!a) return look;
  const y = (item: LookItem) => anchorOf(item, a)[1];
  // Like the reference, a look here is what is on the model: the worn clothes only (shoes and accessories stay with the
  // outfit suggestions elsewhere), so the dots, the sizes and the bottom bar list the same few pieces.
  const onModel = look.items.filter(worn);
  const items = (onModel.length ? onModel : look.items).sort((p, q) => y(p) - y(q));
  return { ...look, items, total: items.reduce((sum, item) => sum + item.price, 0) };
}
/** The dots of the worn pieces (the first ones in `ordered`); two dots never sit on top of each other. */
function spots(look: Look) {
  const a = ANCHORS[stemOf(look.cutout || '')];
  if (!a) return [];
  const placed: number[][] = [];
  return look.items.filter(worn).map(item => {
    const at = anchorOf(item, a);
    while (placed.some(p => Math.abs(p[0] - at[0]) < 9 && Math.abs(p[1] - at[1]) < 7)) at[1] += 8;
    placed.push(at);
    return at;
  });
}

/**
 * /phoi-do, Shop the Look as a lookbook (owner's spec screenshots, 23/11/2026).
 * - Line-up: on a light studio grey, "FW'26 line-up". Every look's model stands in one row, numbered 01, 02 and so on.
 *   A card at the top right says LOOKBOOK · FW'26 · N looks; a bar at the bottom left says "N LOOKS · CHỌN 1 LOOK".
 * - One look: its model steps forward, large, in the middle, and the others fade behind.
 *   - The left card holds LOOK 06 / 10, the look's name (bold words, then an italic word) and a strip of every look to jump
 *     between. It also shows who the look is for, the style, the season, the number of pieces, and one line on the outfit.
 *   - The right cards hold LOOK n / N with arrows and a thumbnail. Below it, a size for each piece, the whole look's price,
 *     and one button that puts every piece in the bag once each piece has a size.
 *   - A bar at the bottom lists each piece (photo, name, price, XEM) and has ĐÓNG to go back to the line-up.
 * The models are the cut-outs of the full-body product photos (scripts/make_cutouts.py). The shop has one photo per
 * design and no model measurements, so the reference's 360° turn and height/weight rows have no data to show here.
 */
const pad = (n: number) => String(n).padStart(2, '0');
const cleanName = (name: string) => name.replace(/\s*·\s*\d+$/, '');
function nameParts(name: string): [string, string] {
  const words = cleanName(name).split(' ');
  return words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [words[0], ''];
}
const inStock = (item: LookItem) => item.variants.filter(v => v.stock > 0);

/** Where each model stands, in % of the stage's width. Line-up: evenly along the row. One look: the chosen model in the
 *  middle, the others spread out behind it (their size and fade are in plus.css). */
function placeOf(i: number, count: number, open: number | null) {
  if (open === null) return { x: 100 * (i + 0.5) / count, fade: false };
  const d = i - open;
  return { x: d === 0 ? 50 : 50 + Math.sign(d) * (19 + (Math.abs(d) - 1) * 15), fade: d !== 0 };
}

export default function Looks() {
  const { requireLogin, setCart, openCart, toast } = useApp();
  const { data, error, reload } = useAsync(() => api<LookPage>('/looks?limit=12&stage=true'), []);
  usePageReady(!!data || !!error, '/phoi-do', 'Phối đồ · Mua trọn bộ');
  const [open, setOpen] = useState<number | null>(null);
  const [sizes, setSizes] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  // The piece whose card is open (its numbered dot was clicked), or null for the look's own card.
  const [piece, setPiece] = useState<number | null>(null);
  const looks = (data?.looks || []).filter(look => look.cutout).map(ordered);
  const look: Look | null = open === null ? null : looks[open] ?? null;
  const go = (next: number) => { setOpen((next + looks.length) % looks.length); setSizes({}); setPiece(null); };
  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { if (piece !== null) setPiece(null); else setOpen(null); }
      if (event.key === 'ArrowLeft') go(open - 1);
      if (event.key === 'ArrowRight') go(open + 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoading label="Đang dựng lookbook…" />;
  const count = looks.length;
  const chosen = look ? look.items.filter(item => sizes[item.id]).length : 0;
  const ready = !!look && chosen === look.items.length;

  async function addLook() {
    if (!look || !ready || !requireLogin()) return;
    setBusy(true);
    let cart: Cart | null = null;
    try {
      for (const item of look.items) cart = await api<Cart>('/cart', { method: 'POST', body: { variant_id: sizes[item.id], quantity: 1 } });
      if (cart) setCart(cart);
      openCart();
    } catch (err) {
      if (cart) setCart(cart);
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }

  // The main piece names the look; it is not always first any more (pieces are in top-to-bottom order).
  const main = look ? look.items.find(item => item.slot === 'Món chính') ?? look.items[0] : null;
  const [bold, italic] = main ? nameParts(main.name) : ['', ''];
  return (
    <section className={`lookbook${look ? ' is-open' : ''}`} aria-label="Sổ phối đồ Thu Đông 2026">
      {/* Top right: the lookbook card, or the open look's number with arrows and a thumbnail. */}
      <div className="lb-card lb-top">
        {look ? (
          <>
            <b>BỘ PHỐI</b><span className="lb-muted">{pad(open! + 1)} / {pad(count)}</span>
            <span className="lb-top-arrows">
              <button type="button" aria-label="Bộ phối trước" onClick={() => go(open! - 1)}><Icon name="chevron-down" /></button>
              <button type="button" aria-label="Bộ phối sau" onClick={() => go(open! + 1)}><Icon name="chevron-down" /></button>
            </span>
            <span className="lb-thumb"><img src={look.cutout!} alt="" /></span>
          </>
        ) : (
          <><b>SỔ PHỐI ĐỒ</b><span className="lb-muted">Thu Đông 2026 · {count} bộ phối</span><span className="lb-thumb" aria-hidden="true" /></>
        )}
      </div>

      <header className="lb-head" aria-hidden={!!look}>
        <span className="lb-kicker">SỔ PHỐI ĐỒ 01 / 01</span>
        <h1 className="lb-title page-mono-title"><MonoTitle title="Bộ phối Thu Đông" /></h1>
        <div className="lb-count"><span>BỘ PHỐI</span><b>{count}</b></div>
      </header>

      {/* The models: one set of figures for both views, so a chosen model walks forward instead of jumping. */}
      <div className="lb-stage">
        {looks.map((item, i) => {
          const at = placeOf(i, count, open);
          const style = { '--x': at.x + '%', '--i': i, zIndex: open === i ? 5 : 2 } as CSSProperties;
          return (
            <button key={item.id} type="button" className={`lb-model${open === i ? ' is-current' : ''}${at.fade ? ' is-faded' : ''}`} style={style}
              aria-label={`Bộ phối ${pad(i + 1)}: ${cleanName(item.items[0].name)}`} aria-pressed={open === i} onClick={() => (open === i ? setOpen(null) : go(i))}>
              <img src={item.cutout!} alt="" loading={i < 6 ? 'eager' : 'lazy'} decoding="async" />
              <span className="lb-model-number">{pad(i + 1)}</span>
            </button>
          );
        })}
        {/* Numbered dots on the open model, one per piece; a click opens that piece's card on the left. */}
        {look && ANCHORS[stemOf(look.cutout || '')] && (
          <div className="lb-spots" key={look.id} style={{ '--ratio': ANCHORS[stemOf(look.cutout!)].size[0] / ANCHORS[stemOf(look.cutout!)].size[1] } as CSSProperties}>
            {spots(look).map(([x, y], n) => (
              <button key={look.items[n].id} type="button" className={piece === n ? 'is-active' : undefined} style={{ left: x + '%', top: y + '%' }}
                aria-label={`Món ${n + 1}: ${cleanName(look.items[n].name)}`} aria-pressed={piece === n} onClick={() => setPiece(piece === n ? null : n)}>{n + 1}</button>
            ))}
          </div>
        )}
      </div>

      {look ? (
        <>
          {piece !== null && look.items[piece] ? (
            <aside className="lb-card lb-piece-card" aria-live="polite" aria-label={cleanName(look.items[piece].name)} key={look.items[piece].id}>
              <button type="button" className="lb-piece-close" aria-label="Đóng thẻ sản phẩm" onClick={() => setPiece(null)}><Icon name="close" /></button>
              {(() => {
                const shot = piecePicture(look.items[piece]);
                return (
                  <div className={`lb-piece-photo${shot.cut ? ' is-cut' : ' is-photo'}`}>
                    {shot.cut
                      ? <img src={shot.src} alt={cleanName(look.items[piece].name)} decoding="async" />
                      : <Img src={shot.src} alt={cleanName(look.items[piece].name)} width={600} height={800} sizes="(max-width: 1100px) 90vw, 560px" />}
                  </div>
                );
              })()}
              <div className="lb-piece-body">
                <span className="lb-muted">{pad(piece + 1)} / {pad(look.items.length)}</span>
                <b>{cleanName(look.items[piece].name)}</b>
                <span className={saleOff(look.items[piece]) ? 'is-sale' : undefined}>{money(look.items[piece].price)}{saleOff(look.items[piece]) ? <s>{money(look.items[piece].original_price!)}</s> : null}</span>
                {/* The reference says which size the model wears; the shop has no such data, so the line says what is true. */}
                <span className="lb-muted">{look.items[piece].slot === 'Món chính' ? 'Người mẫu đang mặc món này' : `Gợi ý phối thêm · ${look.items[piece].category}`}</span>
                <A href={`/san-pham/${look.items[piece].id}`} className="lb-piece-link">XEM TRANG SẢN PHẨM <Icon name="arrow" /></A>
              </div>
            </aside>
          ) : (
          <aside className="lb-card lb-info" aria-live="polite">
            <span className="lb-kicker">BỘ PHỐI {pad(open! + 1)} / {pad(count)}</span>
            <h2 className="lb-look-title"><b>{bold}</b> <em>{italic}</em></h2>
            <div className="lb-strip" role="group" aria-label="Chọn bộ phối khác">
              <span className="lb-muted">{pad(open! + 1)} / {pad(count)}</span>
              <div>
                {looks.map((other, i) => (
                  <button key={other.id} type="button" className={i === open ? 'is-current' : undefined} aria-label={`Bộ phối ${pad(i + 1)}`} aria-pressed={i === open} onClick={() => go(i)}>
                    <img src={other.cutout!} alt="" />
                  </button>
                ))}
              </div>
            </div>
            <dl className="lb-facts">
              <div><dt>DÀNH CHO</dt><dd>{look.audience || 'Mọi người'}</dd></div>
              <div><dt>PHONG CÁCH</dt><dd>{look.style}</dd></div>
              <div><dt>MÙA</dt><dd>{look.season}</dd></div>
              <div><dt>SỐ MÓN</dt><dd>{look.items.length} món</dd></div>
            </dl>
            <p className="lb-note">{cleanName(main!.name)} phối {look.items.filter(item => item !== main).map(item => cleanName(item.name).toLowerCase()).join(', ')}.</p>
          </aside>
          )}

          <aside className="lb-card lb-sizes" aria-label="Chọn size từng món">
            <h2 className="lb-kicker">CHỌN SIZE TỪNG MÓN</h2>
            <ol>
              {look.items.map((item, n) => (
                <li key={item.id}>
                  <div className="lb-piece"><span>{pad(n + 1)}</span><b>{cleanName(item.name)}</b><span className={saleOff(item) ? 'is-sale' : ''}>{money(item.price)}</span></div>
                  <div className="lb-size-row" role="group" aria-label={`Size ${cleanName(item.name)}`}>
                    {item.variants.map(v => (
                      <button key={v.id} type="button" disabled={v.stock <= 0} aria-pressed={sizes[item.id] === v.id} onClick={() => setSizes(current => ({ ...current, [item.id]: v.id }))}>{v.size}</button>
                    ))}
                    {!inStock(item).length && <span className="lb-muted">Tạm hết hàng</span>}
                  </div>
                </li>
              ))}
            </ol>
            <div className="lb-total"><span>TRỌN BỘ PHỐI</span><b>{money(look.total)}</b></div>
            <button type="button" className="lb-buy" disabled={!ready || busy} aria-busy={busy || undefined} onClick={() => void addLook()}>
              {busy ? 'ĐANG THÊM…' : ready ? `THÊM CẢ ${look.items.length} MÓN VÀO GIỎ` : `CHỌN SIZE CHO CẢ ${look.items.length} MÓN`}
            </button>
          </aside>

          <div className="lb-bar lb-pieces">
            <ul>
              {look.items.map((item, n) => (
                <li key={item.id} className={piece === n ? 'is-active' : undefined}>
                  {/* The photo and the name open the same piece card as the numbered dot (owner, 23/11/2026). */}
                  <button type="button" className="lb-piece-open" aria-pressed={piece === n} aria-label={`Xem nhanh ${cleanName(item.name)}`} onClick={() => setPiece(piece === n ? null : n)}>
                    <Img src={item.thumbnail} alt="" width={60} height={60} sizes="60px" />
                    <b>{cleanName(item.name)}</b>
                  </button>
                  <span className="lb-muted">{money(item.price)}</span>
                  <A href={`/san-pham/${item.id}`} aria-label={`Xem ${item.name}`}>XEM</A>
                </li>
              ))}
            </ul>
            <button type="button" className="lb-close" onClick={() => setOpen(null)}>ĐÓNG</button>
          </div>
        </>
      ) : (
        <div className="lb-bar lb-hint"><b>{count} BỘ PHỐI</b>
          {/* "CHỌN 1 LOOK" opens the first model of the line-up (owner, 23/11/2026); the arrows then walk through the rest. */}
          {count > 0 && <button type="button" className="lb-hint-pick" onClick={() => go(0)}>CHỌN 1 BỘ PHỐI <Icon name="arrow" /></button>}
        </div>
      )}
    </section>
  );
}
