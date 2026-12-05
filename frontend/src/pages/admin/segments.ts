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

/** The groups of one shopper: exactly one of chua-mua / moi / than-thiet, and maybe vip and/or lau-khong-quay-lai. */
export function segmentsOf(keptOrders: number, spent: number, lastOrderAt: string | null, at: number = Date.now()): SegmentKey[] {
  const found: SegmentKey[] = [!keptOrders ? 'chua-mua' : keptOrders === 1 ? 'moi' : 'than-thiet'];
  if (spent >= VIP_SPEND) found.push('vip');
  if (keptOrders && lastOrderAt && at - utc(lastOrderAt) > DORMANT_DAYS * 864e5) found.push('lau-khong-quay-lai');
  return found;
}
