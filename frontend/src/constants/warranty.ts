import { num } from '../lib/format';
import type { OrderWarranty, WarrantyRequestStatus, WarrantyStatus } from '../types';

export const WARRANTY_LABEL: Record<WarrantyStatus, string> = {
  active: 'Còn hạn', expiring: 'Sắp hết hạn', expired: 'Hết hạn', none: 'Không bảo hành', unknown: 'Chưa có dữ liệu',
};
export const WARRANTY_TONE: Record<WarrantyStatus, string> = {
  active: 'completed', expiring: 'warning', expired: 'failed', none: '', unknown: '',
};
export const REQUEST_LABEL: Record<WarrantyRequestStatus, string> = {
  pending: 'Chờ tiếp nhận', processing: 'Đang xử lý', resolved: 'Đã hoàn tất', rejected: 'Đã từ chối',
};
// Terms of 3 months and more read as months, as in the owner's table (09/12/2026); the days stay beside them because the
// expiry is counted in days (app/services/warranty.py), not calendar months.
export const warrantyTerm = (days: number | null | undefined) => days == null ? 'Chưa có dữ liệu' : !days ? 'Không bảo hành'
  : days >= 90 && days % 30 === 0 ? `${num(days / 30)} tháng (${num(days)} ngày)` : `${num(days)} ngày`;
/** A term in a few words for a range or a fact tile: "30 ngày", "6 tháng" (no days beside the months). */
export const warrantyShort = (days: number) => days >= 90 && days % 30 === 0 ? `${num(days / 30)} tháng` : `${num(days)} ngày`;
// 'unknown' covers two cases: a term exists but the order is not delivered yet, or the line predates warranty terms.
export const warrantyLabel = (w: Pick<OrderWarranty, 'status' | 'warranty_days'>) =>
  w.status !== 'unknown' ? WARRANTY_LABEL[w.status] : w.warranty_days ? 'Chờ giao hàng' : 'Chưa ghi thời hạn';
