import { priceNow } from './format';
import type { Cart } from '../types';

export const FREE_SHIPPING_FROM = 999000;

export function cartWithItems(cart: Cart, items: Cart['items']): Cart {
  if (items.length === cart.items.length) return cart;
  const total = items.reduce((sum, item) => sum + priceNow(item.product) * item.quantity, 0);
  return {
    items, total,
    shipping: total > 0 && total < FREE_SHIPPING_FROM ? 30000 : 0,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
  };
}
