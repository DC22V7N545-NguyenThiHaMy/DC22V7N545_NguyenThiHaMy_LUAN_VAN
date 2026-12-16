import type { ConfirmationOptions } from '../components/ConfirmationDialog';

export const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  'Chờ xác nhận': ['Đã xác nhận', 'Đã hủy'],
  'Đã xác nhận': ['Đang chuẩn bị', 'Đã hủy'],
  'Đang chuẩn bị': ['Đang giao'],
  'Đang giao': ['Đã giao', 'Giao hàng thất bại'],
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

export function orderStatusConfirmation(status: string, orderLabel: string): ConfirmationOptions | undefined {
  if (status === 'Đã hủy') return cancelOrderConfirmation(orderLabel);
  if (status === 'Giao hàng thất bại') return {
    title: 'Ghi nhận giao hàng thất bại?',
    description: `Áp dụng cho đơn ${orderLabel}.`,
    confirmLabel: 'Ghi nhận thất bại',
  };
}

export const ORDER_FILTERS = [
  { key: 'cho-xac-nhan', status: 'Chờ xác nhận' },
  { key: 'da-xac-nhan', status: 'Đã xác nhận' },
  { key: 'dang-chuan-bi', status: 'Đang chuẩn bị' },
  { key: 'dang-giao', status: 'Đang giao' },
  { key: 'da-giao', status: 'Đã giao' },
  { key: 'giao-that-bai', status: 'Giao hàng thất bại' },
  { key: 'da-huy', status: 'Đã hủy' },
];
