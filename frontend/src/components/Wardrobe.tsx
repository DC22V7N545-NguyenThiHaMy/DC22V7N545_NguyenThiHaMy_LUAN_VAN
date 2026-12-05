import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context';
import { money, priceNow } from '../format';
import { Icon } from '../icons';
import type { Rack, RackItem } from '../three/rack';
import { cssColor } from '../three/support';
import type { Product } from '../types';
import { A } from './common';
import { optimizedUrl } from './Img';


/**
 * The oval 3D clothes rail (opt-in). Drag or flick to turn it; it coasts and stops on a garment. With a mouse, hovering
 * lifts a garment and offers "Khám phá thiết kế"; a click opens it. A finger opens the front garment.
 */
export function RackStage({ products, onFail }: { products: Product[]; onFail: () => void }) {
  const { go } = useApp();
  const stage = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const rack = useRef<Rack | null>(null);
  const [front, setFront] = useState<{ item: RackItem; index: number } | null>(null);
  // The display turns by itself; announce the front garment only once the visitor is driving it.
  const [driven, setDriven] = useState(false);
  const frontIndex = useRef(0);
  const items = useMemo<RackItem[]>(() => products.map(p => ({ id: p.id, name: p.name, price: money(priceNow(p)), texture: optimizedUrl(p.thumbnail) })), [products]);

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
