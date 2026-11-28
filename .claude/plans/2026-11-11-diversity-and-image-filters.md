---
title: Đa dạng hóa gợi ý (MMR) và bộ lọc cho tìm kiếm bằng ảnh
status: done
created: 2026-11-11
owner: người dùng (chủ đồ án)
related: []
---

# Đa dạng hóa gợi ý (MMR) và bộ lọc cho tìm kiếm bằng ảnh

## 1. Business objective
Hai chức năng còn thiếu trong danh sách người dùng đưa ra ngày 11/11/2026 (ba chức năng còn lại đã có: hồ sơ sở thích, phối đồ,
thống kê quản trị). Cả hai nằm trong đề tài gợi ý / tìm kiếm.

## 2. Problem statement
- Độ đa dạng trong danh sách (intra-list diversity) mới được **đo** ở `app/ai/evaluation.py` (`diversity`), chưa được **áp dụng**
  khi xếp hạng: `recommend` trong `app/ai/hybrid_recommender.py` lấy thẳng top-K theo điểm, nên các món gần giống nhau có thể đứng liền nhau.
- `image_search` (`app/ai/image_search.py`) chỉ nhận ảnh, trả 12 món giống nhất trên toàn catalog; không lọc được theo màu, danh mục,
  phong cách, đối tượng, giá.

## 3. User stories
- Là người mua, tôi muốn danh sách gợi ý có nhiều kiểu khác nhau, không phải 10 món gần như một.
- Là quản trị viên, tôi muốn chỉnh mức đa dạng và thấy nó đánh đổi bao nhiêu độ chính xác.
- Là người mua đã đăng nhập, tôi muốn lọc kết quả tìm bằng ảnh theo màu, danh mục, phong cách, đối tượng và mức giá.

## 4. Acceptance criteria
- [ ] λ = 1 (mặc định) cho đúng thứ tự cũ: số liệu luận văn và kết quả đánh giá đã công bố không đổi.
- [ ] λ < 1: top-K được sắp lại bằng MMR; vẫn K món khác nhau, vẫn qua mọi bộ lọc (đã mua, hết hàng, “Không quan tâm”, bộ lọc trang).
- [ ] Trang quản trị chỉnh được λ; thay đổi được ghi nhật ký và hoàn tác được như các tham số khác.
- [ ] Đánh giá mô hình có bảng đánh đổi NDCG@K / Hit Rate / độ đa dạng / độ phủ cho λ ∈ {1; 0,9; 0,8; 0,7; 0,5} trên cùng tập test.
- [ ] Tìm bằng ảnh nhận bộ lọc tùy chọn; không gửi bộ lọc thì kết quả như cũ; bộ lọc sai kiểu trả 422.
- [ ] Đổi bộ lọc trên trang tìm lại ngay với ảnh đang chọn, không phải tải lại ảnh.

## 5. Functional requirements
- FR1: `app/ai/diversity.py`: `mmr(candidates, relevance, vectors, k, lam)`; độ liên quan chuẩn hóa min–max trong tập ứng viên;
  độ giống = cosine CLIP (vector đã chuẩn hóa); món thiếu vector coi như độ giống 0.
- FR2: `model_config.DEFAULT['mmr_lambda'] = 1.0`; `ModelSettings.mmr_lambda` tùy chọn (bỏ trống thì giữ giá trị đã lưu).
- FR3: `recommend` lọc trước, rồi MMR trên 40 ứng viên đầu (tối thiểu 4K), rồi mới tạo kết quả và lý do.
- FR4: `evaluate` trả `diversity_tradeoff`.
- FR5: `image_search(db, image, k, filters)` lọc trước khi so cosine; route nhận các trường form `gender`, `category`, `color`, `style`, `max_price`.

## 6. Non-functional requirements
- Bảo mật: route tìm ảnh giữ `current_user` + `ai_throttle`; bộ lọc validate bằng FastAPI (độ dài, kiểu số, khoảng giá).
- Hiệu năng: MMR trên ≤ 40 ứng viên, O(K × 40) tích vô hướng 512 chiều; không đáng kể.
- Giao diện: tiếng Việt, responsive.

## 7. Architecture impact
ai/ (module mới `diversity.py`, sửa `hybrid_recommender`, `evaluation`, `image_search`, `model_config`), routes (admin, api), schemas,
frontend (Admin, ImageSearch, types). Không đổi schema DB (cấu hình lưu trong bảng settings như cũ).

## 9. API / database changes
- `PUT /api/admin/ai/models`: thêm trường tùy chọn `mmr_lambda` (0–1). Thêm, không đổi trường cũ.
- `GET /api/recommendations/{method}`: thêm trường `mmr_lambda` vào phản hồi.
- `POST /api/recommendations/image-search`: thêm các trường form tùy chọn; phản hồi thêm `filters`.
- Không đổi schema DB.

## Decisions
- 11/11/2026: người dùng yêu cầu “bổ sung chức năng nào chưa có” → làm cả hai. λ mặc định 1 (tắt) để không làm lệch số liệu đã công bố.
- 11/11/2026: hoàn tất. pytest 127 passed, 3 skipped; frontend typecheck/lint/42 test/build đạt; kiểm tra trình duyệt trên bản sao database (1440 và 390 px) không lỗi JavaScript.
