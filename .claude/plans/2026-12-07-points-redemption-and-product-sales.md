---
title: Dùng điểm khi đặt hàng và tra số lượng bán theo sản phẩm
status: done
created: 2026-12-07
owner: Chủ dự án HỲ.MA
related: [2026-12-03-account-addresses-returns-points.md, 2026-12-01-stock-receipts-and-sales-stats.md]
---

# Dùng điểm khi đặt hàng và tra số lượng bán theo sản phẩm

## Yêu cầu

- Khách xem số dư và phần giảm tại thanh toán. Mỗi điểm giảm 100đ tiền hàng sau voucher. Phí vận chuyển đứng riêng. Chỉ trừ số điểm khách chọn khi lưu đơn thành công.
- Đơn hủy hoàn số điểm đã dùng. Trả hàng hoàn tiền hoàn lại phần điểm đã dùng và chỉ tính tiền hoàn trên phần tiền hàng đã trả. Hạng thành viên tiếp tục dựa trên điểm tích lũy từ các đơn đã giao sau điều chỉnh hoàn.
- Quản trị tra một mã sản phẩm bất kỳ trong khoảng ngày của tab Sản phẩm. Cộng số lượng của mọi size theo ngày đặt, giờ Việt Nam, loại đơn hủy và hiển thị 0 nếu mẫu đó chưa bán trong kỳ.
- Quản trị tiếp tục lọc nhóm VIP theo quy tắc chi tiêu hiện có.

## Triển khai và kiểm thử

- Tái sử dụng sổ điểm `point_entries` với khóa nguồn riêng cho dùng điểm và hoàn điểm. Cập nhật số dư trong cùng giao dịch với đơn và khóa ghi theo tài khoản. Lưu riêng khoản giảm phí vận chuyển trong đơn mới để tính đúng phần hoàn tiền hàng khi voucher đã đổi hoặc bị xóa, qua revision Alembic bổ sung một cột nullable.
- `POST /api/orders` nhận tùy chọn `points_to_use` mặc định 0. API điểm trả thêm `redeem_rate`. Phản hồi đơn có thể trả số điểm và số tiền đã dùng. Client cũ không cần truyền trường mới.
- `GET /api/admin/stats/products?start&end` chỉ trả mã, tên, tình trạng đang bán và số lượng theo sản phẩm. Dùng chung truy vấn và quy tắc ngày với thống kê bán hàng.
- Kiểm thử luồng cộng điểm, áp voucher, đặt/hủy đơn, đổi trả và chọn sản phẩm theo ngày trên SQLite tạm.

## Quyết định

- 07/12/2026, chủ dự án yêu cầu dùng được điểm và chọn rõ mức 1 điểm = 100đ từ đề xuất trừ vào tiền hàng sau voucher, hoàn điểm khi hủy đơn.
- 07/12/2026, chủ dự án yêu cầu tra số lượng đã bán cho một sản phẩm trong khoảng ngày tự chọn.

## Kết quả kiểm tra

- Pytest trên SQLite tạm đạt 369 bài, bỏ qua 17. Migration 0032 giữ nguyên số tiền của đơn cũ. Alembic không phát hiện thay đổi schema chưa có revision.
- Frontend build và lint đạt, Vitest đạt 104 bài.
- Chrome ở 1440 px và 390 px kiểm tra bộ lọc VIP, đặt đơn COD dùng 40 điểm, hoàn điểm khi hủy và tra cùng một sản phẩm ở hai khoảng ngày.
