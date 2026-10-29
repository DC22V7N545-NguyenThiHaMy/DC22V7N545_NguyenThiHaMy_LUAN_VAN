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

/**
 * Home-page opening: the most-loved designs hang on a 3D clothes rail. Drag to slide along it, hover to lift a garment,
 * click to open it. Without WebGL or with reduced motion the same rail is drawn in HTML as a still, scrollable row.
 */
export function Wardrobe() {
  const { go, showModal } = useApp();
  const { data } = useAsync(() => api<ProductPage>('/products?sort=popular&limit=12'), []);
  const stage = useRef<HTMLDivElement>(null);
  const rack = useRef<Rack | null>(null);
  const [hovered, setHovered] = useState<RackItem | null>(null);
  const [mode, setMode] = useState<'3d' | 'still'>(() => (use3D() ? '3d' : 'still'));
  const items = useMemo<RackItem[]>(() => (data?.items || []).map(p => ({ id: p.id, name: p.name, price: money(p.price), texture: optimizedUrl(p.thumbnail) })), [data]);

  useEffect(() => {
    if (!items.length || mode !== '3d' || !stage.current) return;
    let disposed = false;
    const build = () => import('../three/rack').then(({ Rack }) => {
      if (disposed || !stage.current) return;
      rack.current?.dispose();
      rack.current = new Rack(stage.current, items, { onHover: setHovered, onOpen: item => go(`/san-pham/${item.id}`) }, cssColor('--ink', '#1c1b1a'));
    }).catch(() => setMode('still'));
    void build();
    // The rail is drawn in the text colour, so it is rebuilt when the theme flips.
    const theme = new MutationObserver(() => void build());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { disposed = true; theme.disconnect(); rack.current?.dispose(); rack.current = null; };
  }, [items, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="wardrobe" aria-labelledby="wardrobe-title">
      <div className="wardrobe-copy">
        <h2 id="wardrobe-title" className="wardrobe-title">Tủ đồ của bạn, mở ra.</h2>
        <p>Những thiết kế được yêu thích nhất đang treo sẵn. Kéo thanh treo để lướt qua, chạm vào một món để xem kỹ.</p>
        <div className="wardrobe-actions">
          <A className="button primary" href="/san-pham">Xem toàn bộ bộ sưu tập</A>
          <button className="button outline" data-studio-action="quiz" onClick={() => showModal(<StyleQuiz />, true)}>Tìm gu của tôi</button>
        </div>
      </div>
      <div className={`wardrobe-stage wardrobe-${mode}`} ref={stage}>
        {mode === 'still' && (
          <ul className="wardrobe-row">
            {items.map(item => (
              <li key={item.id}>
                <A href={`/san-pham/${item.id}`} aria-label={`${item.name}, ${item.price}`}><Img src={data!.items.find(p => p.id === item.id)!.thumbnail} alt="" width={240} height={320} sizes="200px" /></A>
              </li>
            ))}
          </ul>
        )}
        <div className="wardrobe-footer">
          <p className="wardrobe-caption" aria-live="polite">{hovered ? <><b>{hovered.name}</b><span>{hovered.price}</span></> : mode === '3d' ? 'Kéo để lướt, chạm để xem.' : 'Lướt ngang để xem thêm.'}</p>
          {mode === '3d' && (
            <div className="wardrobe-nudge">
              <button type="button" aria-label="Lướt về phía trước" onClick={() => rack.current?.nudge(1)}><Icon name="arrow" /></button>
              <button type="button" aria-label="Lướt tiếp" onClick={() => rack.current?.nudge(-1)}><Icon name="arrow" /></button>
            </div>
          )}
        </div>
      </div>
      {mode === '3d' && (
        // Keyboard and screen-reader route to the same garments the canvas shows.
        <ul className="visually-hidden">{items.map(item => <li key={item.id}><A href={`/san-pham/${item.id}`}>{item.name}, {item.price}</A></li>)}</ul>
      )}
    </section>
  );
}
