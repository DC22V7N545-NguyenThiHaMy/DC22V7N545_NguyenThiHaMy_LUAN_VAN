import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { calmRoute } from '../format';
import { registerCurtain } from '../hooks/transition';
import { cssColor, allow3D } from '../three/support';

/** Remove the static loading curtain from react.html once the shop can show its first page: it is pulled open. */
export function openPreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader || preloader.classList.contains('is-open')) return;
  preloader.classList.add('is-open');
  const remove = () => preloader.remove();
  // Opening straight onto checkout, sign-in, orders or the admin: the page appears at once, without the curtain.
  if (calmRoute() || !allow3D()) remove();
  else setTimeout(remove, 1100);
}

/** After the load event: time for the photos that arrive with the first API answers to come in first. */
const SETTLE_MS = 3000;

/**
 * The fitting-room curtain used between pages. Its WebGL scene loads once the first page has settled (or as soon as
 * the visitor heads for a link), then registers with the router; until then (or without WebGL / with reduced motion)
 * pages cross-fade instead.
 */
export function CurtainLayer() {
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // WebGL is fetched only once the visitor is on a shopping page; checkout, account and admin never load it.
  const calm = calmRoute(useLocation().pathname);
  // Latches on: once a shopping page has been shown, the scene stays wanted (React's "adjust state while rendering").
  const [ready, setReady] = useState(!calm);
  if (!calm && !ready) setReady(true);

  useEffect(() => {
    // Checked in this order so a calm page does not even probe for WebGL.
    if (!ready || !allow3D()) return;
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
    // On a slow phone line the scene (about 135 KB) would compete with the page's own photos, so it waits until the
    // page has loaded and settled, unless the visitor reaches for a link or a key first: then it starts at once.
    let started = false;
    let idle = 0;
    let wait = 0;
    const begin = () => {
      if (started) return;
      started = true;
      forget();
      start();
    };
    const onLoad = () => {
      wait = window.setTimeout(() => {
        idle = window.requestIdleCallback ? window.requestIdleCallback(begin, { timeout: 2000 }) : window.setTimeout(begin, 0);
      }, SETTLE_MS);
    };
    const nearLink = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) begin();
    };
    function forget() {
      window.removeEventListener('load', onLoad);
      document.removeEventListener('pointerover', nearLink);
      document.removeEventListener('pointerdown', begin);
      document.removeEventListener('keydown', begin);
    }
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad, { once: true });
    document.addEventListener('pointerover', nearLink, { passive: true });
    document.addEventListener('pointerdown', begin, { passive: true });
    document.addEventListener('keydown', begin);
    return () => {
      cancelled = true;
      forget();
      window.clearTimeout(wait);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else window.clearTimeout(idle);
      registerCurtain(null);
      dispose();
    };
  }, [ready]);

  return (
    <div ref={layer} className="curtain-layer" data-state="open" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="curtain-mark"><span className="logo-thin">NÉ</span><span className="logo-bold">RA</span><span className="brand-star">✳</span></div>
    </div>
  );
}
