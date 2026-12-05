import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { api } from '../api';
import { useApp } from '../context';
import { money, priceNow } from '../format';
import { useAsync } from '../hooks/useAsync';
import { Icon } from '../icons';
import type { Product, ProductPage } from '../types';
import { A, LoadError } from './common';
import { Img } from './Img';
import { StyleQuiz } from './modals';

/**
 * Home hero (08/11/2026, owner's "Center Focus Carousel 3D" picture). The copy on the left; on the right the most-loved
 * designs hang from a brass rail, one in the centre (largest, raised, brightest, sharpest) and two on each side, smaller,
 * turned and set back. Drag or swipe to turn it (it follows the finger and settles on a design), the arrow keys and
 * buttons work too, a side design comes to the centre when clicked, and the centre one opens its page.
 * Plain CSS 3D (perspective + transforms), no WebGL: light enough for phones. It rests as in the owner's picture (the
 * blazer in the centre) and only turns when someone drags it or uses the arrows, keys or dots (09/11/2026: the picture is
 * a still composition, and turning by itself put another design in the centre).
 */

/**
 * Ten designs round the ring. At rest the five of the owner's picture show, in its order: the linen blazer in the centre,
 * the floral heels and the burgundy coat to its left, the navy suit and the brown bomber to its right. The five added on
 * 09/11/2026 sit between the bomber and the coat, at the back of the ring, and come round when it turns.
 * Found by name; anything missing (an older database) is filled from the most popular designs, so the ring is always full.
 */
export const HERO_PICKS = ['Giày cao gót Fleur', 'Áo blazer Linen', 'Bộ suit Gentleman', 'Áo bomber Terra',
  'Áo trench xanh Ciel', 'Đầm midi sơ mi Élise', 'Áo denim Daily', 'Đầm dạ hội Ruby', 'Áo blazer kẻ Atelier',
  'Áo khoác Bordeaux'];
const PICKS = HERO_PICKS;
const COUNT = PICKS.length;
/** The card that starts in the centre (the blazer, as in the picture). */
const START = 1;
/**
 * The photos the rail shows, in the warm beige look of the picture: hero-only copies of the product photos, the blue and
 * grey studio backdrops turned beige and the others warmed a little (scripts/make_hero_rail_art.py). The product pages
 * keep their own photos.
 */
const ART: Record<string, string> = {
  'Giày cao gót Fleur': '/static/images/hero-rail-heels.jpg',
  'Áo bomber Terra': '/static/images/hero-rail-bomber.jpg',
  'Áo khoác Bordeaux': '/static/images/hero-rail-bordeaux.jpg',
  'Bộ suit Gentleman': '/static/images/hero-rail-suit.jpg',
  'Áo trench xanh Ciel': '/static/images/hero-rail-ciel.jpg',
  'Đầm midi sơ mi Élise': '/static/images/hero-rail-elise.jpg',
  'Áo denim Daily': '/static/images/hero-rail-denim.jpg',
  'Đầm dạ hội Ruby': '/static/images/hero-rail-ruby.jpg',
  'Áo blazer kẻ Atelier': '/static/images/hero-rail-atelier.jpg',
};

async function loadPicks(): Promise<Product[]> {
  const found = await Promise.all(PICKS.map(name => api<ProductPage>(`/products?limit=3&q=${encodeURIComponent(name)}`)
    .then(page => page.items.find(p => p.name === name)).catch(() => undefined)));
  const items = found.filter((p): p is Product => !!p);
  if (items.length < COUNT) {
    const popular = await api<ProductPage>('/products?sort=popular&limit=12');
    for (const p of popular.items) if (items.length < COUNT && !items.some(x => x.id === p.id)) items.push(p);
  }
  return items;
}
/** Pixels of drag for one step, as a share of the stage width. */
const STEP_SHARE = 0.22;

/** A continuous place p (0 = centre, ±1 the neighbours, ±2 the outer pair) → the card's transform and look. */
function place(p: number): CSSProperties {
  const a = Math.min(Math.abs(p), 3);
  const s = Math.sign(p);
  // Proportions measured on the owner's picture: neighbours at 0.87 of the centre card's width, 88% tall and turned
  // about 40°; the outer pair at 1.4 widths, 78% tall, turned about 46° and hanging lower, so the outer edges recede as on a ring.
  const x = s * (a <= 1 ? 92 * a : a <= 2 ? 92 + 64 * (a - 1) : 156 + 30 * (a - 2));
  const scale = a <= 1 ? 1 - 0.12 * a : a <= 2 ? 0.88 - 0.1 * (a - 1) : 0.78 - 0.1 * (a - 2);
  const turn = s * (a <= 1 ? 40 * a : 40 + 6 * (Math.min(a, 2) - 1));
  // The centre card rises a little; the outer pair hangs lower, where the ring curves down towards its ends.
  const lift = a < 1 ? -14 * (1 - a) : a <= 2 ? 26 * (a - 1) : 26;
  return {
    transform: `translateX(${x.toFixed(2)}%) translateY(${lift.toFixed(1)}px) translateZ(${(-90 * Math.min(a, 2)).toFixed(1)}px) rotateY(${turn.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    zIndex: 10 - Math.round(a * 2),
    opacity: a <= 2.2 ? 1 : Math.max(0, 1 - (a - 2.2) / 0.6),
    '--dim': (Math.min(a, 2) * 0.05).toFixed(3),
  } as CSSProperties;
}

/** The shortest signed distance from `pos` to card i on a ring of n. */
function offset(i: number, pos: number, n: number) {
  let d = (((i - pos) % n) + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

export function HeroCarousel({ onSettled, total }: { onSettled?: () => void; total?: number } = {}) {
  const { showModal } = useApp();
  const { data, error, reload } = useAsync(loadPicks, []);
  useEffect(() => { if (data || error) onSettled?.(); }, [data, error, onSettled]);
  const items = useMemo(() => (data || []).slice(0, COUNT), [data]);

  return (
    <section className="hyma-hero" aria-labelledby="hyma-hero-title">
      <div className="container hyma-hero-inner">
        <div className="hyma-hero-copy">
          <span className="hyma-hero-eyebrow">HỲ.MA / tuyển tập mới</span>
          <h1 id="hyma-hero-title">Tủ đồ <br />của bạn, <br /><em>mở ra.</em></h1>
          <p>Những thiết kế được yêu thích nhất đang treo sẵn trên vòng treo. Kéo để xoay, chạm vào một món để xem kỹ.</p>
          <div className="hyma-hero-actions">
            <A className="button primary" href="/san-pham">Xem toàn bộ bộ sưu tập</A>
            <button type="button" className="button outline" data-studio-action="quiz" onClick={() => showModal(<StyleQuiz />, true)}>Tìm gu của tôi</button>
          </div>
          {/* Shortcuts to what HỲ.MA can do (the shipping/returns promises live in the strip under the campaign cards). */}
          <ul className="hyma-hero-benefits">
            <li><A href="/san-pham"><Icon name="grid" /><span><b>{total ? `${total} thiết kế` : 'Toàn bộ thiết kế'}</b>đang mở bán</span></A></li>
            <li><A href="/tim-bang-anh"><Icon name="camera" /><span><b>Tìm bằng ảnh</b>gặp món tương tự</span></A></li>
            <li><A href="/so-sanh"><Icon name="compare" /><span><b>So sánh thiết kế</b>chọn dễ hơn</span></A></li>
          </ul>
        </div>
        {error && !data
          ? <div className="hc hc-error"><LoadError what="thiết kế nổi bật" error={error} onRetry={reload} /></div>
          : <CenterCarousel items={data ? items : null} />}
      </div>
    </section>
  );
}

/** The brass ring in the rail drawing's own units (viewBox 1000 × 200): its centre line, which the hooks wrap around. */
const RING = { cx: 500, cy: 96, rx: 486, ry: 59 };

/**
 * One brass S hook of the owner's picture, in rail units (the rail tube is 6 thick), hanging from the rail centre (0, 0)
 * to the card's eyelet at (0, len):
 * - the top is a narrow, tall loop over the rail: up on the right, over the tube, down in front on the left, where its
 *   tip ends just below the tube;
 * - the wire runs down on the right, crosses to the left (the turn of the S),
 * - and closes into a lower link that passes through a round eyelet lying on the card's top edge.
 * The eyelet is split in its back and front halves so the link is drawn through it.
 */
function hookShape(len: number) {
  const l = Math.max(len, 24);
  const m = l * 0.52;            // the waist of the S, where the wire crosses from the top bowl to the lower link
  const f = (n: number) => n.toFixed(2);
  // Tip in front of the rail → over the tube → top bowl bulging right → waist → lower link bulging left, round through
  // the eyelet, and back up its right side to close just under the waist.
  const hook = `M-1.6 7.6L-1.9 .5C-1.9 -5.6 2.1 -5.6 2.2 .5`
    + `C2.5 ${f(m * 0.38)} 1.7 ${f(m * 0.84)} 0 ${f(m)}`
    + `C-1.8 ${f(m + (l - m) * 0.22)} -2.3 ${f(l - 6.6)} -2 ${f(l - 4)}`
    + `C-1.8 ${f(l + .4)} 1.8 ${f(l + .4)} 2 ${f(l - 4)}`
    + `C2.2 ${f(l - 7.4)} 1.6 ${f(m + 3)} .4 ${f(m + 1.6)}`;
  // The eyelet is its own ring on the card's top edge; the link only passes through its upper part.
  const eye = l + 1.2;
  return {
    hook,
    back: `M-2.9 ${f(eye)}A2.9 2.6 0 0 1 2.9 ${f(eye)}`,
    front: `M-2.9 ${f(eye)}A2.9 2.6 0 0 0 2.9 ${f(eye)}`,
  };
}

/** Hook length in rail units, about five times the tube, as on the picture (rail top to eyelet). */
const HOOK = 30;

/**
 * Hangs each card's hook on the ring. Every hook hangs plumb from the point of the ring's back arc straight above the
 * card's eyelet (the top-centre of the card as the browser projects it), so the hooks stay on the ring while the cards
 * turn, are dragged or the page resizes. Drawn into one SVG over the cards; positions are read from the layout, so no
 * hook is ever left floating beside the ring.
 * Each card also hangs at the hook's length below the ring (--hang, a small vertical shift corrected every frame), so
 * every hook keeps the short S shape of the picture wherever the card is on the ring and whatever the screen width.
 */
function useHooks(stage: React.RefObject<HTMLDivElement | null>, ring: React.RefObject<SVGEllipseElement | null>,
                  layer: React.RefObject<SVGSVGElement | null>, anchors: React.RefObject<(HTMLSpanElement | null)[]>, count: number) {
  const hang = useRef<number[]>([]);
  const draw = useCallback(() => {
    const st = stage.current, el = ring.current, svg = layer.current;
    const matrix = el?.getScreenCTM();
    if (!st || !el || !svg || !matrix) return;
    const box = st.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${box.width.toFixed(1)} ${box.height.toFixed(1)}`);
    const inverse = matrix.inverse();
    const unit = Math.hypot(matrix.a, matrix.b);          // screen pixels per rail unit: the hooks match the rail's thickness
    const groups = svg.querySelectorAll<SVGGElement>('.hc-hook');   // one per card, in card order (the <defs> is not one)
    anchors.current.forEach((anchor, i) => {
      const group = groups[i];
      if (!group) return;
      const card = anchor?.parentElement;
      if (!anchor || !card || !card.offsetHeight) { group.style.opacity = '0'; return; }
      const eye = anchor.getBoundingClientRect();
      const local = new DOMPoint(eye.left, eye.top).matrixTransform(inverse);
      const t = Math.max(-0.97, Math.min(0.97, (local.x - RING.cx) / RING.rx));
      const top = new DOMPoint(RING.cx + RING.rx * t, RING.cy - RING.ry * Math.sqrt(1 - t * t)).matrixTransform(matrix);
      const sx = top.x - box.left, sy = top.y - box.top, ex = eye.left - box.left, ey = eye.top - box.top;
      // Farther cards look smaller, so do their hooks.
      const size = unit * Math.min(1.05, Math.max(0.6, card.getBoundingClientRect().height / card.offsetHeight));
      // Raise or lower the card so that the hook keeps its length; half the error per frame settles in a few frames.
      const projected = card.getBoundingClientRect().height / card.offsetHeight;
      const error = (ey - sy) - HOOK * size;
      hang.current[i] = Math.max(-90, Math.min(60, (hang.current[i] ?? 0) - 0.5 * error / Math.max(projected, 0.3)));
      card.style.setProperty('--hang', `${hang.current[i].toFixed(1)}px`);
      const length = Math.hypot(ex - sx, ey - sy);
      const angle = Math.atan2(sx - ex, ey - sy) * 180 / Math.PI;
      group.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${angle.toFixed(2)}) scale(${size.toFixed(3)})`);
      const shape = hookShape(length / size);
      group.dataset.length = (length / size).toFixed(1);   // in rail units; read by the browser checks
      group.querySelectorAll('.hc-s').forEach(path => path.setAttribute('d', shape.hook));
      group.querySelectorAll('.hc-eye-back').forEach(path => path.setAttribute('d', shape.back));
      group.querySelectorAll('.hc-eye-front').forEach(path => path.setAttribute('d', shape.front));
      group.style.opacity = getComputedStyle(card).opacity;
    });
  }, [stage, ring, layer, anchors, hang]);

  // While the cards glide to a new place (0.8 s transition) the hooks follow them frame by frame, then stop.
  const burst = useCallback((ms: number) => {
    const until = performance.now() + ms;
    let frame = 0;
    const tick = () => { draw(); if (performance.now() < until) frame = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [draw]);

  useEffect(() => {
    const st = stage.current;
    if (!st || !count) return;
    const stop = burst(3000);                               // first paint, fonts and the page's opening reveal
    const observer = new ResizeObserver(() => draw());
    observer.observe(st);
    return () => { stop(); observer.disconnect(); };
  }, [stage, count, burst, draw]);
  return burst;
}

function CenterCarousel({ items }: { items: Product[] | null }) {
  const n = items?.length ?? 0;
  const [active, setActive] = useState(START);
  const [drag, setDrag] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGEllipseElement>(null);
  const hookLayer = useRef<SVGSVGElement>(null);
  const anchors = useRef<(HTMLSpanElement | null)[]>([]);
  const burst = useHooks(stage, ring, hookLayer, anchors, n);
  const grip = useRef<{ x: number; step: number; moved: boolean; id: number } | null>(null);
  const justDragged = useRef(false);
  const turn = (by: number) => { if (n) setActive(a => (((a + by) % n) + n) % n); };
  // Every move of the cards (a turn, each step of a drag) is followed by the hooks until the cards come to rest.
  useLayoutEffect(() => burst(1100), [active, drag, held, burst]);

  if (!items) {
    return (
      // Same children in the same order as the loaded carousel (stage, bar), so React keeps them and nothing moves.
      <div className="hc" aria-busy="true">
        <div className="hc-stage">
          <Rail />
          <div className="hc-floor" aria-hidden="true" />
          <div className="hc-track">{[-1, 0, 1].map(p => <div key={p} className="hc-card skeleton" style={place(p)} />)}</div>
        </div>
        {/* Same height as the bar that comes with the designs, so nothing below moves when they arrive (CLS). */}
        <div className="hc-bar" aria-hidden="true" />
        <p className="visually-hidden" role="status">Đang tải thiết kế nổi bật…</p>
      </div>
    );
  }
  if (!n) {
    return (
      <div className="hc"><div className="hc-stage"><Rail /><div className="hc-floor" aria-hidden="true" /><div className="hc-track">
        <A className="hc-card is-center" href="/san-pham" style={place(0)} aria-label="Khám phá bộ sưu tập">
          <Img src="/static/images/wardrobe.jpg" alt="" width={480} height={640} sizes="(max-width: 900px) 50vw, 22vw" />
        </A>
      </div></div><div className="hc-bar" aria-hidden="true" /></div>
    );
  }

  const pos = active - drag;
  const current = items[active];
  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !stage.current) return;
    grip.current = { x: event.clientX, step: Math.max(120, stage.current.clientWidth * STEP_SHARE), moved: false, id: event.pointerId };
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (!g) return;
    const dx = event.clientX - g.x;
    if (!g.moved && Math.abs(dx) > 6) {
      g.moved = true; setHeld(true);
      event.currentTarget.setPointerCapture(g.id);
    }
    if (g.moved) setDrag(dx / g.step);
  };
  const up = () => {
    const g = grip.current;
    grip.current = null;
    if (!g?.moved) return;
    justDragged.current = true;
    window.setTimeout(() => { justDragged.current = false; }, 0);
    setActive(a => (((a - Math.round(drag)) % n) + n) % n);
    setDrag(0); setHeld(false);
  };
  const key = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); turn(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); turn(1); }
  };
  const pick = (event: ReactMouseEvent, i: number, centre: boolean) => {
    if (justDragged.current) { event.preventDefault(); return; }
    if (!centre) { event.preventDefault(); setActive(i); }
  };

  return (
    <div className={`hc ${held ? 'is-held' : ''}`.trim()}
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
      <div className="hc-stage" ref={stage} tabIndex={0} role="group" aria-roledescription="carousel" aria-label="Thiết kế được yêu thích nhất. Dùng phím mũi tên trái phải để xoay."
        onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={event => event.preventDefault()}>
        <Rail ringRef={ring} />
        <div className="hc-floor" aria-hidden="true" />
        <div className="hc-track">
          {items.map((p, i) => {
            const d = offset(i, pos, n);
            const centre = Math.round(offset(i, active, n)) === 0;
            const hidden = Math.abs(d) > 2.4;
            return (
              <A key={p.id} href={`/san-pham/${p.id}`} className={`hc-card ${centre ? 'is-center' : ''}`.trim()} style={place(d)}
                aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : undefined}
                aria-label={centre ? `${p.name}, ${money(priceNow(p))}. Xem chi tiết` : `Đưa ${p.name} vào giữa`} onClick={event => pick(event, i, centre)}>
                <span className="hc-anchor" aria-hidden="true" ref={el => { anchors.current[i] = el; }} />
                <Img src={ART[p.name] ?? p.thumbnail} alt="" width={480} height={640} loading={Math.abs(offset(i, 0, n)) <= 1 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : undefined} sizes="(max-width: 900px) 52vw, 22vw" />
              </A>
            );
          })}
        </div>
        <svg className="hc-hooks" ref={hookLayer} aria-hidden="true" focusable="false">
          {items.map(p => (
            // Back half of the eyelet, the S hook (shadow, dark edge, bronze, highlight), then the eyelet's front half.
            <g key={p.id} className="hc-hook">
              <path className="hc-eye-back hc-edge" /><path className="hc-eye-back hc-metal" />
              <path className="hc-s hc-shade" /><path className="hc-s hc-edge" /><path className="hc-s hc-metal" /><path className="hc-s hc-shine" />
              <path className="hc-eye-front hc-edge" /><path className="hc-eye-front hc-metal" /><path className="hc-eye-front hc-shine" />
            </g>
          ))}
        </svg>
      </div>
      <div className="hc-bar">
        <span className="hc-hint" aria-hidden="true"><span className="hc-hint-gesture"><Icon name="arrow" /><Icon name="hand" /><Icon name="arrow" /></span><span>Kéo để xoay vòng treo</span></span>
        <A className="hc-current" href={`/san-pham/${current.id}`} aria-live={paused ? 'polite' : 'off'}>
          <b>{current.name}</b><i aria-hidden="true" /><span>{money(priceNow(current))}</span>
        </A>
        <div className="hc-dots" role="group" aria-label="Chọn thiết kế">
          {items.map((p, i) => <button key={p.id} type="button" aria-label={`${i + 1}: ${p.name}`} aria-current={i === active || undefined} onClick={() => setActive(i)} />)}
        </div>
        <div className="hc-arrows">
          <button type="button" className="hc-arrow prev" aria-label="Thiết kế trước" onClick={() => turn(-1)}><Icon name="arrow" /></button>
          <button type="button" className="hc-arrow" aria-label="Thiết kế tiếp theo" onClick={() => turn(1)}><Icon name="arrow" /></button>
        </div>
      </div>
    </div>
  );
}

/** The brass rail the designs hang from: an ellipse seen from slightly above, held by two wires. */
function Rail({ ringRef }: { ringRef?: React.Ref<SVGEllipseElement> } = {}) {
  return (
    <svg className="hc-rail" viewBox="0 0 1000 200" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hc-brass-v" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7d5a3a" /><stop offset=".45" stopColor="#d9b48a" /><stop offset="1" stopColor="#8a6542" />
        </linearGradient>
        <linearGradient id="hc-brass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8a6542" /><stop offset=".3" stopColor="#c8a27a" /><stop offset=".55" stopColor="#efd9bb" />
          <stop offset=".75" stopColor="#c09670" /><stop offset="1" stopColor="#7d5a3a" />
        </linearGradient>
      </defs>
      <line x1="160" y1="-900" x2="160" y2="56" className="hc-wire" />
      <line x1="840" y1="-900" x2="840" y2="56" className="hc-wire" />
      <ellipse cx={RING.cx} cy={RING.cy} rx={RING.rx} ry={RING.ry} fill="none" stroke="#6e4f33" strokeOpacity=".28" strokeWidth="8" transform="translate(0 3)" />
      <ellipse ref={ringRef} cx={RING.cx} cy={RING.cy} rx={RING.rx} ry={RING.ry} fill="none" stroke="url(#hc-brass)" strokeWidth="6" />
      <ellipse cx={RING.cx} cy={RING.cy - 1.8} rx={RING.rx} ry={RING.ry} fill="none" stroke="#fff6ea" strokeOpacity=".75" strokeWidth="1.2" />
    </svg>
  );
}
