import { useEffect, useRef, useState } from 'react';
import type { Ribbons } from '../three/ribbon';
import { use3D } from '../three/support';

const LIGHT: [import('../three/ribbon').RibbonPalette, import('../three/ribbon').RibbonPalette] = [
  { shadow: '#b9a58c', base: '#d8c8b5', light: '#fbf8f2' },
  { shadow: '#0e0d0c', base: '#2a2622', light: '#8a7c6c' },
];
const DARK: typeof LIGHT = [
  { shadow: '#2c261f', base: '#5a4d40', light: '#d8c8b5' },
  { shadow: '#9c9285', base: '#e8e1d6', light: '#ffffff' },
];

const isDark = () => {
  const forced = document.documentElement.dataset.theme;
  return forced ? forced === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/**
 * Satin ribbons drifting behind the title of every secondary shopper page (one shared canvas mounted by the layout).
 * Pages with their own 3D moment (home rail, product cloth, for-you ring) and the admin area do not get it.
 * Without WebGL or with reduced motion a still gradient band takes its place (CSS).
 */
export function RibbonBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const [live] = useState(use3D);
  useEffect(() => {
    if (!live || !host.current) return;
    let ribbons: Ribbons | null = null;
    let disposed = false;
    const build = () => import('../three/ribbon').then(({ Ribbons }) => {
      if (disposed || !host.current) return;
      ribbons?.dispose();
      ribbons = new Ribbons(host.current, isDark() ? DARK : LIGHT);
    }).catch(() => undefined);
    void build();
    const theme = new MutationObserver(() => void build());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { disposed = true; theme.disconnect(); ribbons?.dispose(); };
  }, [live]);
  return <div ref={host} className={`ribbon-backdrop ${live ? 'is-live' : 'is-still'}`} aria-hidden="true" />;
}
