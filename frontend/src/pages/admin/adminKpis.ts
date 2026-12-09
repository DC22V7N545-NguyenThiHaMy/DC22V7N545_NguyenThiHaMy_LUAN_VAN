/* Figures for the tiles on top of the admin lists (plan 2026-12-09-admin-reference-ui, G1), kept apart from the pages
   so they can be tested on their own. */

interface OrderLike { status: string; total: number }

/** The four tiles of the orders page, over the orders of the days picked (every status): all of them, waiting for
 *  confirmation, completed ("Đã giao", shown as "Hoàn thành") and cancelled; `value` is the money of those not cancelled. */
export function orderKpis(orders: OrderLike[]) {
  const kept = orders.filter(o => o.status !== 'Đã hủy');
  return {
    total: orders.length, value: kept.reduce((sum, o) => sum + o.total, 0),
    waiting: orders.filter(o => o.status === 'Chờ xác nhận').length,
    done: orders.filter(o => o.status === 'Đã giao').length,
    cancelled: orders.length - kept.length,
  };
}

/** Quick ranges next to the date inputs: the last 7, 30 and 365 days up to `today` (yyyy-mm-dd), both ends included. */
export const QUICK_RANGES = [['Tuần', 7], ['Tháng', 30], ['Năm', 365]] as const;
export const daysBack = (today: string, days: number) => new Date(Date.parse(today + 'T00:00:00Z') - (days - 1) * 864e5).toISOString().slice(0, 10);
