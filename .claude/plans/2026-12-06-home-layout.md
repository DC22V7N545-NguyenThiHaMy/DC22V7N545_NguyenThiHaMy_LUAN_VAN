---
title: Sắp lại bố cục trang chủ (thêm Thịnh hành, Dành cho bạn, dải cam kết)
status: done
created: 2026-12-06
owner: chủ dự án
---

# Sắp lại bố cục trang chủ

## 1. Business objective
Trang chủ theo thứ tự mua ngay → gợi ý và cảm hứng → tin cậy, và cho thấy hệ gợi ý Hybrid (trọng tâm luận văn) ngay trên trang chủ.

## 4. Acceptance criteria
- [x] Thứ tự: thông báo → header → banner chính → dải Sale → mua theo danh mục → Mới về / Bán chạy / Thịnh hành → Shop the Look → Dành cho bạn → banner nổi bật → góc phong cách → phim + Những câu chuyện → dải cam kết → footer (có đăng ký nhận tin).
- [x] Tab "Thịnh hành" dùng `/api/products?sort=popular` (tổng trọng số xem, lưu, giỏ, mua), ghi rõ không phải gợi ý AI.
- [x] "Dành cho bạn" dùng `/api/recommendations/hybrid?k=8`; chỉ gọi là cá nhân hóa khi `status = personalized` và đã đăng nhập; còn lại ghi "Chưa cá nhân hóa" (hoặc "Theo sở thích bạn đã chọn"). Lượt hiển thị và bấm ghi vào slot `home` của đánh giá trực tuyến (slot đã có trong schema).
- [x] Dải cam kết: 4 ô dẫn tới trang chính sách; số liệu lấy từ chính sách tham khảo đang có (miễn phí giao từ 999.000đ, đổi trả 30 ngày, COD/VietQR/payOS), giao hàng ghi "mô phỏng".
- [x] Không làm khối Community: shop không có ảnh khách thật.

## 9. API / database changes
Không có. Dùng lại endpoint và slot đánh giá hiện có.

## 10. Affected files
`frontend/src/pages/Home.tsx`, `app/static/css/editorial.css`, `scripts/browser_checks/site_checks.py`, `docs/design/ui-guidelines.md`, `app/static/dist`.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 06/12/2026 | Thứ tự 1-2-3-4-5 giữ nguyên, rồi 6-8-7-9-10-11-12-13 theo bảng đề xuất (Thịnh hành thành tab thứ ba; thêm Dành cho bạn và dải cam kết; không làm Community) | Chủ dự án |
| 06/12/2026 | Đưa lại khối gợi ý Hybrid và dải cam kết lên trang chủ (trước đây đã bỏ) | Chủ dự án (cùng tin nhắn trên) |

## Progress log
- 2026-12-06: xong; kết quả kiểm chứng ở báo cáo cuối phiên.
