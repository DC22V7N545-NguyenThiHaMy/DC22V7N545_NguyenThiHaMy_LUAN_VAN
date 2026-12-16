import { motionAllowed } from '../lib/format';

let cached: boolean | null = null;

/** WebGL can be off (old GPU, blocked driver, some VMs); every 3D piece falls back to plain HTML then. */
export function webglAvailable(): boolean {
  if (cached !== null) return cached;
  try {
    const canvas = document.createElement('canvas');
    cached = !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    cached = false;
  }
  return cached;
}

/** 3D motion only when the visitor has not asked for reduced motion and the browser can draw it. A plain check, not a hook. */
export const allow3D = () => typeof window !== 'undefined' && motionAllowed() && webglAvailable();

/** Device pixel ratio capped so a 4K phone does not render four times the pixels it can show. */
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.75);

/** A colour token as the page sees it: read from <body>, where the theme (brown.css) is declared. */
export function cssColor(name: string, fallback: string) {
  const value = getComputedStyle(document.body).getPropertyValue(name).trim();
  return value || fallback;
}
