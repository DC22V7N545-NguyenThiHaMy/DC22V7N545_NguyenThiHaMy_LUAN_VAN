import { api } from './api';
import type { ProductPage, Recommendations } from '../types';

export const catalogFallbackMessage = 'Chưa tải được gợi ý cá nhân · đang hiện thiết kế được quan tâm';

export async function withCatalogFallback(request: Promise<Recommendations>, limit: number, filters?: URLSearchParams) {
  try {
    return { data: await request, fallback: false };
  } catch {
    const query = new URLSearchParams(filters);
    query.set('sort', 'popular');
    query.set('limit', String(limit));
    query.set('in_stock', 'true');
    const { items } = await api<ProductPage>(`/products?${query}`);
    return { data: { items, method: 'popular', status: 'catalog_fallback', clip_ready: false }, fallback: true };
  }
}
