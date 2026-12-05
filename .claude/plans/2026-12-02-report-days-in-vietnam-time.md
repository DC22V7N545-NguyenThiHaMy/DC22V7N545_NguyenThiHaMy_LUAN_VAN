---
title: Báo cáo theo ngày giờ Việt Nam (UTC+7)
status: done
created: 2026-12-02
owner: chủ dự án (phát hiện khi chạy /unslop tab Thống kê)
related: [2026-12-01-stock-receipts-and-sales-stats.md, 2026-12-01-unslop-polish.md]
---

# Báo cáo theo ngày giờ Việt Nam

## 1. Business objective
Người bán xem doanh thu, đơn hàng và phiếu nhập theo đúng ngày ở Việt Nam. Ví dụ: đơn đặt lúc 6 giờ sáng 02/12 phải được tính vào ngày 02/12.

## 2. Problem statement
Thời gian trong DB lưu theo UTC, dạng naive (`app.models.now()`). Các báo cáo cắt ngày theo UTC, nên ngày báo cáo đổi lúc 7:00 sáng giờ Việt Nam thay vì lúc 0:00. Đã thấy trên server thử ngày 02/12/2026 lúc 01:54 giờ Việt Nam: tab Thống kê ghi "đến 1/12/2026", và 6 đơn vừa đặt nằm ở cột ngày 01/12.

Những chỗ cắt ngày theo UTC:
- `app/routes/admin.py`:
  - `date_window` (dòng ~157, `end = now().date()`) dùng cho `/admin/stats` và `/admin/receipts`.
  - Biểu đồ doanh thu ở Tổng quan (dòng ~29, `func.date(Order.created_at)`).
  - Nhóm theo ngày ở mục Tương tác (dòng ~704).
- `app/services/analytics.py`:
  - `sales_stats` dùng `datetime.combine(start, time())` và `func.date(...)` (dòng ~115–122).
  - Doanh thu theo ngày ở dòng ~24.
- `app/services/inventory.py`: `received_datetime` (ngày trong quá khứ lưu lúc 05:00 UTC) và kiểm tra ngày nhập ở tương lai (dòng ~24, ~38).
- `app/ai/collaborative_filtering.py:23` và `content_recommender.py:67` gộp tương tác trùng theo ngày UTC.
  - Đề xuất KHÔNG đổi hai chỗ này: đổi sẽ làm thay đổi đầu vào mô hình và số liệu đánh giá trong luận văn (run #30).

## 3. User stories
- Là quản trị viên, tôi muốn khoảng ngày mặc định kết thúc ở hôm nay theo giờ Việt Nam, để báo cáo buổi sáng có đủ đơn của hôm nay.
- Là quản trị viên, tôi muốn biểu đồ doanh thu theo ngày gom đơn theo ngày giờ Việt Nam.

## 4. Acceptance criteria
- [ ] Given đơn tạo lúc 2026-12-01 23:30 UTC (06:30 ngày 02/12 giờ Việt Nam), When xem Thống kê ngày 02/12, Then đơn nằm ở ngày 02/12.
- [ ] Given không truyền `end`, When gọi `/api/admin/stats`, Then `end` là ngày hôm nay theo giờ Việt Nam.
- [ ] Biểu đồ Tổng quan và danh sách phiếu nhập cắt ngày cùng một cách.
- [ ] Kết quả CF / CLIP / Hybrid và số đánh giá không đổi (chạy lại `pytest`, so khớp `evaluate` trên DB test).

## 5. Functional requirements
- FR1: Thêm một hằng số hoặc hàm múi giờ báo cáo (UTC+7) trong `app/services/` và dùng lại; không rải `timedelta(hours=7)` khắp nơi.
- FR2: Đổi ranh giới ngày ở `date_window`, `sales_stats`, biểu đồ Tổng quan và `receipts_between`: ngày D giờ Việt Nam tương ứng khoảng [D 00:00 − 7 giờ, D+1 00:00 − 7 giờ) theo UTC.
- FR3: Nhóm theo ngày tính trong Python, hoặc bằng biểu thức SQL chạy được trên cả SQLite và PostgreSQL. Không dùng SQL chỉ một bên hiểu (`.claude/rules/architecture.md`).
- FR4: Giữ nguyên cách lưu thời gian (UTC naive); không cần migration.

## 6. Non-functional requirements
- Không đổi contract API: `start` và `end` vẫn là ngày ISO.
- Thêm test cho đơn nằm sát ranh giới 0:00 giờ Việt Nam, chạy được trên SQLite.
- Nếu luận văn có nhắc cách cắt ngày thì cập nhật tài liệu `docs/architecture/overview.md`.

## Decisions
- 02/12/2026: chủ dự án chọn sửa giao diện tab Thống kê trước, còn việc đổi múi giờ thì viết kế hoạch riêng để duyệt sau (file này). Chưa triển khai.
- 02/12/2026: chủ dự án duyệt ("(C) Duyệt kế hoạch giờ Việt Nam") khi chạy lại /unslop tab Thống kê. Đã triển khai cùng ngày.

## Kết quả (02/12/2026)
- Thêm `app/services/local_time.py` (`OFFSET = 7 giờ`, `local_today`, `local_date`, `day_start_utc`).
- `routes/admin.py`:
  - `date_window` mặc định kết thúc ở `local_today()`.
  - `/admin/receipts` cắt ngày bằng `day_start_utc`.
  - Biểu đồ doanh thu ở Tổng quan nhóm theo ngày Việt Nam trong Python và lấy 30 ngày GẦN NHẤT có đơn. Trước đây `ORDER BY date LIMIT 30` lấy 30 ngày cũ nhất.
  - Biểu đồ tương tác theo ngày dùng ngày Việt Nam; dòng mô tả múi giờ đã cập nhật.
- `services/analytics.py`: `sales_stats` cắt ngày bằng `day_start_utc` và nhóm doanh thu theo ngày Việt Nam trong Python, không dùng `func.date` vì SQLite và PostgreSQL xử lý khác nhau. `shop_analytics` cũng nhóm theo ngày Việt Nam.
- `services/inventory.py`: "hôm nay" và kiểm tra ngày nhập ở tương lai dùng `local_today()`.
- Không đổi phần CF / CLIP (gộp tương tác trùng theo ngày UTC). Không đổi contract API; không cần migration.
- Test:
  - Thêm `test_report_days_follow_vietnam_time`: đơn lúc 00:30 giờ Việt Nam (17:30 UTC hôm trước) được tính vào đúng ngày Việt Nam.
  - `test_stats_for_a_chosen_window` dùng `local_today()`.
- Kiểm tra: pytest 173 passed / 5 skipped; ruff sạch.
- Trình duyệt, server thử 8012 lúc 02:17 ngày 02/12 giờ Việt Nam: `/api/admin/stats` trả `end = 2026-12-02`, và đơn vừa đặt nằm ở cột 02/12.
- Đã cập nhật `docs/architecture/overview.md`.
