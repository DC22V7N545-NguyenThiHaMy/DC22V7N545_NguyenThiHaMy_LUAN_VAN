---
title: Chạy server nhiều tiến trình (đánh giá)
status: draft
created: 2026-12-05
owner: chủ dự án
related: [2026-11-02-postgresql-migration.md]
---

# Chạy server nhiều tiến trình (đánh giá)

## 1. Business objective
Biết cần sửa gì để chạy `uvicorn --workers N` (hoặc nhiều container) mà không sai dữ liệu. Hiện chỉ chạy một tiến trình (README, `Dockerfile`), đủ cho đồ án.

## 2. Problem statement
Đọc code ngày 05/12/2026. Các chỗ giữ trạng thái trong RAM của một tiến trình:

| Chỗ | Nhiều tiến trình thì sao | Mức |
| --- | --- | --- |
| `sweep_unpaid_orders` (`app/main.py`) chạy trong **mọi** tiến trình; `expire_unpaid_orders` (`services/commerce.py`) đọc danh sách đơn rồi hủy, không khóa dòng | Hai tiến trình có thể cùng hủy một đơn, **trả tồn kho hai lần** | Nghiêm trọng |
| `_job_lock` (`app/routes/admin.py`) là `threading.Lock` | Hai tác vụ AI (CLIP, CF, đánh giá) chạy cùng lúc ở hai tiến trình, tranh CPU/RAM và ghi đè kết quả | Cao |
| Tác vụ AI chạy trong thread của tiến trình đã nhận request | Tiến trình khởi động lại thì `ModelRun` kẹt ở trạng thái đang chạy | Trung bình (đã có kể cả khi một tiến trình) |
| `rate_limiter` (`services/auth.py`): bộ đếm trong RAM | Giới hạn thực tế nhân N (đăng nhập 20 lần/phút/IP thành 20×N) | Trung bình |
| Cache mô hình: CLIP (`ai/clip_encoder.py`), CF (`_fitted` trong `ai/hybrid_recommender.py`), `text_similarity`, `content_recommender` | Đúng dữ liệu (CF so phiên bản theo DB) nhưng mỗi tiến trình nạp riêng: CLIP khoảng vài trăm MB mỗi tiến trình | Thấp (chỉ tốn RAM) |
| SQLite | Ghi từ nhiều tiến trình dễ khóa | Chỉ dùng PostgreSQL khi chạy nhiều tiến trình |

## 5. Functional requirements (đề xuất, chưa làm)
1. Hủy đơn quá hạn: điều kiện trong câu UPDATE (`... WHERE payment_status = 'Chờ thanh toán'` trả về số dòng) hoặc `SELECT ... FOR UPDATE SKIP LOCKED` trên PostgreSQL; chỉ hoàn kho khi chính tiến trình này đổi được trạng thái. Có test hai lần gọi song song.
2. Khóa tác vụ AI bằng database: tạo `ModelRun` chỉ khi không có run đang chạy (unique partial index hoặc advisory lock của PostgreSQL), đánh dấu run kẹt quá thời hạn là lỗi.
3. Bộ đếm giới hạn tần suất lưu trong bảng (cửa sổ theo phút) hoặc Redis (dependency mới, cần duyệt).
4. Tùy chọn: tắt nạp sẵn CLIP ở tiến trình phụ để tiết kiệm RAM.

## 13. Risks and dependencies
- Mục 3 có thể cần Redis (dependency + dịch vụ mới). Mục 1 nên làm kể cả khi vẫn một tiến trình, vì chạy hai bản server trên cùng database (ví dụ 8010 và 8011) cũng gặp.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Chỉ đánh giá và ghi plan, không triển khai | Đề xuất (refactor lớn, ngoài phạm vi đồ án) |

## Progress log
- 2026-12-05: viết bản đánh giá khi làm mục 2 của bản rà soát. Chưa sửa code.
