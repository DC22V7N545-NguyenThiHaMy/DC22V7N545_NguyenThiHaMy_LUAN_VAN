---
title: Trợ lý mua sắm theo ngữ cảnh
status: done
created: 2026-12-06
related: [2026-12-02-shop-assistant-chatbot.md]
---

## Phạm vi

Khách tìm sản phẩm, bổ sung điều kiện ở lượt sau, chọn một mẫu trong danh sách vừa thấy và mở chọn size. Luồng giỏ và thanh toán hiện có xử lý xác nhận. Khi không đủ dữ kiện, trợ lý hỏi một câu hoặc đưa điều kiện để khách chọn nới. Đơn hàng lấy theo phiên đăng nhập và giữ nhãn mô phỏng.

## Thiết kế và ảnh hưởng

- Dùng giá đang bán, size đang mở và còn tồn trong trợ lý và catalog.
- `POST /api/assistant` nhận thêm `conversation_id` tùy chọn. Gửi `null` để bắt đầu, hoặc gửi mã trả về để tiếp tục. Response theo ngữ cảnh trả thêm `conversation_id` và `actions`. Yêu cầu không gửi trường này dùng luồng một lượt hiện có.
- Thêm `DELETE /api/assistant/conversations/{id}` cho nút Bắt đầu lại. Ngữ cảnh hết hạn sau 30 phút không hoạt động. Bảng mới chỉ giữ bộ lọc chuẩn hóa, mã sản phẩm và trạng thái chọn mẫu. Phiên đăng nhập và cookie riêng của khách vãng lai giới hạn quyền truy cập. Migration chạy qua Alembic, giữ tương thích PostgreSQL và SQLite.
- Backend dựng câu trả lời và thẻ dựa trên dữ liệu cửa hàng. NVIDIA có thể diễn đạt lại các câu trả lời công khai đơn giản. Tra cứu có kết quả định lượng và hành động mua sắm vẫn hoạt động khi nhà cung cấp AI lỗi.

## Kiểm chứng

- Tìm đầm theo giá giảm và size, bổ sung màu mà giữ các điều kiện cũ, kiểm tra một mẫu theo số thứ tự, mở chọn đúng size và xác nhận thêm giỏ.
- Kiểm tra trường hợp hết hàng, mẫu không rõ, đối chiếu giá trong catalog, hết hạn, bắt đầu lại và chuyển tài khoản.
- Chạy pytest, kiểm tra và build React, kiểm tra trình duyệt desktop và mobile trên SQLite tạm.

## Decisions

- 2026-12-06 · Chủ dự án đã duyệt thiết kế qua tin nhắn “OK lam di”.

## Kết quả kiểm chứng

- `pytest -q` trên SQLite tạm: 329 đạt, 5 bỏ qua. Vitest: 88 đạt. Ruff, Oxlint và build React đã qua.
- Nâng từ Alembic `0028` lên `0029`, chạy lại revision khi bảng đã có và `alembic check` trên SQLite tạm đều qua.
- Chrome 1440 px sáng và 390 px tối đã đi hết kịch bản. Giỏ hàng chỉ ghi đúng biến thể size M khi khách bấm xác nhận.
