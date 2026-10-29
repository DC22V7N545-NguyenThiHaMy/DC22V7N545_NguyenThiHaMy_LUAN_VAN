import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context';
import { money } from '../format';
import { Icon } from '../icons';
import type { Garment } from '../three/garment';
import type { Ring, RingItem } from '../three/ring';
import { use3D } from '../three/support';
import type { Product } from '../types';
import { A } from './common';
import { optimizedUrl } from './Img';

/**
 * Product photo as draped fabric (product page). The plain <img> stays underneath for layout, SEO and the no-WebGL case;
 * it is hidden only once the 3D panel has its texture.
 */
export function GarmentStage({ src, onPress }: { src: string; onPress: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!use3D() || !host.current) return;
    let garment: Garment | null = null;
    let disposed = false;
    import('../three/garment').then(({ Garment }) => {
      if (disposed || !host.current) return;
      garment = new Garment(host.current, optimizedUrl(src, 960), () => setReady(true), onPress);
    }).catch(() => undefined);
    return () => { disposed = true; garment?.dispose(); setReady(false); };
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} className={`garment-stage ${ready ? 'is-ready' : ''}`.trim()} aria-hidden="true" />;
}

/** The for-you picks on a turning ring. Returns null without WebGL / with reduced motion so the page keeps its still portraits. */
export function RingStage({ products }: { products: Product[] }) {
  const { go } = useApp();
  const host = useRef<HTMLDivElement>(null);
  const ring = useRef<Ring | null>(null);
  const [front, setFront] = useState<RingItem | null>(null);
  const [live] = useState(use3D);
  const key = products.map(p => p.id).join(',');
  useEffect(() => {
    if (!live || !host.current || !products.length) return;
    let disposed = false;
    const items: RingItem[] = products.map(p => ({ id: p.id, name: p.name, price: money(p.price), texture: optimizedUrl(p.thumbnail) }));
    import('../three/ring').then(({ Ring }) => {
      if (disposed || !host.current) return;
      ring.current = new Ring(host.current, items, setFront, item => go(`/san-pham/${item.id}`));
    }).catch(() => undefined);
    return () => { disposed = true; ring.current?.dispose(); ring.current = null; };
  }, [key, live]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!live) return null;
  return (
    <div className="ring-stage">
      <div ref={host} className="ring-canvas" aria-hidden="true" />
      <div className="ring-footer">
        <p aria-live="polite">{front ? <><A href={`/san-pham/${front.id}`}>{front.name}</A><span>{front.price}</span></> : 'Kéo để xoay vòng tuyển chọn.'}</p>
        <div className="wardrobe-nudge">
          <button type="button" aria-label="Món trước" onClick={() => ring.current?.step(1)}><Icon name="arrow" /></button>
          <button type="button" aria-label="Món tiếp theo" onClick={() => ring.current?.step(-1)}><Icon name="arrow" /></button>
        </div>
      </div>
    </div>
  );
}
