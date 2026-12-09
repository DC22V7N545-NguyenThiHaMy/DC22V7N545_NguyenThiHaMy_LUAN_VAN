/* Customer groups (plan 2026-12-05-admin-backlog-m, item #11). The server holds the same rules in app/services/segments.py
   to address in-app notices; both are tested on tests/fixtures/segment_cases.json, so the counts here are the counts a
   notice reaches. */
export const VIP_SPEND = 5_000_000;   // money of the orders not cancelled
export const DORMANT_DAYS = 90;       // since the last order not cancelled
export const SEGMENTS = {
  'chua-mua': 'Chưa mua', moi: 'Mới mua', 'than-thiet': 'Thân thiết', vip: 'VIP', 'lau-khong-quay-lai': 'Lâu không quay lại',
} as const;
export type SegmentKey = keyof typeof SEGMENTS;
export const SEGMENT_KEYS = Object.keys(SEGMENTS) as SegmentKey[];

const utc = (value: string) => Date.parse(value.endsWith('Z') ? value : value + 'Z');

export const NEW_CUSTOMER_DAYS = 30;

interface Shopper { kept_orders?: number; spent?: number; last_order_at?: string | null; created_at: string }

/** The tiles on top of the customers page (plan 2026-12-09-admin-reference-ui, G1); the caller leaves the admin out.
 *  Average spend and the repeat rate are over the shoppers with at least one order not cancelled; "at risk" is the
 *  lau-khong-quay-lai group (last order not cancelled more than DORMANT_DAYS ago). */
export function customerKpis(shoppers: Shopper[], at: number = Date.now()) {
  const buyers = shoppers.filter(u => (u.kept_orders ?? 0) > 0);
  const spent = buyers.reduce((sum, u) => sum + (u.spent ?? 0), 0);
  const groups = shoppers.map(u => segmentsOf(u.kept_orders ?? 0, u.spent ?? 0, u.last_order_at ?? null, at));
  return {
    total: shoppers.length, buyers: buyers.length,
    averageSpend: buyers.length ? Math.round(spent / buyers.length) : 0,
    repeatRate: buyers.length ? buyers.filter(u => (u.kept_orders ?? 0) >= 2).length / buyers.length : 0,
    vip: groups.filter(g => g.includes('vip')).length,
    atRisk: groups.filter(g => g.includes('lau-khong-quay-lai')).length,
    newShoppers: shoppers.filter(u => { const t = utc(u.created_at); return t >= at - NEW_CUSTOMER_DAYS * 864e5 && t <= at; }).length,
  };
}

/** The groups of one shopper: exactly one of chua-mua / moi / than-thiet, and maybe vip and/or lau-khong-quay-lai. */
export function segmentsOf(keptOrders: number, spent: number, lastOrderAt: string | null, at: number = Date.now()): SegmentKey[] {
  const found: SegmentKey[] = [!keptOrders ? 'chua-mua' : keptOrders === 1 ? 'moi' : 'than-thiet'];
  if (spent >= VIP_SPEND) found.push('vip');
  if (keptOrders && lastOrderAt && at - utc(lastOrderAt) > DORMANT_DAYS * 864e5) found.push('lau-khong-quay-lai');
  return found;
}
