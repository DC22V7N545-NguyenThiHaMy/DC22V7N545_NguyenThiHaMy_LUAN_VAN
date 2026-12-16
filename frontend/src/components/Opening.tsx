import { useEffect, useRef } from 'react';
import { calmRoute, motionAllowed } from '../lib/format';
import { registerVeil } from '../lib/transition';

// Parallax reveal. The espresso silk drifts, then recedes as it fades. Under it the hero wash, the hanging designs and
// the words travel different distances (plus.css), then the rest of the page rises line by line (modern.css).
// Keyed on html.hyma-opening. Calm pages and reduced motion show the page at once.

/** Veil timings; they match the transitions in modern.css (motion spec: 700–1200 ms to open, a quick close). */
export const VEIL_OPEN_MS = 700;
export const VEIL_CLOSE_MS = 300;
/** Shortest time the first-load veil (frame, wordmark and tagline) is on screen, counted from the start of the page load:
 * long enough for the intro to finish (editorial.css, 26/11/2026: the wordmark's outline is traced, then filled, then the
 * hairline and the tagline, about 2.3 s from the first paint). */
export const MIN_VEIL_MS = 2700;
/** How long html.hyma-opening stays on: the sequence takes about 1.7 s, and photos that arrive later still join in. */
export const OPENING_MS = 2800;

let openingTimer = 0;
const wait = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });

/** Plays the reveal on the page under the veil. Calm pages (checkout, account, admin…) and reduced motion skip it. */
export function playOpening() {
  if (!motionAllowed() || calmRoute()) return;
  const root = document.documentElement;
  // Removed and re-added with a reflow in between, so the animations start again on the way back home.
  root.classList.remove('hyma-opening');
  void root.offsetWidth;
  root.classList.add('hyma-opening');
  window.clearTimeout(openingTimer);
  openingTimer = window.setTimeout(() => root.classList.remove('hyma-opening'), OPENING_MS);
}

/** Lifts the loading veil from react.html once the first page is ready, revealing the page beneath it. */
export function openPreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader || preloader.classList.contains('is-open') || preloader.dataset.waiting) return;
  // Opening straight onto checkout, sign-in, orders or the admin, or with reduced motion: the page appears at once.
  if (calmRoute() || !motionAllowed()) {
    preloader.remove();
    return;
  }
  const lift = () => {
    // The opening's class first, then the hold is released, so held blocks fade in with the opening's delays.
    playOpening();
    document.documentElement.classList.remove('hyma-veiled');
    preloader.classList.add('is-open');
    window.setTimeout(() => preloader.remove(), VEIL_OPEN_MS + 100);
  };
  // A fast load would flash the silk and the mark away before they are seen: the veil stays at least MIN_VEIL_MS, and
  // meanwhile the blocks that fade in wait hidden (hyma-veiled), so they still arrive one by one when it lifts.
  const left = MIN_VEIL_MS - performance.now();
  if (left > 0) {
    preloader.dataset.waiting = 'true';
    document.documentElement.classList.add('hyma-veiled');
    window.setTimeout(lift, left);
  } else lift();
}

/**
 * The veil for the way back home: the page fades into the background colour, the route changes behind it, and the
 * home page reveals itself as on a first visit. Plain HTML and CSS, so no WebGL is ever loaded for it.
 */
export function PageVeil() {
  const veil = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = veil.current;
    if (!el) return;
    registerVeil({
      close: async () => { el.dataset.state = 'closing'; await wait(VEIL_CLOSE_MS); el.dataset.state = 'closed'; },
      open: async () => { playOpening(); el.dataset.state = 'opening'; await wait(VEIL_OPEN_MS); el.dataset.state = 'open'; },
    });
    return () => registerVeil(null);
  }, []);
  return (
    <div ref={veil} className="page-veil" data-state="open" aria-hidden="true">
      <div className="veil-mark"><span className="logo-thin">HỲ.</span><span className="logo-bold">MA</span></div>
    </div>
  );
}
