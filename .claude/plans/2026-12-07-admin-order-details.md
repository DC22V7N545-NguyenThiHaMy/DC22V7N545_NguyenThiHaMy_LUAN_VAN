---
title: Lưu thông tin vận chuyển và ghi chú của đơn hàng
status: draft
created: 2026-12-07
owner: Chủ dự án HỲ.MA
related: [2026-12-02-admin-redesign.md, 2026-12-03-account-addresses-returns-points.md]
---

# Chi tiết đơn hàng quản trị

HỲ.MA đã có trạng thái đơn, mốc thanh toán và địa chỉ nhận hàng. Đơn chưa có chỗ lưu đơn vị vận chuyển, mã vận đơn, ghi chú khách hàng hay ghi chú của nhân viên. Cần lưu các trường này để nhân viên xem lại sau khi tải trang hoặc đổi thiết bị.

## Phạm vi

- Thêm bốn trường tùy chọn vào `orders` bằng revision Alembic idempotent. Đơn cũ hiển thị trường trống.
- Checkout cho khách nhập ghi chú giao hàng. Máy chủ lưu theo đơn và giữ giới hạn độ dài. Ghi chú hiển thị khi chủ đơn xem lại và khi nhân viên Bán hàng xử lý đơn.
- Drawer chi tiết cho nhân viên Bán hàng nhập đơn vị vận chuyển, mã vận đơn và ghi chú nội bộ. Cập nhật vận chuyển chỉ áp dụng cho đơn đang xử lý hoặc đang giao. Thay đổi trạng thái vẫn qua các điều kiện chuyển trạng thái hiện có.
- Dữ liệu ghi chú nội bộ chỉ được trả cho tài khoản có quyền Bán hàng, luôn bị loại khỏi phản hồi của khách và phiếu in. Nhật ký thay đổi chỉ ghi người sửa và tên trường được sửa.
- Cập nhật vận chuyển là thao tác ghi nhận dữ liệu mô phỏng. Không tạo vận đơn, gọi đơn vị giao hàng hay thu tiền.

## Hợp đồng đề xuất

| Thành phần | Thay đổi |
| --- | --- |
| `orders` | `shipping_carrier`, `tracking_number`, `customer_note`, `internal_note`, đều cho phép `NULL`. |
| `POST /api/orders` | Chấp nhận `customer_note` tùy chọn, vẫn cho đặt đơn nếu trường vắng mặt. |
| `PATCH /api/admin/orders/{id}/details` | Nhận `shipping_carrier`, `tracking_number` hoặc `internal_note`. Yêu cầu quyền `ban-hang`, xác thực dữ liệu và trạng thái đơn trên máy chủ. |
| Dữ liệu đọc | Mở rộng phần chi tiết quản trị cho người có quyền `ban-hang`. Trả ghi chú của khách cho chủ đơn, không đưa ghi chú nội bộ vào serializer dùng chung. |

## Kiểm chứng

- Migration chạy lại an toàn trên SQLite tạm. Giá trị của các đơn cũ giữ nguyên.
- Thử Checkout có/không ghi chú, cập nhật thông tin vận chuyển hợp lệ, chặn sửa vận đơn của đơn đã giao/hủy và thử phân quyền đọc/ghi.
- Kiểm tra tải lại drawer vẫn thấy thay đổi. Kiểm tra chế độ in và trang của khách để xác nhận ghi chú nội bộ được bảo vệ.
- Chạy pytest, build React, kiểm tra Chrome ở desktop và 390 px. Chỉ chạy migration trong cơ sở dữ liệu kiểm thử trước khi xem xét mô hình đang dùng.
