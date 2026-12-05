---
title: Trang quản trị — xóa đơn hàng, xóa sản phẩm, xóa mã giảm giá, tạo/sửa/xóa người dùng
status: done
created: 2026-12-01
owner: Chủ shop (yêu cầu 01/12/2026)
related: [2026-10-25-auth-redesign.md]
---

# Trang quản trị — xóa đơn hàng, sản phẩm, mã giảm giá; quản lý người dùng

## 1. Business objective
Quản trị viên dọn được dữ liệu tạo nhầm hoặc không còn dùng (đơn đã hủy, sản phẩm nhập nhầm, mã giảm giá cũ) và tự quản lý
tài khoản (tạo, sửa, đặt lại mật khẩu, phân quyền, xóa) ngay trên trang quản trị, **mà không làm hỏng dữ liệu luận văn**
(1.552 khách mô phỏng, 43.700 tương tác, run đánh giá #30).

## 2. Problem statement
- Đơn hàng: chỉ xem / đổi trạng thái / xác nhận thanh toán (`app/routes/admin.py:207-253`), không xóa được.
- Sản phẩm: `DELETE /api/admin/products/{id}` chỉ **ngừng bán** (`active = False`, `admin.py:144-151`); danh sách quản trị chỉ
  trả hàng đang bán (`admin.py:81-88`) nên không thấy và không bán lại được hàng đã ngừng; không có xóa vĩnh viễn.
- Mã giảm giá: có tạo / sửa (`admin.py:275-303`), không có xóa.
- Người dùng: chỉ có `GET /api/admin/users` (`admin.py:187-191`); trang "Khách hàng" (`frontend/src/pages/admin/Customers.tsx`)
  chỉ đọc.

## 3. User stories
- Là quản trị, tôi muốn xóa một đơn **đã hủy** để danh sách đơn gọn.
- Là quản trị, tôi muốn xóa vĩnh viễn sản phẩm tạo nhầm (chưa có dữ liệu), và bán lại sản phẩm đã ngừng bán.
- Là quản trị, tôi muốn xóa mã giảm giá không dùng nữa.
- Là quản trị, tôi muốn tạo tài khoản (khách hoặc quản trị), sửa thông tin / vai trò, đặt lại mật khẩu, và xóa tài khoản chưa mua hàng.

## 4. Acceptance criteria
- [ ] Given đơn "Đã hủy" When bấm Xóa và xác nhận Then đơn, dòng hàng, lịch sử trạng thái biến mất; thông báo của khách trỏ tới đơn đó còn lại nhưng không còn link đơn.
- [ ] Given đơn ở trạng thái khác "Đã hủy" When gọi xóa Then 409 "Chỉ xóa được đơn đã hủy…", nút Xóa không hiện ở giao diện.
- [ ] Given sản phẩm chưa có đơn hàng, tương tác, đánh giá, log gợi ý When "Xóa vĩnh viễn" Then sản phẩm, biến thể, ảnh, embedding, yêu thích, dòng giỏ hàng của nó bị xóa.
- [ ] Given sản phẩm đã có dữ liệu When "Xóa vĩnh viễn" Then 409 kèm lý do (vd "đã có 12 đơn hàng, 340 tương tác") và gợi ý "Ngừng bán".
- [ ] Given sản phẩm đã ngừng bán When "Bán lại" Then sản phẩm hiện lại trên cửa hàng.
- [ ] Given mã giảm giá When Xóa Then mã biến mất; đơn cũ vẫn giữ chữ mã (`orders.voucher_code` là chuỗi, không phải khóa ngoại).
- [ ] Given form tạo người dùng hợp lệ When Lưu Then tài khoản đăng nhập được bằng mật khẩu đã đặt; email/username trùng → 409.
- [ ] Given sửa người dùng có nhập mật khẩu mới When Lưu Then mật khẩu đổi và mọi phiên đăng nhập của người đó bị thu hồi.
- [ ] Given người dùng có đơn hàng, hoặc là khách mô phỏng When Xóa Then 409 kèm lý do; nút Xóa bị vô hiệu ở giao diện.
- [ ] Given quản trị đang đăng nhập When tự xóa mình / tự hạ quyền, hoặc xóa / hạ quyền quản trị cuối cùng Then 409.
- [ ] Mọi thao tác trên được ghi vào nhật ký quản trị (`services/audit.record`).

## 5. Functional requirements
- FR1 Xóa đơn: chỉ đơn `status == 'Đã hủy'` (tồn kho và lượt dùng mã đã được hoàn khi hủy — `commerce.cancel_order`,
  `app/services/commerce.py:101-111`). Xóa `Order` (cascade `OrderItem`, `OrderEvent`); `Notification.order_id` của đơn đó đặt NULL.
  Tương tác "purchase" (dữ liệu AI) **giữ nguyên**.
- FR2 Sản phẩm: giữ nguyên `DELETE /products/{id}` = ngừng bán. Thêm "bán lại" và "xóa vĩnh viễn". Xóa vĩnh viễn chỉ khi không có
  `OrderItem` (qua biến thể), `Interaction`, `Review`, `RecommendationLog`, `RecEvent`; khi đó xóa `ProductVariant`, `ProductImage`,
  `ProductEmbedding` (+ file `.npz` của riêng sản phẩm đó), `Favorite`, `CartItem`, `Notification.product_id` → NULL.
  Danh sách quản trị có thêm chế độ xem hàng đã ngừng bán.
- FR3 Xóa mã giảm giá: xóa hẳn (đơn cũ giữ chuỗi mã).
- FR4 Tạo người dùng: họ tên, email, username (tùy chọn), SĐT (tùy chọn), vai trò `user|admin`, mật khẩu ≥ 8 ký tự (Argon2 như đăng ký),
  `email_verified = True`, `simulated = False`.
- FR5 Sửa người dùng: các trường trên; mật khẩu mới tùy chọn → băm lại + `revoke_sessions`. Không sửa được tài khoản mô phỏng? → **được sửa**
  (chỉ chặn xóa) — xem Decisions.
- FR6 Xóa người dùng: chặn nếu có `Order` hoặc `simulated = True` hoặc là chính mình hoặc quản trị cuối cùng. Khi xóa: `Session`, `Cart`+`CartItem`,
  `Favorite`, `Notification`, `Interaction`, `Review`, `RecommendationLog`, `RecEvent.user_id` → NULL, `NewsletterSubscriber.user_id` → NULL
  (đã `SET NULL`), `EmailCode` theo email, rồi `User`.
- FR7 Hạ quyền: không tự hạ quyền mình, không hạ quyền quản trị cuối cùng.

## 6. Non-functional requirements
- Bảo mật: mọi endpoint dưới router `/api/admin` (đã có `Depends(admin_user)`), giữ middleware CSRF; validate bằng Pydantic; không nhận `user_id`
  của người thao tác từ client; mật khẩu không bao giờ trả về; ghi audit **không** chứa mật khẩu.
- Toàn vẹn: mỗi thao tác xóa trong một transaction; điều kiện chặn kiểm tra ở server (UI chỉ phản ánh).
- Dữ liệu luận văn: không xóa được khách mô phỏng, đơn chưa hủy, sản phẩm có tương tác → run #30 / dữ liệu CF không đổi.
- Giao diện: tiếng Việt, modal xác nhận trước khi xóa (kiểu modal hiện có ở `Products.tsx:216-226`), responsive desktop + ~390 px.

## 7. Architecture impact
- `routes/admin.py`: endpoint mỏng; logic xóa/kiểm tra đặt trong **service mới** `app/services/admin_ops.py` (dùng lại ở test, không copy giữa route).
- `schemas`: thêm `AdminUserIn` (tạo) và `AdminUserUpdate` (sửa).
- `models`: **không đổi schema** (không cần revision Alembic).
- Frontend: `Orders.tsx`, `Products.tsx`, `Vouchers.tsx`, `Customers.tsx`; build lại `app/static/dist`.
- Không vi phạm phân lớp (services không import routes — `tests/test_architecture.py`).

## 8. Data flow
```text
Admin UI (React, frontend/src/pages/admin/*) → /api/admin/... (admin.py, admin_user) → services/admin_ops.py
  → models (SQLAlchemy) → PostgreSQL hyma ; audit.record → Setting 'audit_log'
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint mới | `DELETE /api/admin/orders/{id}` → 200 `{ok}` · 404 · 409 (chưa hủy) | Có (mới) |
| Endpoint đổi (tham số mới) | `GET /api/admin/products?archived=1` → sản phẩm đã ngừng bán + `usage` (số đơn, tương tác, đánh giá) | Có: không tham số = như cũ |
| Endpoint mới | `POST /api/admin/products/{id}/restore` → 200 sản phẩm | Có |
| Endpoint mới | `DELETE /api/admin/products/{id}/permanent` → 200 · 404 · 409 (`detail` nêu số đơn/tương tác/đánh giá) | Có |
| Giữ nguyên | `DELETE /api/admin/products/{id}` = ngừng bán | Không đổi |
| Endpoint mới | `DELETE /api/admin/vouchers/{id}` → 200 · 404 | Có |
| Endpoint mới | `POST /api/admin/users` (201) · `PUT /api/admin/users/{id}` (200) · `DELETE /api/admin/users/{id}` (200) · 404 · 409 · 422 | Có |
| Endpoint đổi (field mới) | `GET /api/admin/users` thêm `orders` (số đơn) để UI biết có xóa được không | Có (chỉ thêm field) |
| Bảng/cột | Không có | — |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/services/admin_ops.py` | Tạo | delete_cancelled_order, product_usage, purge_product, delete_user, guard admin cuối cùng |
| `app/routes/admin.py` | Sửa | 7 endpoint mới, `archived` cho danh sách sản phẩm, `orders` cho danh sách user, audit |
| `app/schemas/__init__.py` | Sửa | `AdminUserIn`, `AdminUserUpdate` |
| `frontend/src/pages/admin/Orders.tsx` | Sửa | Nút Xóa cho đơn đã hủy + modal xác nhận |
| `frontend/src/pages/admin/Products.tsx` | Sửa | Tab/bộ lọc "Đã ngừng bán", nút Bán lại, Xóa vĩnh viễn |
| `frontend/src/pages/admin/Vouchers.tsx` | Sửa | Nút Xóa + modal |
| `frontend/src/pages/admin/Customers.tsx` | Sửa | Nút Thêm người dùng, Sửa, Xóa; form modal |
| `frontend/src/types.ts` | Sửa | Kiểu cho user admin (orders, …) nếu cần |
| `app/static/dist/*` | Build | `npm run build` |
| `tests/test_admin_manage.py` | Tạo | Test các endpoint + điều kiện chặn |
| `docs/architecture/overview.md`, `README.md` | Sửa | Liệt kê endpoint / chức năng quản trị mới |

## 11. Implementation steps
1. `admin_ops.py` + schemas — kiểm chứng: import được, ruff sạch.
2. Endpoint đơn hàng + mã giảm giá + test — `pytest tests/test_admin_manage.py`.
3. Endpoint sản phẩm (archived/restore/permanent) + test (sản phẩm mới tạo xóa được; sản phẩm seed có tương tác → 409).
4. Endpoint người dùng + test (tạo/đăng nhập, trùng email 409, đổi mật khẩu thu hồi phiên, chặn xóa có đơn / mô phỏng / chính mình / admin cuối).
5. Giao diện 4 trang + `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
6. Kiểm tra trình duyệt bằng server cô lập `scripts/browser_checks/` (không ghi DB `hyma`), desktop + 390 px.
7. Docs + `pytest -q` toàn bộ.

## 12. Testing strategy
- pytest mới `tests/test_admin_manage.py` (client + admin fixture, SQLite tạm): mỗi endpoint 200/404/409/403 (khách thường), CSRF giữ nguyên.
- Chạy lại toàn bộ `pytest -q` (baseline hiện tại 157 passed, 5 skipped).
- Frontend: typecheck, lint, vitest, build.
- UI: kiểm tra trên server cô lập (không đụng DB thật) ở desktop và ~390 px.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Xóa nhầm dữ liệu luận văn | Run #30 không tái lập | Chặn ở server: khách mô phỏng, đơn chưa hủy, sản phẩm có tương tác |
| Khóa ngoại bị bỏ sót khi xóa user/sản phẩm | 500 / dữ liệu mồ côi | Liệt kê đủ bảng (mục 5), test xóa thật trên SQLite + PostgreSQL test nếu có |
| Tự khóa mình khỏi trang quản trị | Mất quyền admin | Chặn tự xóa / tự hạ quyền / quản trị cuối cùng |
| File embedding `.npz` riêng sản phẩm | File mồ côi | Xóa đúng file của sản phẩm đó (chỉ khi sản phẩm bị xóa vĩnh viễn) |

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Frontend typecheck/lint/test/build sạch, `app/static/dist` cập nhật
- [x] Kiểm tra UI desktop + 390 px (server cô lập)
- [x] Docs/README cập nhật
- [x] Tự review (phân quyền, CSRF, mật khẩu, khóa ngoại) — không có mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-12-01 | Chỉ xóa được đơn **đã hủy**; tương tác mua giữ nguyên | Chủ shop |
| 2026-12-01 | Sản phẩm: xóa vĩnh viễn **chỉ khi chưa có dữ liệu**; có dữ liệu thì Ngừng bán; thêm Bán lại | Chủ shop |
| 2026-12-01 | Người dùng: chặn xóa khi có đơn hàng hoặc là khách mô phỏng; không tự xóa/hạ quyền mình, không xóa/hạ quyền admin cuối cùng | Chủ shop |
| 2026-12-01 | Tạo/sửa người dùng: họ tên, email, username, SĐT, vai trò, đặt lại mật khẩu (đổi mật khẩu → thu hồi phiên) | Chủ shop |
| 2026-12-01 | Mã giảm giá: xóa hẳn được (đơn cũ giữ chuỗi mã) | Chủ shop (duyệt plan) |
| 2026-12-01 | Khách mô phỏng: sửa được thông tin, chỉ chặn xóa | Chủ shop (duyệt plan) |
| 2026-12-01 | Bổ sung theo yêu cầu: nút **Xóa vĩnh viễn** ngay trong danh sách đang bán (cùng quy tắc: chỉ món chưa có dữ liệu; 404/404 món hiện có đều đã có tương tác nên nút bị khóa kèm lý do); icon Ngừng bán đổi sang hộp lưu trữ | Chủ shop (chọn "giữ quy tắc, thêm nút") |
| 2026-12-01 | Phát hiện khi test: mở trang sản phẩm ghi một tương tác "xem", kể cả của admin. Lượt xem của **tài khoản quản trị** không tính là dữ liệu chặn xóa vĩnh viễn (bị xóa theo sản phẩm); tương tác của khách vẫn chặn | AI (điều chỉnh khi triển khai, báo chủ shop) |

## Progress log
- 2026-12-01: Tạo plan (draft) sau khảo sát code và 4 quyết định của chủ shop.
- 2026-12-01: Chủ shop duyệt plan → in-progress.
- 2026-12-01: Triển khai xong. `app/services/admin_ops.py` (mới), `routes/admin.py` (7 endpoint + `archived` + `orders`), `schemas` (AdminUserIn/Update), 4 trang quản trị, `tests/test_admin_manage.py` (6 test). Kết quả: `pytest -q` 163 passed, 5 skipped (baseline 157 passed); ruff sạch; frontend typecheck/lint sạch, vitest 44/44, build OK. UI trên server cô lập (`scripts/browser_checks/isolated_server.py`, không đụng DB hyma): 14/14 bước đạt, desktop 1440 px + 390 px, không lỗi JS. Còn lại: file ảnh đại diện của tài khoản bị xóa không tự xóa khỏi `app/static/uploads/`; admin tự đổi mật khẩu của mình ở trang này sẽ bị đăng xuất (đúng quy tắc thu hồi phiên).
- 2026-12-01: Bổ sung xóa vĩnh viễn từ danh sách đang bán: `admin_ops.product_usage_map` (đếm gộp), `GET /api/admin/products` có `usage`, Products.tsx dùng hook chung `useProductActions`; test mới `test_an_unused_product_can_be_purged_from_the_active_list`.
