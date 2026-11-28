import { useEffect, useRef, useState } from 'react';
import { onFirstPageReady } from '../hooks/transition';
import type { RibbonPalette, Ribbons } from '../three/ribbon';
import { allow3D } from '../three/support';

// Satin ribbons drifting behind the title band of the secondary shopper pages: the effect of 29/10/2026, brought back
// on 08/11/2026 at the owner's request, in the red of the main colour instead of beige (three/ribbon.ts, the same
// shader as before). As the beige was a light tint of the old brown, these are light tints of the burgundy: a deep
// burgundy ribbon made the page title unreadable where it passed behind it. Even the darkest fold (relative luminance
// about 0.28, near the old beige's) keeps the head text, set in the text colour on these pages, at 4.5:1 or more.

const LIGHT: [RibbonPalette, RibbonPalette] = [
  { shadow: '#b8946f', base: '#dcc6ab', light: '#fbf5ec' },
  { shadow: '#bf9e7c', base: '#e4d2bc', light: '#fdf8f1' },
];
// Dark mode: deep red satin, its sheen kept dark enough for the light text on top.
const DARK: [RibbonPalette, RibbonPalette] = [
  { shadow: '#1f150e', base: '#4a3424', light: '#8a6a4f' },
  { shadow: '#2a1d14', base: '#5c4330', light: '#9e7d60' },
];


/**
 * The page's stylesheet may set the ribbon colours (fresh.css, 21/11/2026): `--ribbon-light` / `--ribbon-dark` hold two
 * ribbons as "shadow base light / shadow base light". Without them the palettes above are used.
 */
function cssPalette(dark: boolean): [RibbonPalette, RibbonPalette] | null {
  const raw = getComputedStyle(document.body).getPropertyValue(dark ? '--ribbon-dark' : '--ribbon-light').trim();
  const ribbons = raw.split('/').map(part => part.trim().split(/\s+/));
  if (ribbons.length !== 2 || ribbons.some(r => r.length !== 3 || r.some(c => !/^#[0-9a-f]{6}$/i.test(c)))) return null;
  const [a, b] = ribbons.map(([shadow, base, light]) => ({ shadow, base, light }));
  return [a, b];
}

const isDark = () => {
  const forced = document.documentElement.dataset.theme;
  return forced ? forced === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/**
 * One shared canvas mounted by the layout. The ribbons appear with the page (09/11/2026; before, they waited 1.6 s and
 * an idle moment): the code starts loading on mount (the layout has usually fetched it already, right after the first
 * page opened) and the ribbons are built as soon as the page is ready, then fade in over 0.5 s. Without WebGL or with
 * reduced motion a still band of soft colour takes its place (CSS).
 */
export function RibbonBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const [live] = useState(allow3D);
  useEffect(() => {
    if (!live || !host.current) return;
    let ribbons: Ribbons | null = null;
    let disposed = false;
    const code = import('../three/ribbon');
    const build = () => code.then(({ Ribbons }) => {
      if (disposed || !host.current) return;
      ribbons?.dispose();
      ribbons = new Ribbons(host.current, cssPalette(isDark()) ?? (isDark() ? DARK : LIGHT));
    }).catch(() => undefined);
    const unsubscribe = onFirstPageReady(() => void build());
    const theme = new MutationObserver(() => { if (ribbons) void build(); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      disposed = true;
      unsubscribe();
      theme.disconnect();
      ribbons?.dispose();
    };
  }, [live]);
  return <div ref={host} className={`ribbon-backdrop ${live ? 'is-live' : 'is-still'}`} aria-hidden="true" />;
}
