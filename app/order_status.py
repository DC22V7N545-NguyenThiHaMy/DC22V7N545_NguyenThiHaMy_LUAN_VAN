"""Order fulfilment, independent of payment status and return requests."""
from typing import Literal

OrderState = Literal['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị', 'Đang giao', 'Đã giao', 'Giao hàng thất bại', 'Đã hủy']

ORDER_TRANSITIONS: dict[str, tuple[str, ...]] = {
    'Chờ xác nhận': ('Đã xác nhận', 'Đã hủy'),
    'Đã xác nhận': ('Đang chuẩn bị', 'Đã hủy'),
    'Đang chuẩn bị': ('Đang giao',),
    'Đang giao': ('Đã giao', 'Giao hàng thất bại'),
    'Đã giao': (),
    'Giao hàng thất bại': (),
    'Đã hủy': (),
}
ORDER_CANCELLABLE = tuple(status for status, targets in ORDER_TRANSITIONS.items() if 'Đã hủy' in targets)
ORDERS_TO_SHIP = (*ORDER_CANCELLABLE, 'Đang chuẩn bị')


def order_status_label(status: str) -> str:
    return 'Hoàn thành' if status == 'Đã giao' else status
