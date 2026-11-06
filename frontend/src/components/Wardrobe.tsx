import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context';
import { money } from '../format';
import { useAsync } from '../hooks/useAsync';
import { Icon } from '../icons';
import type { Rack, RackItem } from '../three/rack';
import { cssColor, use3D } from '../three/support';
import type { ProductPage } from '../types';
import { A } from './common';
import { Img, optimizedUrl } from './Img';
import { StyleQuiz } from './modals';

/** A clothes rail holds clothes: shoes and bags stay off it, which also keeps the photos in one register. */
const RAIL_SIZE = 10;

/**
 * Home-page opening: the most-loved garments hang around an oval 3D clothes rail. Drag or flick to turn it; it coasts and
 * stops on a garment. The details of the front garment sit under the rail. With a mouse, hovering lifts a garment and
 * offers "Khám phá thiết kế"; a click opens it. A finger opens the front garment and brings any other round first.
 * Without WebGL or with reduced motion the same garments are drawn in HTML as a still, scrollable row.
 */
export function Wardrobe() {
  const { go, showModal } = useApp();
  const { data } = useAsync(() => api<ProductPage>('/products?sort=popular&limit=24'), []);
  const stage = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const rack = useRef<Rack | null>(null);
  const [front, setFront] = useState<{ item: RackItem; index: number } | null>(null);
  // The display turns by itself; announce the front garment only once the visitor is driving it.
  const [driven, setDriven] = useState(false);
  const frontIndex = useRef(0);
  const [mode, setMode] = useState<'3d' | 'still'>(() => (use3D() ? '3d' : 'still'));
  const products = useMemo(() => (data?.items || []).filter(p => p.gender !== 'Phụ kiện').slice(0, RAIL_SIZE), [data]);
  const items = useMemo<RackItem[]>(() => products.map(p => ({ id: p.id, name: p.name, price: money(p.price), texture: optimizedUrl(p.thumbnail) })), [products]);

  useEffect(() => {
    if (!items.length || mode !== '3d' || !stage.current) return;
    let disposed = false;
    const build = () => import('../three/rack').then(({ Rack }) => {
      if (disposed || !stage.current) return;
      rack.current?.dispose();
      rack.current = new Rack(stage.current, items, {
        onFront: (item, index) => { frontIndex.current = index; setFront({ item, index }); },
        onOpen: item => go(`/san-pham/${item.id}`),
      }, { rail: cssColor('--brand', cssColor('--ink', '#1c1b1a')), ground: cssColor('--bg', '#ffffff') }, { start: frontIndex.current, label: label.current });
    }).catch(() => setMode('still'));
    void build();
    // Rail and distance haze take the theme's colours, so the scene is rebuilt (on the same garment) when the theme flips.
    const theme = new MutationObserver(() => void build());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { disposed = true; theme.disconnect(); rack.current?.dispose(); rack.current = null; };
  }, [items, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const turn = (direction: number) => { setDriven(true); rack.current?.nudge(direction); };
  return (
    <section className="wardrobe" aria-labelledby="wardrobe-title">
      <div className="wardrobe-copy">
        <h2 id="wardrobe-title" className="wardrobe-title">Tủ đồ của bạn, mở ra.</h2>
        <p>Những thiết kế được yêu thích nhất đang treo sẵn trên vòng treo. Kéo để xoay, chạm vào món ở giữa để xem kỹ.</p>
        <div className="wardrobe-actions">
          <A className="button primary" href="/san-pham">Xem toàn bộ bộ sưu tập</A>
          <button className="button outline" data-studio-action="quiz" onClick={() => showModal(<StyleQuiz />, true)}>Tìm gu của tôi</button>
        </div>
      </div>
      <div className={`wardrobe-stage wardrobe-${mode}`} ref={stage} onPointerDown={() => setDriven(true)}>
        {mode === 'still' ? (
          <>
            <ul className="wardrobe-row">
              {products.map(p => (
                <li key={p.id}>
                  <A href={`/san-pham/${p.id}`} aria-label={`${p.name}, ${money(p.price)}`}><Img src={p.thumbnail} alt="" width={240} height={320} sizes="200px" /></A>
                </li>
              ))}
            </ul>
            <div className="wardrobe-footer"><p className="wardrobe-caption">Lướt ngang để xem thêm.</p></div>
          </>
        ) : (
          <>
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
          </>
        )}
      </div>
      {mode === '3d' && (
        // Keyboard and screen-reader route to the same garments the canvas shows.
        <ul className="visually-hidden">{items.map(item => <li key={item.id}><A href={`/san-pham/${item.id}`}>{item.name}, {item.price}</A></li>)}</ul>
      )}
    </section>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
