import type { ConfirmationOptions } from '../components/ConfirmationDialog';

// The steps the shop's staff can take. "Đang giao" → "Đã giao" is the customer's (owner, 18/12/2026): they confirm receipt in
// their orders, or the order completes by itself 7 days after it shipped; the server refuses it from the admin.
export const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  'Chờ xác nhận': ['Đã xác nhận', 'Đã hủy'],
  'Đã xác nhận': ['Đang chuẩn bị', 'Đã hủy'],
  'Đang chuẩn bị': ['Đang giao'],
  'Đang giao': ['Giao hàng thất bại'],
  'Đã giao': [],
  'Giao hàng thất bại': [],
  'Đã hủy': [],
};

export const ORDER_STATUSES = Object.keys(ORDER_TRANSITIONS);
export const ORDERS_TO_SHIP = ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị'];
export const orderStatusLabel = (status: string) => status === 'Đã giao' ? 'Hoàn thành' : status;

export function cancelOrderConfirmation(orderLabel: string): ConfirmationOptions {
  return {
    title: `Hủy đơn ${orderLabel}?`,
    description: 'Sản phẩm trong đơn sẽ được trả lại kho.',
    confirmLabel: 'Hủy đơn',
    danger: true,
  };
}

export function receivedConfirmation(orderLabel: string): ConfirmationOptions {
  return {
    title: `Bạn đã nhận được đơn ${orderLabel}?`,
    description: 'Đơn hàng sẽ chuyển sang Hoàn thành. Bạn vẫn có thể yêu cầu đổi trả hoặc bảo hành trong thời hạn.',
    confirmLabel: 'Đã nhận được hàng',
  };
}

export function orderStatusConfirmation(status: string, orderLabel: string): ConfirmationOptions | undefined {
  if (status === 'Đã hủy') return cancelOrderConfirmation(orderLabel);
  if (status === 'Giao hàng thất bại') return {
    title: 'Ghi nhận giao hàng thất bại?',
    description: `Áp dụng cho đơn ${orderLabel}.`,
    confirmLabel: 'Ghi nhận thất bại',
  };
}

// The admin order list's status tabs, one row (owner, 18/12/2026): "Đã xác nhận" sits under "Đang chuẩn bị" since both mean
// "taken, not shipped yet"; each row still shows its own status.
export const ORDER_FILTERS: { key: string; label: string; statuses: readonly string[] }[] = [
  { key: 'cho-xac-nhan', label: 'Chờ xác nhận', statuses: ['Chờ xác nhận'] },
  { key: 'dang-chuan-bi', label: 'Đang chuẩn bị', statuses: ['Đã xác nhận', 'Đang chuẩn bị'] },
  { key: 'dang-giao', label: 'Đang giao', statuses: ['Đang giao'] },
  { key: 'da-giao', label: 'Hoàn thành', statuses: ['Đã giao'] },
  { key: 'giao-that-bai', label: 'Giao thất bại', statuses: ['Giao hàng thất bại'] },
  { key: 'da-huy', label: 'Đã hủy', statuses: ['Đã hủy'] },
];
