import { num } from './format';
import type { WarrantyRequestStatus, WarrantyStatus } from './types';

export const WARRANTY_LABEL: Record<WarrantyStatus, string> = {
  active: 'Còn hạn', expiring: 'Sắp hết hạn', expired: 'Hết hạn', none: 'Không bảo hành', unknown: 'Chưa có dữ liệu',
};
export const WARRANTY_TONE: Record<WarrantyStatus, string> = {
  active: 'completed', expiring: 'warning', expired: 'failed', none: '', unknown: '',
};
export const REQUEST_LABEL: Record<WarrantyRequestStatus, string> = {
  pending: 'Chờ tiếp nhận', processing: 'Đang xử lý', resolved: 'Đã hoàn tất', rejected: 'Đã từ chối',
};
export const warrantyTerm = (days: number | null | undefined) => days == null ? 'Chưa có dữ liệu' : days ? `${num(days)} ngày` : 'Không bảo hành';
