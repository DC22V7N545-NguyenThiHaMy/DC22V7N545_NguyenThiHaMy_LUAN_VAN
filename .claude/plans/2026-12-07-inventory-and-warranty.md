---
title: Tồn kho theo sản phẩm và quản lý bảo hành
status: done
created: 2026-12-07
related: [2026-12-07-points-redemption-and-product-sales.md, 2026-12-03-account-addresses-returns-points.md]
---

# Tồn kho theo sản phẩm và quản lý bảo hành

- Mục Báo cáo → Sản phẩm dùng khoảng ngày đã chọn để tính lượng bán, kèm tồn khả dụng hiện tại và thời hạn bảo hành đã cấu hình. Mục Báo cáo → Tồn kho có tổng số chiếc còn, số mẫu còn hàng và số mẫu hết hàng.
- Thời hạn bảo hành được cấu hình theo sản phẩm và chép vào từng dòng đơn khi đặt hàng. Thay đổi cấu hình không thay đổi thời hạn của đơn đã có. Cột mới cho sản phẩm và dòng đơn được thêm bằng Alembic, không gán hồi tố dữ liệu thiếu.
- Trang Bán hàng → Quản lý bảo hành tra theo khách, mã đơn và sản phẩm. Thời hạn tính từ lần giao thành công, có ngày hết hạn và số ngày còn lại theo thời điểm hiện tại. Hủy đơn không phát sinh bảo hành. Hàng đã hoàn tiền hết số lượng không còn được tính vào dòng được bảo hành.
- API quản trị trả thông tin tối thiểu cần tra cứu. Dữ liệu mô phỏng được đánh dấu. Kiểm thử quyền, cách tính thời hạn, trả hàng, đơn cũ, tồn kho, và giao diện máy tính và điện thoại trên SQLite tạm.
- Quyết định đã chốt với chủ dự án: đặt số ngày riêng từng sản phẩm, tính từ lúc giao thành công, cảnh báo trong 7 ngày cuối. Thống kê bao gồm số mẫu, số chiếc tồn, mẫu sắp hết/hết hàng, chính sách và số chiếc bán còn hạn/sắp hết hạn/hết hạn.
- Khách xem bảo hành ở chi tiết đơn, gửi yêu cầu với số lượng và mô tả. Mỗi dòng chỉ có một yêu cầu đang mở. Quản trị tiếp nhận, hoàn tất hoặc từ chối kèm phản hồi. Thay đổi trạng thái được ghi nhật ký.
- Trang quản trị xuất Excel theo trạng thái, nhóm yêu cầu và sản phẩm đang lọc.

## Kiểm thử

- `pytest -q` trên SQLite tạm đạt 373 test, 17 test được bỏ qua theo cấu hình. `alembic check` không phát hiện thay đổi schema chưa được ghi trong migration.
- Frontend đạt 104 test. Kiểm tra kiểu, lint, build và kiểm tra cú pháp các bundle đều qua.
- Chrome ở 1440 px và 390 px đã kiểm tra khách tạo yêu cầu, quản trị xử lý, khách xem phản hồi, xuất Excel đã lọc, thống kê tồn kho và việc lưu thời hạn theo từng đơn khi đổi chính sách sản phẩm.
