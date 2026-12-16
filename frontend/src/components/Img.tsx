import type { ComponentProps } from 'react';
import manifest from '../data/imageManifest.json';

// {stem: [widths]} written by scripts/optimize_images.py for every /static/images/*.jpg.
const widths: Record<string, number[]> = manifest;
const STATIC_JPG = /^\/static\/images\/([^/]+)\.jpg$/;
// Product photos and outfit cut-outs: the server makes smaller WebP copies on request (/thumb/<width>/…, 09/12/2026),
// as they are uploaded through the admin and have no variants built ahead. Reviews, avatars and returns are left alone.
const THUMBABLE = /^\/static\/(uploads|images\/cutout)\/([^/?#]+\.(?:jpe?g|png|webp))$/i;
const THUMB_WIDTHS = [240, 360, 480, 720, 960];

/** The srcset of a product photo or cut-out's server-made copies, or undefined for any other picture. */
export function thumbSrcSet(src: string) {
  const match = THUMBABLE.exec(src);
  if (!match) return undefined;
  const folder = match[1] === 'uploads' ? 'uploads' : 'cutout';
  return THUMB_WIDTHS.map(w => `/thumb/${w}/${folder}/${match[2]} ${w}w`).join(', ');
}

// `original`: always the full photo, never the server's smaller copies: for close-ups and the zoom viewer, where the
// photo is drawn larger than its box (09/12/2026).
type Props = ComponentProps<'img'> & { src: string; sizes?: string; original?: boolean };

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
 * <img> that serves AVIF/WebP variants at several widths when they exist (catalog and editorial photos), the server's
 * WebP copies for product photos and cut-outs, and the original file otherwise (other uploads, blob previews).
 */
export function Img({ src, sizes = '100vw', original, ...rest }: Props) {
  const stem = STATIC_JPG.exec(src)?.[1];
  const list = stem ? widths[stem] : undefined;
  if (!stem || !list) {
    const thumbs = original ? undefined : thumbSrcSet(src);
    return thumbs ? <img src={src} srcSet={thumbs} sizes={sizes} {...rest} /> : <img src={src} {...rest} />;
  }
  const set = (ext: string) => list.map(w => `/static/images/opt/${stem}-${w}.${ext} ${w}w`).join(', ');
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src={src} {...rest} />
    </picture>
  );
}
