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

export const ORDER_FILTERS = [
  { key: 'cho-xac-nhan', status: 'Chờ xác nhận' },
  { key: 'da-xac-nhan', status: 'Đã xác nhận' },
  { key: 'dang-chuan-bi', status: 'Đang chuẩn bị' },
  { key: 'dang-giao', status: 'Đang giao' },
  { key: 'da-giao', status: 'Đã giao' },
  { key: 'giao-that-bai', status: 'Giao hàng thất bại' },
  { key: 'da-huy', status: 'Đã hủy' },
];
