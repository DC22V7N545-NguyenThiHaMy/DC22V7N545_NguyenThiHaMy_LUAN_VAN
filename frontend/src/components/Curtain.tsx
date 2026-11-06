import { useEffect, useRef } from 'react';
import { registerCurtain } from '../hooks/transition';
import { cssColor, use3D } from '../three/support';

/** Remove the static loading curtain from react.html once the shop can show its first page: it is pulled open. */
export function openPreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader || preloader.classList.contains('is-open')) return;
  preloader.classList.add('is-open');
  const remove = () => preloader.remove();
  if (!use3D()) remove();
  else setTimeout(remove, 1100);
}

/**
 * The fitting-room curtain used between pages. Its WebGL scene loads when the browser is idle after the first page,
 * then registers with the router; until then (or without WebGL / with reduced motion) pages cross-fade instead.
 */
export function CurtainLayer() {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!use3D()) return;
    let cancelled = false;
    let dispose = () => {};
    const start = () => {
      import('../three/curtain').then(({ Curtain }) => {
        if (cancelled || !canvas.current || !layer.current) return;
        // Same leather as the loading curtain in react.html (tokens from the theme).
        const curtain = new Curtain(canvas.current, cssColor('--velvet', '#2a2622'), cssColor('--velvet-sheen', '#d8c8b5'));
        const el = layer.current;
        registerCurtain({
          close: async () => { el.dataset.state = 'closing'; await curtain.to(1, 620); el.dataset.state = 'closed'; },
          open: async () => { el.dataset.state = 'opening'; await curtain.to(0, 760); el.dataset.state = 'open'; },
        });
        dispose = () => curtain.dispose();
      }).catch(() => undefined); // no curtain: navigation simply cross-fades
    };
    const idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 2000 }) : window.setTimeout(start, 800);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else window.clearTimeout(idle);
      registerCurtain(null);
      dispose();
    };
  }, []);

  return (
    <div ref={layer} className="curtain-layer" data-state="open" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="curtain-mark"><span className="logo-thin">NÉ</span><span className="logo-bold">RA</span><span className="brand-star">✳</span></div>
    </div>
  );
}
