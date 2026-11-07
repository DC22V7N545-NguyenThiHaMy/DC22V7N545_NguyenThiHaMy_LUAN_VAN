import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { api } from '../api';
import { useApp } from '../context';
import { money, motionAllowed } from '../format';
import { useAsync } from '../hooks/useAsync';
import { Icon } from '../icons';
import type { Rack, RackItem } from '../three/rack';
import { cssColor, allow3D } from '../three/support';
import type { Product, ProductPage } from '../types';
import { A, LoadError } from './common';
import { Img, optimizedUrl } from './Img';
import { StyleQuiz } from './modals';

/** A clothes rail holds clothes: shoes and bags stay off it, which also keeps the photos in one register. */
const RAIL_SIZE = 10;
/** Largest drift of each photo layer, back to front, in px (document §12: home hero moves about 8–12 px, no rotation). */
const DEPTH = [4, 8, 12];

/**
 * Home-page opening. By default an editorial stack: three of the most-loved designs as layered photos that drift a few
 * pixels with a mouse pointer (CSS perspective; nothing moves on touch, with reduced motion or for keyboard users).
 * The 3D clothes rail is opt-in: three.js is downloaded only when the visitor asks for it, and only where WebGL and
 * motion are available. Both views reach the same designs through ordinary links.
 */
export function Wardrobe() {
  const { showModal } = useApp();
  const { data, error, reload } = useAsync(() => api<ProductPage>('/products?sort=popular&limit=24'), []);
  const [mode, setMode] = useState<'editorial' | '3d'>('editorial');
  const [can3D] = useState(allow3D);
  const products = useMemo(() => (data?.items || []).filter(p => p.gender !== 'Phụ kiện').slice(0, RAIL_SIZE), [data]);

  return (
    <section className={`wardrobe hero-${mode}`} aria-labelledby="wardrobe-title">
      <div className="wardrobe-copy">
        <span className="small-label">NÉRA · THIẾT KẾ ĐƯỢC YÊU THÍCH NHẤT</span>
        <h1 id="wardrobe-title" className="wardrobe-title">Tủ đồ của bạn, mở ra.</h1>
        <p>Những thiết kế được quan tâm nhiều nhất, tuyển chọn mỗi ngày. Kể NÉRA nghe gu của bạn để nhận gợi ý đúng ý hơn.</p>
        <div className="wardrobe-actions">
          <A className="button primary" href="/san-pham">Xem toàn bộ bộ sưu tập</A>
          <button className="button outline" data-studio-action="quiz" onClick={() => showModal(<StyleQuiz />, true)}>Tìm gu của tôi</button>
        </div>
        {can3D && products.length >= 3 && (
          <button type="button" className="hero-mode-toggle" aria-pressed={mode === '3d'} onClick={() => setMode(m => (m === '3d' ? 'editorial' : '3d'))}>
            <Icon name={mode === '3d' ? 'grid' : 'sparkles'} /> {mode === '3d' ? 'Xem dạng ảnh' : 'Xem vòng treo 3D'}
          </button>
        )}
      </div>
      {error && !data ? (
        <div className="hero-stack hero-stack-error"><LoadError what="thiết kế nổi bật" error={error} onRetry={reload} /></div>
      ) : mode === '3d' ? (
        <RackStage products={products} onFail={() => setMode('editorial')} />
      ) : (
        <EditorialStack products={data ? products.slice(0, 3) : null} />
      )}
    </section>
  );
}

/** Three photos at three depths. The drift is a CSS translate driven by two custom properties, eased in 200 ms. */
function EditorialStack({ products }: { products: Product[] | null }) {
  const stack = useRef<HTMLDivElement>(null);
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    // A real mouse only: touch and pen do not get a hover effect, and reduced motion keeps the photos still.
    if (event.pointerType !== 'mouse' || !motionAllowed()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    let x = (event.clientX - rect.left) / rect.width - 0.5;
    let y = (event.clientY - rect.top) / rect.height - 0.5;
    // Clamp to a circle so a corner is no further than an edge: the front photo never moves more than 12 px in total.
    const reach = Math.hypot(x, y) * 2;
    if (reach > 1) { x /= reach; y /= reach; }
    event.currentTarget.style.setProperty('--hero-x', x.toFixed(3));
    event.currentTarget.style.setProperty('--hero-y', y.toFixed(3));
  };
  const leave = () => {
    stack.current?.style.removeProperty('--hero-x');
    stack.current?.style.removeProperty('--hero-y');
  };
  if (!products) {
    return (
      <div className="hero-stack" aria-busy="true">
        <p className="visually-hidden" role="status">Đang tải thiết kế nổi bật…</p>
        {DEPTH.map((_, i) => <div key={i} className={`hero-layer hero-layer-${i} skeleton`} />)}
      </div>
    );
  }
  // Empty catalog: one editorial photo instead of three empty frames.
  const layers = products.length
    ? products.map(p => ({ key: p.id, href: `/san-pham/${p.id}`, src: p.thumbnail, label: `${p.name}, ${money(p.price)}`, name: p.name, price: money(p.price) }))
    : [{ key: 0, href: '/san-pham', src: '/static/images/wardrobe.jpg', label: 'Khám phá bộ sưu tập', name: '', price: '' }];
  return (
    <div className="hero-stack" ref={stack} onPointerMove={move} onPointerLeave={leave}>
      {layers.map((layer, i) => (
        <A key={layer.key} href={layer.href} className={`hero-layer hero-layer-${i}`} style={{ '--depth': DEPTH[i] } as CSSProperties} aria-label={layer.label}>
          <Img src={layer.src} alt="" width={480} height={600} loading={i ? 'lazy' : 'eager'} fetchPriority={i ? undefined : 'high'} sizes="(max-width: 900px) 60vw, 30vw" />
          {i === layers.length - 1 && layer.name && <span className="hero-tag" aria-hidden="true"><b>{layer.name}</b>{layer.price}</span>}
        </A>
      ))}
    </div>
  );
}

/**
 * The oval 3D clothes rail (opt-in). Drag or flick to turn it; it coasts and stops on a garment. With a mouse, hovering
 * lifts a garment and offers "Khám phá thiết kế"; a click opens it. A finger opens the front garment.
 */
function RackStage({ products, onFail }: { products: Product[]; onFail: () => void }) {
  const { go } = useApp();
  const stage = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const rack = useRef<Rack | null>(null);
  const [front, setFront] = useState<{ item: RackItem; index: number } | null>(null);
  // The display turns by itself; announce the front garment only once the visitor is driving it.
  const [driven, setDriven] = useState(false);
  const frontIndex = useRef(0);
  const items = useMemo<RackItem[]>(() => products.map(p => ({ id: p.id, name: p.name, price: money(p.price), texture: optimizedUrl(p.thumbnail) })), [products]);

  useEffect(() => {
    if (!items.length || !stage.current) return;
    let disposed = false;
    const build = () => import('../three/rack').then(({ Rack }) => {
      if (disposed || !stage.current) return;
      rack.current?.dispose();
      rack.current = new Rack(stage.current, items, {
        onFront: (item, index) => { frontIndex.current = index; setFront({ item, index }); },
        onOpen: item => go(`/san-pham/${item.id}`),
      }, { rail: cssColor('--brand', cssColor('--ink', '#1c1b1a')), ground: cssColor('--bg', '#ffffff') }, { start: frontIndex.current, label: label.current });
    }).catch(onFail);
    void build();
    // Rail and distance haze take the theme's colours, so the scene is rebuilt (on the same garment) when the theme flips.
    const theme = new MutationObserver(() => void build());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { disposed = true; theme.disconnect(); rack.current?.dispose(); rack.current = null; };
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const turn = (direction: number) => { setDriven(true); rack.current?.nudge(direction); };
  return (
    <>
      <div className="wardrobe-stage wardrobe-3d" ref={stage} onPointerDown={() => setDriven(true)}>
        <span className="wardrobe-explore" ref={label} data-show="false" aria-hidden="true">Khám phá thiết kế <Icon name="arrow" /></span>
        <div className="wardrobe-footer">
          <button type="button" className="wardrobe-arrow wardrobe-prev" aria-label="Món trước" onClick={() => turn(1)}><Icon name="arrow" /></button>
          <div className="wardrobe-info" aria-live={driven ? 'polite' : 'off'}>
            {front ? (
              <>
                <span className="wardrobe-count">{pad(front.index + 1)} / {pad(items.length)}</span>
                <p className="wardrobe-name">{front.item.name}</p>
                <div className="wardrobe-meta">
                  <span className="wardrobe-price">{front.item.price}</span>
                  <A className="wardrobe-cta" href={`/san-pham/${front.item.id}`}>Xem chi tiết <Icon name="arrow" /></A>
                </div>
              </>
            ) : <p className="wardrobe-hint">Kéo để xoay vòng treo.</p>}
          </div>
          <button type="button" className="wardrobe-arrow" aria-label="Món tiếp theo" onClick={() => turn(-1)}><Icon name="arrow" /></button>
        </div>
      </div>
      {/* Keyboard and screen-reader route to the same garments the canvas shows. */}
      <ul className="visually-hidden">{items.map(item => <li key={item.id}><A href={`/san-pham/${item.id}`}>{item.name}, {item.price}</A></li>)}</ul>
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
