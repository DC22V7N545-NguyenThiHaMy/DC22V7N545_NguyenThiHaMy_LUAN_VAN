import type { ComponentProps } from 'react';
import manifest from '../imageManifest.json';

// {stem: [widths]} written by scripts/optimize_images.py for every /static/images/*.jpg.
const widths: Record<string, number[]> = manifest;
const STATIC_JPG = /^\/static\/images\/([^/]+)\.jpg$/;

type Props = ComponentProps<'img'> & { src: string; sizes?: string };

/** Warm the cache with the AVIF variant that <Img> will most likely pick (used for hero slides not yet on screen). */
export function preloadImage(src: string, minWidth = 800) {
  const stem = STATIC_JPG.exec(src)?.[1];
  const list = stem ? widths[stem] : undefined;
  if (!stem || !list) return;
  const width = list.find(w => w >= minWidth) ?? list[list.length - 1];
  new Image().src = `/static/images/opt/${stem}-${width}.avif`;
}

/** A single optimised file for places that cannot use srcset (WebGL textures): the smallest WebP at least `minWidth` wide. */
export function optimizedUrl(src: string, minWidth = 480) {
  const stem = STATIC_JPG.exec(src)?.[1];
  const list = stem ? widths[stem] : undefined;
  if (!stem || !list) return src;
  return `/static/images/opt/${stem}-${list.find(w => w >= minWidth) ?? list[list.length - 1]}.webp`;
}

/**
 * <img> that serves AVIF/WebP variants at several widths when they exist (catalog and editorial photos),
 * and falls back to the original JPG otherwise (admin uploads, blob previews).
 */
export function Img({ src, sizes = '100vw', ...rest }: Props) {
  const stem = STATIC_JPG.exec(src)?.[1];
  const list = stem ? widths[stem] : undefined;
  if (!stem || !list) return <img src={src} {...rest} />;
  const set = (ext: string) => list.map(w => `/static/images/opt/${stem}-${w}.${ext} ${w}w`).join(', ');
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src={src} {...rest} />
    </picture>
  );
}
