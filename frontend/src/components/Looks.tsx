import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import { useApp } from '../context';
import { money, motionAllowed, priceNow, saleOff, wasPrice } from '../format';
import { useAsync } from '../hooks/useAsync';
import { Icon } from '../icons';
import type { Cart, Look, LookItem, LookPage } from '../types';
import { A } from './common';
import { Img } from './Img';

/**
 * Shop the Look (owner's request, 22/11/2026): outfits ready to buy. A look is a main piece (dress, set or top) and the
 * best piece per slot from /api/looks, scored like the "Complete the look" outfit on the product page (CLIP + colour +
 * style). The card is laid out like a magazine page: the main piece large, the other pieces stacked beside it.
 */

const sizesInStock = (item: LookItem) => item.variants.filter(v => v.stock > 0);

export function HomeLooks() {
  // The stage is the owner's line-up of cut-out models. A fresh install (Phụ lục A) has none of those photos, so it falls
  // back to the AI-paired looks (CLIP + colour + style), studio shots first, as before 08/12/2026.
  const { data } = useAsync(async () => {
    const stage = await api<LookPage>('/looks?limit=8&stage=true');
    if (stage.looks.length >= 3) return { looks: stage.looks, message: stage.message };
    const all = await api<LookPage>('/looks?limit=12');
    const studio = all.looks.filter(look => look.items[0]?.thumbnail.includes('/catalog-'));
    return { looks: (studio.length >= 3 ? studio : all.looks).slice(0, 5), message: all.message };
  }, []);
  if (!data?.looks.length) return null;
  return (
    <section className="look-section" aria-labelledby="look-section-title">
      <LookStage looks={data.looks} />
      <div className="look-section-foot">
        <span className="list-basis"><Icon name="filter" /> {data.message}</span>
        <A href="/phoi-do" className="shop-cat-all">XEM TẤT CẢ BỘ PHỐI <Icon name="arrow" /></A>
      </div>
    </section>
  );
}

/** Sizes picked per piece (the first size in stock to start with), the total, and "put the whole look in the bag". */
export function useLookBag(items: LookItem[]) {
  const { requireLogin, setCart, openCart, closeModal, toast } = useApp();
  const firstSizes = () => Object.fromEntries(items.map(item => [item.id, sizesInStock(item)[0]?.id ?? 0]));
  const [sizes, setSizes] = useState<Record<number, number>>(firstSizes);
  const [busy, setBusy] = useState(false);
  const key = items.map(item => item.id).join(',');
  const [shownKey, setShownKey] = useState(key);
  if (shownKey !== key) { setShownKey(key); setSizes(firstSizes()); }      // another look: start from its own sizes
  const total = items.reduce((sum, item) => sum + priceNow(item), 0);

  async function addAll() {
    if (!requireLogin()) return;
    setBusy(true);
    let cart: Cart | null = null;
    try {
      for (const item of items) {
        if (!sizes[item.id]) continue;
        cart = await api<Cart>('/cart', { method: 'POST', body: { variant_id: sizes[item.id], quantity: 1 } });
      }
      if (cart) setCart(cart);
      closeModal();                       // shown in a dialog (product page): the bag drawer takes its place
      openCart();
      if (cart) toast(items.length > 1 ? 'Đã thêm bộ phối vào giỏ hàng.' : 'Đã thêm vào giỏ hàng.');
    } catch (err) {
      if (cart) setCart(cart);           // the pieces added before the failure stay in the bag
      toast(errorMessage(err), true);
    } finally {
      setBusy(false);
    }
  }
  const setSize = (id: number, variant: number) => setSizes(current => ({ ...current, [id]: variant }));
  return { sizes, setSize, busy, total, addAll };
}

/** Every piece of a look with a size picker, the total, and one button that puts the whole look in the bag. */
export function LookBag({ items }: { items: LookItem[] }) {
  const { sizes, setSize, busy, total, addAll } = useLookBag(items);
  return (
    <div className="look-bag">
      <ul className="look-bag-list">
        {items.map(item => (
          <li key={item.id}>
            <A href={`/san-pham/${item.id}`} className="look-bag-photo" aria-label={`Xem ${item.name}`}>
              <Img src={item.thumbnail} alt="" width={120} height={160} sizes="64px" />
            </A>
            <div className="look-bag-info">
              <small>{item.slot}</small>
              <A href={`/san-pham/${item.id}`}>{item.name}</A>
              <b>{money(priceNow(item))}</b>
            </div>
            <label className="look-bag-size">
              <span className="visually-hidden">Kích thước cho {item.name}</span>
              <select value={sizes[item.id] || ''} onChange={event => setSize(item.id, Number(event.target.value))}>
                {sizesInStock(item).map(v => <option key={v.id} value={v.id}>{v.size}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <div className="look-bag-total"><span>Trọn bộ {items.length} món</span><b>{money(total)}</b></div>
      <button type="button" className="button wide add-to-cart" disabled={busy} onClick={addAll}>
        <Icon name="bag" /> {busy ? 'Đang thêm…' : 'Thêm cả bộ vào giỏ'}
      </button>
    </div>
  );
}

export function LookCard({ look, open, onToggle }: { look: Look; open: boolean; onToggle: () => void }) {
  const [main, ...pieces] = look.items;
  const meta = [look.audience, look.style, look.season].filter(Boolean).join(' · ');
  return (
    <article className={`look-card${open ? ' is-open' : ''}`} id={`look-${look.id}`} aria-labelledby={`look-${look.id}-title`}>
      <div className="look-collage">
        <A href={`/san-pham/${main.id}`} className="look-main" aria-label={`${main.slot}: ${main.name}`}>
          <Img src={main.thumbnail} alt={main.name} width={600} height={800} sizes="(max-width: 700px) 60vw, 22vw" />
          <span className="look-number">{String(look.number).padStart(2, '0')}</span>
        </A>
        <div className="look-pieces">
          {pieces.slice(0, 3).map(item => (
            <A key={item.id} href={`/san-pham/${item.id}`} className="look-piece" aria-label={`${item.slot}: ${item.name}`}>
              <Img src={item.thumbnail} alt={item.name} width={300} height={400} sizes="(max-width: 700px) 30vw, 9vw" />
            </A>
          ))}
        </div>
      </div>
      <div className="look-meta">
        <h3 id={`look-${look.id}-title`}>{look.title}</h3>
        <span>{meta}</span>
      </div>
      <div className="look-foot">
        <span>{look.items.length} món · <b>{money(look.total)}</b></span>
        <button type="button" className="look-toggle" aria-expanded={open} aria-controls={`look-${look.id}-bag`} onClick={onToggle}>
          {open ? 'Thu gọn' : 'Mua trọn bộ'} <Icon name={open ? 'close' : 'arrow'} />
        </button>
      </div>
      {open && <div id={`look-${look.id}-bag`}><LookBag items={look.items} /></div>}
    </article>
  );
}

/** A grid of look cards where one card at a time shows its pieces. */
export function LookGrid({ looks }: { looks: Look[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="look-grid">
      {looks.map(look => <LookCard key={look.id} look={look} open={open === look.id} onToggle={() => setOpen(current => (current === look.id ? null : look.id))} />)}
    </div>
  );
}

/**
 * Shop the Look as a stage (owner's spec image, 22/11/2026): the chosen look's model in the middle, sharp; the other
 * looks beside it, smaller and out of focus, like a line-up seen through a lens. "Look 2", a progress line, 02 / 05, pause
 * and arrows under it; the looks take turns on their own. Beside the stage, "In this look": each piece with its price
 * (sale price and the old one struck through), a + that opens its sizes, the total, and "Thêm cả look vào giỏ".
 */
const LOOK_TURN_MS = 3000;   // owner, 22/11/2026: a look every 3 seconds

/**
 * The models stand on a ring seen from the front (owner, 22/11/2026: "đứng vòng tròn và xoay tròn"): the chosen look in
 * front, sharp and largest; its neighbours on the ring's sides; the ones behind it smaller, higher and more blurred, in
 * between. Changing look turns the whole ring along the circle (not straight across), the short way round.
 */
const RING_TURN_MS = 900;
const RING_RADIUS = 32;          // % of the stage width from the centre to the side of the ring

/** Where a model at `rel` steps from the front stands: left (% of the stage), depth (1 front, 0 back), and the look of it. */
function ringPlace(rel: number, count: number) {
  const angle = (rel * 2 * Math.PI) / count;
  const depth = (Math.cos(angle) + 1) / 2;
  return {
    left: 50 + Math.sin(angle) * RING_RADIUS,
    scale: 0.58 + 0.42 * depth,
    lift: (1 - depth) * 7,                     // further back stands a little higher on the floor
    blur: (1 - depth) * 7,
    opacity: 0.5 + 0.5 * depth,
    z: Math.round(depth * 100),
    depth,
  };
}

export function LookStage({ looks }: { looks: Look[] }) {
  const count = looks.length;
  const [turn, setTurn] = useState(0);              // whole steps taken (not wrapped, so the ring keeps its direction)
  const [pos, setPos] = useState(0);                // where the ring is drawn now, easing towards `turn`
  const [paused, setPaused] = useState(() => !motionAllowed());
  const [held, setHeld] = useState(false);          // pointer over the stage or the panel
  const index = ((turn % count) + count) % count;
  // The current segment of the progress line fills from empty to black in LOOK_TURN_MS; its animation's end turns the
  // page, so the line and the looks never drift apart, and pausing (button, pointer over the stage) freezes both.
  const stopped = paused || held || count < 2;
  const go = (step: number) => setTurn(t => t + step);
  const goTo = (i: number) => {
    let d = i - index;
    if (d > count / 2) d -= count;
    if (d < -count / 2) d += count;
    go(d);
  };

  // Ease the drawn ring from where it is to the new step (requestAnimationFrame; instant when motion is reduced).
  const from = useRef(pos);
  useEffect(() => {
    const start = performance.now(), origin = from.current, target = turn;
    if (!motionAllowed() || origin === target) { from.current = target; setPos(target); return; }
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / RING_TURN_MS);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const value = origin + (target - origin) * eased;
      from.current = value; setPos(value);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [turn]);

  const look = looks[index];
  return (
    <div className="look-stage-wrap" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <div className="look-stage" aria-roledescription="carousel" aria-label="Các bộ phối">
        {/* The title stays inside the stage with the same type as the other home sections. */}
        <div className="look-stage-head">
          <h2 className="look-stage-title shop-cat-title home-section-title" id="look-section-title">Gợi ý <em>phối đồ</em></h2>
          <p>Mỗi bộ phối là một bộ trang phục hoàn chỉnh. Bấm vào bộ bạn thích, chọn size và thêm cả bộ vào giỏ.</p>
        </div>
        <div className="look-stage-figures">
          {looks.map((l, i) => {
            let rel = (((i - pos) % count) + count) % count;
            if (rel > count / 2) rel -= count;
            const place = ringPlace(rel, count);
            const current = i === index;
            return (
              <button key={l.id} type="button" className={`look-figure${current ? ' is-current' : ''}${l.cutout ? ' is-cutout' : ''}`} aria-current={current || undefined}
                aria-label={`${l.title}: ${l.items.map(item => item.name).join(', ')}`} tabIndex={place.depth < 0.25 ? -1 : undefined} onClick={() => goTo(i)}
                style={{ left: `${place.left}%`, zIndex: place.z, opacity: place.opacity, filter: place.blur > 0.3 ? `blur(${place.blur.toFixed(1)}px)` : 'none',
                  transform: `translateX(-50%) translateY(-${place.lift.toFixed(2)}%) scale(${place.scale.toFixed(3)})` }}>
                {l.cutout
                  ? <Img src={l.cutout} alt="" loading="eager" decoding="async" sizes="(max-width: 700px) 58vw, (max-width: 1100px) 38vw, 30vw" />
                  : <Img src={l.items[0].thumbnail} alt="" width={600} height={800} sizes="(max-width: 700px) 60vw, 26vw" loading="eager" />}
              </button>
            );
          })}
        </div>
        <div className="look-stage-bar">
          <span className="look-stage-name">Bộ phối {index + 1}</span>
          <div className={`look-stage-progress${stopped ? ' is-paused' : ''}`} aria-hidden="true" style={{ '--turn': `${LOOK_TURN_MS}ms` } as React.CSSProperties}>
            {looks.map((l, i) => (
              <i key={i === index ? `${l.id}-now` : l.id} className={i === index ? 'is-current' : undefined}>
                {i === index && count > 1 && <b onAnimationEnd={() => go(1)} />}
              </i>
            ))}
          </div>
          <span className="look-stage-count" aria-live="polite">{String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span>
          <button type="button" className="look-stage-btn" aria-label={paused ? 'Chạy tiếp' : 'Tạm dừng'} aria-pressed={paused} onClick={() => setPaused(p => !p)}>{paused ? '▶' : 'Ⅱ'}</button>
          <button type="button" className="look-stage-btn" aria-label="Bộ phối trước" onClick={() => go(-1)}><Icon name="arrow" /></button>
          <button type="button" className="look-stage-btn" aria-label="Bộ phối tiếp theo" onClick={() => go(1)}><Icon name="arrow" /></button>
        </div>
      </div>
      <LookPanel look={look} />
    </div>
  );
}

function LookPanel({ look }: { look: Look }) {
  const { sizes, setSize, busy, total, addAll } = useLookBag(look.items);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <aside className="look-panel" aria-label={`Trong bộ phối này: ${look.title}`}>
      <div className="look-panel-head"><b>Trong bộ phối này</b><span>{look.items.length} món</span></div>
      <ul className="look-panel-list">
        {look.items.map(item => {
          const choices = sizesInStock(item);
          return (
            <li key={item.id}>
              {/* The product's second photo (owner, 29/11/2026): the first is the model already standing on the stage. */}
              <A href={`/san-pham/${item.id}`} className="look-panel-photo" aria-label={`${item.slot}: xem ${item.name}`}><Img src={item.images?.[1] ?? item.thumbnail} alt="" width={200} height={240} sizes="100px" /></A>
              <div className="look-panel-info">
                <A href={`/san-pham/${item.id}`} className="look-panel-name">{item.name}</A>
                <span className="look-panel-price">
                  <b className={saleOff(item) ? 'is-sale' : undefined}>{money(priceNow(item))}</b>
                  {saleOff(item) ? <s>{money(wasPrice(item))}</s> : null}
                </span>
                {open === item.id && (
                  <div className="look-panel-sizes" role="radiogroup" aria-label={`Kích thước ${item.name}`}>
                    {choices.map(v => (
                      <button key={v.id} type="button" role="radio" aria-checked={sizes[item.id] === v.id} className={sizes[item.id] === v.id ? 'is-picked' : undefined}
                        onClick={() => { setSize(item.id, v.id); setOpen(null); }}>{v.size}</button>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" className="look-panel-plus" aria-expanded={open === item.id} aria-label={`Chọn size cho ${item.name}`} onClick={() => setOpen(o => (o === item.id ? null : item.id))}>
                <Icon name={open === item.id ? 'close' : 'plus'} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="look-panel-foot">
        {/* A stage look can be the one piece of the photo: then it is a price and a plain "add". */}
        <div className="look-panel-total-price"><span>{look.items.length > 1 ? 'Trọn bộ phối' : 'Giá'}</span><b>{money(total)}</b></div>
        <button type="button" className="button wide add-to-cart" disabled={busy} onClick={addAll}>{busy ? 'Đang thêm…' : look.items.length > 1 ? 'Thêm cả bộ vào giỏ' : 'Thêm vào giỏ'}</button>
      </div>
    </aside>
  );
}
