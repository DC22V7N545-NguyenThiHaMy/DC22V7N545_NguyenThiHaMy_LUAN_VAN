import type { Product } from '../types';

/** Photos the CLIP search accepts, checked in the browser before anything is sent (the image search page and the
 *  assistant, plan 2026-12-10-assistant-photo-search). The server checks again: type, size and 25 megapixel. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_MB = 5;

/** What `POST /api/recommendations/image-search` answers. */
export interface PhotoSearchResult { items: Product[]; method: string; model?: string; notes?: string[] }

/** Why a file cannot be searched, in words, or '' when it can. */
export function invalidPhoto(file: File) {
  if (!PHOTO_TYPES.includes(file.type)) return `“${file.name}” không phải ảnh JPG, PNG hoặc WebP.`;
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `Ảnh nặng ${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB; tối đa ${PHOTO_MAX_MB} MB.`;
  return '';
}
