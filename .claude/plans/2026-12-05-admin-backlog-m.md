---
title: Backlog quản trị — đợt M (kho, đánh giá, nhóm khách, thông báo, media, cài đặt)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt M trong backlog đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md]
---

# Đợt M của backlog quản trị

## 1. Business objective
Làm sáu mục cỡ M trong [backlog](2026-12-05-admin-backlog.md): #6, #7, #11, #13, #25, #27. Khác đợt S, các mục này cần
**endpoint admin mới hoặc thêm field**, nhưng **không thêm bảng hay cột** (không có revision Alembic).

## 2. Problem statement (đã kiểm tra trong code 05/12/2026)
- **#6 Lịch sử biến động kho.** Tồn kho tăng qua phiếu nhập (`stock_receipts` + `stock_receipt_items`, có giờ và người nhập), giảm khi bán (`order_items` theo giờ đặt đơn) và tăng lại khi hủy đơn (`cancel_order`, sự kiện "Đã hủy" trong `order_events`). Sửa tồn trực tiếp ở form sản phẩm (kiểm kê) **không được ghi**, như docstring của `app/services/inventory.py` đã nói, nên không vào lịch sử được. *Cập nhật 05/12/2026: đã gỡ, mỗi lần sửa tồn trong form sản phẩm được ghi thành phiếu kiểm kê (`inventory.record_direct_edit`).*
- **#7 Tất cả đánh giá.** Bảng `reviews` có `simulated`; AI không đọc bảng này (chỉ `admin_ops`, `demo_data`). Hiện chưa có API admin nào cho đánh giá.
- **#11 Phân nhóm khách hàng.** `GET /admin/users` chỉ trả số đơn. Không có tiền đã chi hay ngày mua gần nhất, nên không chia nhóm được. Báo cáo Khách hàng (đợt S) cũng thiếu đúng phần này.
- **#13 Thông báo.** Bảng `notifications` và hàm `notify()` đã có. `notify()` mặc định **gửi kèm email** cho tài khoản thật. Gửi quảng bá hàng loạt không được gửi email (AGENTS §9: không gửi thật).
- **#25 Thư viện media.** `app/static/uploads/` có 2.760 file ở thư mục gốc (ảnh sản phẩm tải lên), cộng `avatars/`, `reviews/`, `templates/`. Ảnh được dùng ở `products.thumbnail`, `product_images.image_path`, `reviews.image_path`, `users.avatar_path`.
- **#27 Cài đặt.** Thông tin cửa hàng (2 địa chỉ, hotline, email) viết cứng ở `components/Layout.tsx:432-452` và `pages/Contact.tsx:66-68`. Tiêu đề và mô tả SEO viết cứng trong `app/templates/react.html:11-13`. Bảng `settings` (khóa–giá trị) đã có.

## 3. User stories
- Là quản trị viên, tôi muốn xem mỗi size đã nhập, bán, trả lại bao nhiêu và khi nào, để đối chiếu tồn kho.
- Tôi muốn xem mọi đánh giá, lọc theo số sao và có ảnh, và xóa đánh giá vi phạm.
- Tôi muốn thấy khách chia theo nhóm (chưa mua, mới, thân thiết, VIP, lâu không quay lại) để chăm sóc.
- Tôi muốn gửi một thông báo trong ứng dụng tới một nhóm khách.
- Tôi muốn xem ảnh đã tải lên, biết ảnh nào đang được dùng, và dọn ảnh không dùng.
- Tôi muốn sửa thông tin cửa hàng và SEO mà không phải sửa code.

## 4. Acceptance criteria
- [ ] **#6** `GET /admin/stock-movements?start&end` (ngày giờ Việt Nam, tối đa 366 ngày). Mỗi dòng gồm thời điểm, sản phẩm, size, thay đổi ±n, loại (Nhập kho / Bán / Hủy đơn trả kho), mã phiếu hoặc mã đơn, người thực hiện. Mới nhất trước; tổng nhập, bán, trả. Trang `/quan-tri/bien-dong-kho` lọc theo loại và có ô tìm. Trang ghi rõ: sửa tồn trực tiếp không có trong lịch sử.
- [ ] **#7** `GET /admin/reviews` trả mọi đánh giá, mới nhất trước: sản phẩm, khách, số sao, nội dung, ảnh, `simulated`, ngày. `DELETE /admin/reviews/{id}` xóa đánh giá và ảnh của nó trong `uploads/reviews/`, rồi ghi nhật ký (`audit`, khu vực `review`). Trang `/quan-tri/danh-gia-khach` lọc theo sao, có ảnh, thật/mô phỏng. Quyền xóa đánh giá mô phỏng: xem Decisions.
- [ ] **#11** `GET /admin/users` thêm hai field: `spent` (tổng tiền đơn chưa hủy) và `last_order_at`. Không đổi field cũ. Nhóm tính ở giao diện theo luật cố định:
  - Chưa mua: 0 đơn.
  - Mới: 1 đơn chưa hủy.
  - Thân thiết: từ 2 đơn chưa hủy.
  - VIP: chi ≥ 5.000.000₫.
  - Lâu không quay lại: lần mua cuối quá 90 ngày.

  Một khách có thể thuộc VIP hoặc "Lâu không quay lại" cùng lúc với nhóm theo số đơn. Trang `/quan-tri/nhom-khach` có thẻ đếm từng nhóm và bảng khách. Báo cáo Khách hàng thêm "Chi tiêu" và xếp hạng theo tiền.
- [ ] **#13** `POST /admin/notifications {title, body, audience, product_id?}`, trong đó `audience` là `all` hoặc một nhóm của #11. Lệnh này tạo thông báo `kind='promo'` trong ứng dụng, **không gửi email**, và trả số người nhận. Ghi nhật ký khu vực `notification`. Trang `/quan-tri/thong-bao` có form, xem trước số người nhận, và danh sách đã gửi (đọc từ nhật ký). Ai nhận được: xem Decisions.
- [ ] **#25** `GET /admin/media` liệt kê file trong `uploads/` (đường dẫn, thư mục, dung lượng, ngày sửa, ảnh đang được dùng ở đâu). Trang `/quan-tri/media` dạng lưới ảnh có phân trang, lọc theo thư mục và "chưa dùng". Quyền xóa: xem Decisions. Nếu được xóa: `DELETE /admin/media?path=` chỉ nhận file trong `app/static/uploads/`, chặn `..` và đường dẫn tuyệt đối, kiểm tra lại "chưa dùng" ở server trước khi xóa, ghi nhật ký. Không bao giờ đụng `app/static/images/`.
- [ ] **#27** Phạm vi: xem Decisions. Bản đề xuất:
  - `GET/PUT /admin/store` lưu `settings['store_info']` (tên các cửa hàng và địa chỉ, hotline, email). Có `GET /api/store` công khai cho footer và trang Liên hệ đọc; khi chưa có cài đặt thì dùng đúng giá trị đang viết cứng.
  - SEO: `settings['seo']` (tiêu đề, mô tả), được `react.html` chèn khi trả trang, có escape HTML.
  - Hai mục "Thông báo" và "Tích hợp" giữ "Sắp có".
- [ ] Mỗi mục làm xong thì gỡ nhãn "Sắp có" trên sidebar. Mọi endpoint mới đều nằm dưới router admin (`Depends(admin_user)`), validate bằng Pydantic, có test.

## 5. Functional requirements
- FR1 #6: hàm `stock_movements(db, since, until)` trong `app/services/inventory.py` ghép 3 nguồn, sắp theo thời điểm giảm dần, tối đa 2.000 dòng.
- FR2 #7: `services/admin_ops.py` có `delete_review(db, review)`, xóa file ảnh sau khi commit. Ảnh chỉ bị xóa khi nằm trong `uploads/reviews/`.
- FR3 #11: thêm `spent` và `last_order_at` vào `serialize_admin_user`, tính bằng một truy vấn gộp theo `Order.user_id`. Luật chia nhóm viết một lần ở `frontend` (`segments.ts`) và một lần ở server (`services/segments.py`) cho #13. Có test giữ hai bản giống nhau trên cùng một bộ dữ liệu.
- FR4 #13: dùng `Notification(...)` trực tiếp, không qua `notify()`, để không gửi email. Giới hạn 2.000 người nhận mỗi lần; tiêu đề tối đa 200 ký tự, nội dung tối đa 1.000.
- FR5 #25: chỉ đọc đuôi ảnh (`.jpg .jpeg .png .webp .avif`). Ảnh "đang dùng" xác định bằng đối chiếu đường dẫn với 4 cột ở mục 2, và với biến thể AVIF/WebP cùng tên gốc.
- FR6 #27: `PUT` validate độ dài, email, số điện thoại. `react.html` nhận giá trị qua context của template (Jinja tự escape).

## 6. Non-functional requirements
- **Bảo mật:** chỉ admin; CSRF giữ nguyên; xóa file phải chặn path traversal và có test. Không lộ giá trị `.env` (#27 không có "Tích hợp").
- **Dữ liệu:** không ghi email thật. Đánh giá và khách mô phỏng giữ nhãn "Mô phỏng".
- **Hiệu năng:**
  - `media` quét khoảng 2.800 file, cần dưới 1 giây; không tạo thumbnail mới.
  - `stock-movements` có giới hạn số dòng.
- **Giao diện:** cùng kiểu với 5 màn hình đợt S, AA ở cả hai giao diện, chữ tối thiểu 11px, kiểm tra ở 390 px và 1440 px.

## 7. Architecture impact
- routes: `app/routes/admin.py` thêm khoảng 9 endpoint; `app/routes/api.py` thêm `GET /api/store` (nếu làm #27).
- services: `inventory.py`, `admin_ops.py`, `segments.py` (mới), `store_settings.py` (mới, nếu làm #27).
- `app/main.py`: route SPA cho trang mới đã có sẵn (`/quan-tri/{section}`). Phần chèn SEO vào `react.html` sửa ở hàm trả shell.
- Không đổi models, Alembic hay `ai/`.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Sửa | `GET /admin/users` thêm `spent`, `last_order_at` | Có (chỉ thêm field) |
| Mới | `GET /admin/stock-movements` | Có |
| Mới | `GET /admin/reviews`, `DELETE /admin/reviews/{id}` | Có |
| Mới | `POST /admin/notifications` | Có |
| Mới | `GET /admin/media` (+ `DELETE /admin/media` nếu được duyệt) | Có |
| Mới | `GET/PUT /admin/store`, `GET /api/store`; `GET/PUT /admin/seo` | Có |
| Bảng/cột | Không. Khóa mới trong `settings`: `store_info`, `seo` | — |

## 9. Affected files
- Backend: `app/routes/admin.py`, `app/routes/api.py`, `app/main.py`, `app/schemas/__init__.py`, `app/services/{inventory,admin_ops,segments,store_settings}.py`, `app/templates/react.html`.
- Frontend: `pages/admin/{Admin,adminUi,Reports}.tsx` và một file trang mới `pages/admin/Operations.tsx`; `components/Layout.tsx`, `pages/Contact.tsx`; `types.ts`, `segments.ts`.
- CSS: một khối mới cuối `editorial.css`.
- Test: `tests/test_admin_backlog_m.py` (mới), `frontend/src/test/segments.test.ts` (mới).
- Docs: README, `docs/architecture/overview.md` (endpoint), `docs/design/ui-guidelines.md`, backlog.

## 10. Implementation steps (mỗi bước: pytest → typecheck/lint/vitest → build)
1. #11: field mới cho users + luật nhóm (hai bản) + trang Nhóm khách + cập nhật Báo cáo Khách hàng.
2. #6: biến động kho.
3. #7: đánh giá.
4. #13: thông báo (dùng nhóm của bước 1).
5. #25: thư viện media.
6. #27: cửa hàng + SEO.
7. Sidebar, docs, Playwright trên server cô lập 8012 (1440 sáng / 390 tối), e2e.

## 11. Testing strategy
- **pytest:** cho mỗi endpoint, kiểm:
  - quyền: khách gọi nhận 403;
  - validate input;
  - kết quả trên dữ liệu thử;
  - xóa đánh giá thì ảnh biến mất;
  - media chặn `../`, chặn file đang dùng, không đụng `images/`;
  - thông báo không gửi email (`mailer.outbox` không đổi), chỉ tới đúng nhóm;
  - SEO được escape;
  - footer có giá trị mặc định khi chưa cài.
- **vitest:** luật chia nhóm.
- **Trình duyệt:** chỉ trên server cô lập, vì các thao tác có ghi dữ liệu.

## 12. Risks
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Xóa nhầm ảnh đang dùng | Mất ảnh sản phẩm | Server kiểm lại trước khi xóa, chỉ trong `uploads/`, có xác nhận, ghi nhật ký |
| Gửi thông báo hàng loạt nhầm | Làm phiền khách | Xem trước số người nhận, giới hạn 2.000, không email |
| Lịch sử kho lệch tồn thực | Hiểu sai | Ghi rõ sửa tồn trực tiếp không được ghi |
| Luật nhóm ở 2 nơi lệch nhau | Số người nhận ≠ số trên trang | Test so sánh trên cùng dữ liệu |
| SEO chèn HTML | XSS | Jinja autoescape + test |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; `pytest -q` chạy, báo đúng con số.
- [ ] Docs và README cập nhật; backlog ghi tiến độ.
- [ ] Kiểm tra trình duyệt 2 cỡ màn hình.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Không thêm bảng/cột trong đợt M | Đề xuất |
| 05/12/2026 | Duyệt plan; #27 chỉ làm Cửa hàng + SEO, "Thông báo" và "Tích hợp" giữ "Sắp có" | Chủ dự án |
| 05/12/2026 | Thư viện media: xem và xóa ảnh **chưa dùng** (server kiểm lại, có xác nhận, ghi nhật ký) | Chủ dự án |
| 05/12/2026 | Xóa được **cả đánh giá mô phỏng** | Chủ dự án |
| 05/12/2026 | Thông báo gửi tới **mọi tài khoản kể cả mô phỏng**, chọn được nhóm; chỉ trong ứng dụng, không email | Chủ dự án |

## Progress log
- 2026-12-05: tạo plan (draft); chủ dự án duyệt cùng ngày.
- 2026-12-05: xong cả sáu mục.
  - Backend: `services/segments.py`, `media.py`, `store_settings.py` (mới); `inventory.stock_movements`; `admin_ops.order_totals` / `delete_review`; endpoint ở cuối `routes/admin.py`; `GET /api/store`; SEO đưa vào `react.html`.
  - Frontend: `pages/admin/Operations.tsx`, `segments.ts`, `storeInfo.ts`. Chân trang và trang Liên hệ đọc thông tin cửa hàng. Báo cáo Khách hàng có cột Chi tiêu.
  - Không đổi schema. Thêm field (`kept_orders`, `spent`, `last_order_at`) vào `GET /admin/users`, không đổi hay bỏ field cũ.
  - Kiểm chứng:
    - pytest 227 passed, 5 skipped (thêm `tests/test_admin_backlog_m.py`, 10 test);
    - vitest 68/68 (thêm `segments.test.ts`, dùng chung `tests/fixtures/segment_cases.json`);
    - typecheck, oxlint, ruff sạch;
    - Playwright trên server cô lập 46/46, desktop 1440 sáng và điện thoại 390 tối;
    - e2e 28/28.
  - Giới hạn đã biết:
    - sửa tồn trực tiếp trong form sản phẩm không ghi vào lịch sử biến động;
    - đơn mô phỏng tạo sẵn không có sự kiện hủy nên không có dòng hoàn kho;
    - chân trang ở tab đang mở chỉ đổi sau khi tải lại trang;
    - xóa ảnh trong Thư viện media chưa thử trên trình duyệt, vì server cô lập dùng chung thư mục `uploads` thật (chỉ thử bằng pytest với ảnh tạm).
