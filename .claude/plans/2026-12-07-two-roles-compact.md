---
title: Hoàn thiện mô hình 2 vai trò — bản gọn (khóa tài khoản, lưu thông tin dòng đơn, loại admin khỏi dữ liệu gợi ý)
status: done
created: 2026-12-07
owner: Chủ dự án HỲ.MA
related: [../../docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md, 2026-12-05-admin-l5-roles.md, 2026-12-07-admin-order-details.md]
---

# Hoàn thiện mô hình 2 vai trò — bản gọn

Phạm vi do chủ dự án chọn ngày 07/12/2026: mục **1, 2, 3, 4, 8, 12, 13, 14, 16, 19, 24** trong bảng 24 đầu việc lập từ
[báo cáo kiểm tra hai vai trò trước triển khai](https://github.com/DC22V7N545-NguyenThiHaMy/DC22V7N545_NguyenThiHaMy_LUAN_VAN/blob/f6565e6bac27bf5b09ed61c9fef31e78bc674d4e/BAO_CAO_KIEM_TRA_2_VAI_TRO.md), cùng phân tích mục 15 (Phụ lục A). Mã mục dùng lại số trong bảng đó.

| Mục | Nội dung | Gói |
| --- | --- | --- |
| 1, 2 | Khóa/mở tài khoản khách (backend + giao diện) | G4 |
| 3 | Chỉ `user` và `admin` được hoạt động; tài khoản vai trò cũ chờ xét duyệt | G4 |
| 4 | `edit_user` không ghi đè vai trò cũ, không xóa `staff_role_id` | G4 |
| 8 | Lưu tên, size, màu, ảnh sản phẩm vào dòng đơn lúc đặt | G5 |
| 12, 13 | Loại tài khoản admin khỏi dữ liệu huấn luyện, đánh giá, báo cáo hành vi khách | G2 |
| 14 | Chạy lại đánh giá, lưu kết quả mới, không ghi đè kết quả cũ | G3 |
| 16 | Dự phòng khi API gợi ý lỗi (chi tiết, trang chủ, Dành cho bạn) | G1 |
| 19 | Sửa 2 chỗ lệch trong script E2E | G1 |
| 24 | Tài liệu và báo cáo nghiệm thu | G7 |
| 15 | Phân tích + phương án tối thiểu cho tín hiệu mua | Phụ lục A, G6 |

## 1. Business objective

Hoàn thiện ranh giới hai vai trò cho luận văn mà không làm hỏng luồng bán hàng và hệ gợi ý đang chạy:
quản trị viên khóa được tài khoản khách, lịch sử đơn hiển thị đúng thông tin lúc mua, và dữ liệu hành vi dùng cho
CF + CLIP chỉ là hành vi khách hàng.

## 2. Problem statement

Đã đối chiếu mã nguồn ngày 07/12/2026 (thư mục làm việc trên HEAD `fefff70`, còn nhiều thay đổi chưa commit).

| Vấn đề | Bằng chứng |
| --- | --- |
| Chưa có trạng thái khóa; giao diện ghi “Tài khoản bị khóa — Chưa hỗ trợ” | `app/models/__init__.py` (`User` không có cột khóa), `frontend/src/pages/admin/Customers.tsx:162` |
| Mọi vai trò khác `admin` được coi là khách và đăng nhập bình thường | `app/services/auth.py:101` (`account_role`), test `tests/test_admin_l5.py:46` đang xác nhận hành vi này |
| Sửa tài khoản luôn ghi đè `role` và đặt `staff_role_id = None`; nhật ký so với vai trò đã ánh xạ nên bỏ sót `staff → user` | `app/routes/admin.py:360-385` |
| Dòng đơn chỉ lưu giá và số lượng; tên, ảnh, size, màu đọc từ catalog hiện tại | `app/models/__init__.py:215`, `app/routes/api.py:464`, `app/routes/admin.py:413`, `app/services/returns.py:178` |
| CF, đánh giá, job huấn luyện, thống kê đọc toàn bộ `interactions`, gồm 145 dòng của admin (143 xem, 2 giỏ) | `app/ai/hybrid_recommender.py:49`, `app/ai/evaluation.py:99`, `app/routes/admin.py:32,59,758,859,883`, `app/services/methodology.py:77`, `app/services/experiments.py:83`, `app/services/analytics.py:32,103`, `app/services/overview.py:57`, `scripts/train_cf.py:14`, `scripts/robustness_check.py:106` |
| Lỗi API “Tương tự” làm hỏng cả trang chi tiết; trang chủ ẩn khối Dành cho bạn khi lỗi; trang Dành cho bạn chỉ báo lỗi | `frontend/src/pages/Detail.tsx:90`, `frontend/src/pages/Home.tsx:326-327`, `frontend/src/pages/ForYou.tsx:263` |
| Script E2E chờ tiêu đề cũ và class `.home-rails-folder` đã bỏ | `scripts/browser_checks/site_checks.py:54,88`, `frontend/src/pages/Home.tsx:276-292` |

**Phát hiện cần lưu ý cho luận văn:** README ghi ngày 06/12/2026 có **149 tương tác thật** (không mô phỏng). Báo cáo
Codex đếm 145 tương tác không mô phỏng là của tài khoản admin. Nếu đúng, gần như toàn bộ “tương tác thật” là thao tác
kiểm tra của quản trị viên. Bước G2 sẽ đếm lại (chỉ đọc) trước khi sửa câu chữ trong README hay luận văn.

## 3. User stories

- Là quản trị viên, tôi muốn khóa tài khoản khách vi phạm để người đó không đăng nhập và mọi phiên đang mở bị đóng, mà đơn và lịch sử vẫn giữ nguyên.
- Là quản trị viên, tôi muốn mở khóa tài khoản khi đã xử lý xong.
- Là quản trị viên, tôi muốn tài khoản mang vai trò cũ (`staff`, …) chờ tôi quyết định, không tự thành khách hay quản trị.
- Là khách hàng, tôi muốn xem lại đơn cũ đúng tên, ảnh, size đã mua dù cửa hàng đã đổi sản phẩm.
- Là người viết luận văn, tôi muốn CF, đánh giá và báo cáo hành vi chỉ dùng hành vi khách, và kết quả đánh giá mới được lưu riêng để so với run #44.
- Là khách hàng, tôi muốn trang sản phẩm vẫn mở được khi phần gợi ý gặp lỗi.

## 4. Acceptance criteria

- [x] Given khách đã bị khóa, When đăng nhập đúng mật khẩu, Then nhận 403 `{code: 'account_locked'}` với thông báo tiếng Việt; sai mật khẩu vẫn nhận 401 như cũ (không lộ trạng thái khóa). — `tests/test_account_lock.py::test_only_admin_can_lock_a_customer_and_all_sessions_end`.
- [x] Given khách đang đăng nhập ở 2 thiết bị, When admin khóa, Then mọi phiên bị thu hồi; request tiếp theo được coi là chưa đăng nhập (`/api/auth/me` trả `null`, API cần đăng nhập trả 401). — `tests/test_account_lock.py::test_only_admin_can_lock_a_customer_and_all_sessions_end` (hai phiên `first`, `second`).
- [x] Given tài khoản bị khóa, When xác nhận email, đặt lại mật khẩu hoặc đăng nhập Google/Facebook, Then không tạo phiên (403 hoặc chuyển về `/tai-khoan?google=locked`). — `test_verify_and_reset_do_not_open_sessions_for_locked_accounts`, `test_oauth_does_not_open_sessions_for_locked_or_pending_accounts` (Google và Facebook mock).
- [x] Given admin, When khóa tài khoản quản trị (kể cả chính mình), Then nhận 409; chỉ tài khoản `user` khóa được. — `tests/test_account_lock.py::test_only_admin_can_lock_a_customer_and_all_sessions_end` (409 khi khóa chính admin đang đăng nhập).
- [x] Given admin mở khóa, Then khách đăng nhập lại được; khóa/mở đều có dòng nhật ký với lý do. — `tests/test_account_lock.py::test_only_admin_can_lock_a_customer_and_all_sessions_end` (nhật ký `area=user` có lý do khi khóa và khi mở).
- [x] Given tài khoản có `role='staff'` (hoặc giá trị khác `user`/`admin`), When đăng nhập, Then nhận 403 `{code: 'account_pending'}`; phiên cũ không còn hiệu lực; DB vẫn giữ `role` và `staff_role_id` gốc. — `tests/test_admin_l5.py::test_legacy_staff_login_and_old_sessions_are_blocked`.
- [x] Given admin sửa họ tên tài khoản vai trò cũ mà không chọn vai trò, Then `role` và `staff_role_id` không đổi. Chỉ khi admin chọn rõ “Khách hàng” hoặc “Quản trị viên” thì vai trò mới đổi, nhật ký ghi vai trò gốc (`staff`) và vai trò mới. — `tests/test_admin_l5.py::test_employee_accounts_and_roles_cannot_be_created_or_granted`.
- [x] Given đơn đặt sau khi triển khai, When sản phẩm bị đổi tên/ảnh/ẩn, Then lịch sử đơn của khách, chi tiết đơn quản trị và yêu cầu đổi trả vẫn hiện tên, ảnh, size, màu lúc đặt (`snapshot: true`). — `tests/test_returns_points.py::test_new_order_and_return_keep_checkout_details_when_the_catalog_changes`.
- [x] Given đơn đặt trước khi triển khai, Then vẫn hiển thị như hiện nay (đọc catalog) và có `snapshot: false`; không có dòng dữ liệu cũ nào bị sửa. — Cùng test trên (dòng đơn để trống trả `snapshot: false`) và `tests/test_migrations.py::test_upgrade_0030_preserves_existing_accounts_and_order_lines`.
- [x] Given 145 tương tác của admin trong DB, Then CF runtime, `evaluate()`, job “Xây CF”, `train_cf.py`, `robustness_check.py`, thống kê tương tác, phễu, tổng quan, A/B và dữ liệu sức khỏe đều không tính chúng; 145 dòng vẫn còn trong bảng. — `tests/test_customer_interactions.py::test_historical_admin_events_are_excluded_but_still_exported`. Kiểm tra chỉ đọc `hyma` ngày 17/12/2026: vẫn còn 145 dòng của admin, không có dòng mới từ 08/12.
- [x] Given đánh giá chạy lại, Then có lượt chạy mới (ModelRun mới) và tệp JSON mới; run #44 và `artifacts/robustness-2026-12-06.json` không bị sửa. — `artifacts/evaluation-2026-12-07-loai-noi-bo.json`, `evaluation-2026-12-07-run-45-ban-sao.json`. `robustness-2026-12-06.json` không đổi nội dung từ commit `fefff70` (06/12). `hyma` có cả run #44 và #45.
- [x] Given API `/recommendations/similar/{id}` lỗi, Then trang chi tiết vẫn hiện sản phẩm, khu gợi ý hiện thông báo lỗi có nút thử lại. — `frontend/src/test/recommendationFallback.test.tsx` (“keeps the product page open and retries only similar products”).
- [x] Given API Dành cho bạn lỗi ở trang chủ hoặc trang Dành cho bạn, Then hiện danh sách “thiết kế được quan tâm” lấy từ catalog, ghi rõ chưa cá nhân hóa, không gửi impression/click vào số đo A/B. — Cùng tệp, ca `it.each` cho trang chủ và Dành riêng cho bạn (`track` không được gọi).
- [x] `RUN_E2E=1` cho kiểm tra cấu trúc đạt 37/37 (trừ 2 ca script tự bỏ qua do ảnh fixture). — Đạt ngày 07/12/2026 (xem Definition of Done). Ghi chú 17/12/2026: `site_checks.py` lỗi lại 1 ca vì trang quản trị Dữ liệu đổi tiêu đề thành “Chất lượng dữ liệu” sau đợt giao diện 09/12. Đây là lỗi phát sinh sau plan, xử lý riêng.

## 5. Functional requirements

- FR1 (mục 1): Cột `users.locked_at`, `users.locked_reason`. API khóa/mở chỉ cho admin, chỉ áp dụng tài khoản `role='user'`, bắt buộc lý do khi khóa (1–200 ký tự). Khóa thì thu hồi toàn bộ phiên, ghi `audit.record(area='user')`.
- FR2 (mục 1): Một hàm kiểm tra trạng thái duy nhất `account_block(user)` trong `app/services/auth.py`, trả `None` / `'locked'` / `'pending'`. Gọi trong `start_session` (mọi đường tạo phiên đi qua đây: `app/routes/auth.py:67,81,109,124,208,254,297`) và `optional_user` (mọi request).
- FR3 (mục 2): Trang Khách hàng: thay ô “Chưa hỗ trợ” bằng mục lọc “Tài khoản bị khóa” (đếm số khách), cột Trạng thái hiện nhãn “Đã khóa”, thêm nút Khóa/Mở khóa trong cột thao tác với hộp xác nhận (ô lý do khi khóa), toast sau khi thành công. Không đổi bố cục và phong cách hiện có.
- FR4 (mục 3): Vai trò hoạt động: `user`, `admin`. Giá trị khác (vai trò cũ) = “chờ xét duyệt”: không tạo phiên, phiên cũ vô hiệu. Không tự chuyển vai trò. Danh sách tài khoản trả thêm `account_state` và `stored_role` để admin thấy.
- FR5 (mục 4): `AdminUserUpdate.role` thành tùy chọn (`None` = giữ nguyên). `edit_user` không bao giờ gán `staff_role_id`. Đổi vai trò (bao gồm xét duyệt vai trò cũ) thì thu hồi phiên và ghi nhật ký vai trò gốc → mới.
- FR6 (mục 8): Cột `order_items.product_name`, `product_size`, `product_color`, `product_thumbnail` (cho phép NULL). Checkout ghi cả bốn. Một hàm dùng chung `order_line(item)` đọc thông tin dòng đơn: ưu tiên giá trị đã lưu, thiếu thì đọc catalog và đánh dấu `snapshot: false`. Dùng ở `serialize_order`, `admin_order_detail`, `returns` (danh sách dòng đổi trả). Không điền ngược dữ liệu cũ (xem Quyết định D1).
- FR7 (mục 12, 13): Một bộ lọc dùng chung trong `app/repositories/interactions.py` (file mới, lớp repositories để `ai/` dùng được): `shopper_only(statement)` thêm điều kiện `Interaction.user_id NOT IN (SELECT id FROM users WHERE role = 'admin')`. Áp cho mọi nơi đọc hành vi khách liệt kê ở mục 2, kể cả truy vấn tạo khóa phiên bản cache trong `fitted()`. `admin_ops.admin_ids()` dùng lại cùng định nghĩa. Danh sách tương tác thô của admin (`GET /api/admin/interactions`) và bản xuất `interactions` giữ đủ dòng nhưng thêm cột/field “Nội bộ”.
- FR8 (mục 12): Không ghi tương tác (`record`) và `rec_events` mới cho tài khoản admin (Quyết định D6). Dữ liệu cũ giữ nguyên.
- FR9 (mục 14): Chạy lại đánh giá theo Quyết định D5; lưu ModelRun mới + tệp `artifacts/evaluation-<ngày>-loai-noi-bo.json`; chạy `robustness_check.py` ra tệp ngày mới. Ghi bảng so sánh với run #44 vào báo cáo nghiệm thu.
- FR10 (mục 16): Trang chi tiết tải “Tương tự” riêng như hai danh sách gợi ý khác (lỗi → `LoadError` có thử lại). Trang chủ và Dành cho bạn: khi request gợi ý lỗi, gọi `GET /api/products?sort=popular&limit=…` và hiện với nhãn “Chưa tải được gợi ý cá nhân · đang hiện thiết kế được quan tâm”, nguồn `popular`, không gắn tracking.
- FR11 (mục 19): `site_checks.py:54` đổi `'nguoi-dung': 'Khách hàng'`; dòng 88 đổi `.home-rails-folder .home-rails-intro h3` thành `.home-rails-panel .home-rails-intro h3` và sửa nhãn ca kiểm tra cho đúng giao diện.
- FR12 (mục 15, tối thiểu): Trong một lần checkout, mỗi sản phẩm chỉ ghi một tín hiệu `purchase` dù mua nhiều size. Không đổi schema, không sửa dữ liệu cũ (Phụ lục A).

## 6. Non-functional requirements

- Bảo mật: kiểm tra khóa ở server; không lộ trạng thái khóa khi sai mật khẩu; giữ CSRF, throttle; API mới dùng `admin_user`, validate bằng Pydantic, không nhận `user_id` ngoài đường dẫn đã kiểm tra.
- Dữ liệu: không xóa tài khoản, đơn, tương tác, nhật ký; không sửa dòng cũ; revision chỉ thêm cột cho phép NULL.
- Hiệu năng: bộ lọc admin là một subquery trên `users.role` (vài dòng admin), không làm chậm đáng kể việc fit CF (~85 nghìn dòng).
- Giao diện: tiếng Việt, giữ bố cục và phong cách hiện tại; kiểm tra desktop và 390 px; mọi thao tác thêm/sửa có toast.
- Dữ liệu mô phỏng giữ cờ `simulated`; danh sách dự phòng không được gọi là cá nhân hóa hay AI.
- Tương thích: field JSON cũ giữ nguyên tên; field mới chỉ thêm.

## 7. Architecture impact

| Lớp | Thay đổi |
| --- | --- |
| models | `User` +2 cột, `OrderItem` +4 cột |
| db_migrations | Revision `0030` (idempotent, chỉ thêm cột) |
| repositories | File mới `interactions.py` (bộ lọc hành vi khách); hàm `order_line` (đặt cạnh serialize ở `repositories/`, hoặc `services/commerce.py` — chọn khi triển khai, không import từ routes) |
| services | `auth.py` (trạng thái tài khoản), `admin_ops.py` (khóa/mở, kiểm tra), `interactions.py` (bỏ qua admin), `returns.py`, `methodology.py`, `experiments.py`, `analytics.py`, `overview.py` |
| ai | `hybrid_recommender.py`, `evaluation.py` dùng bộ lọc từ repositories (đúng chiều phân lớp, đã có tiền lệ `repositories.catalog`) |
| routes | `auth.py` (mã lỗi mới, OAuth), `admin.py` (khóa/mở, sửa tài khoản, các truy vấn thống kê), `api.py` (checkout ghi thông tin dòng đơn, một tín hiệu mua/sản phẩm) |
| frontend | `Customers.tsx`, `types.ts`, `context.tsx` (thông báo OAuth), `Auth.tsx` (mã lỗi), `Detail.tsx`, `Home.tsx`, `ForYou.tsx` |
| scripts | `train_cf.py`, `robustness_check.py` (bộ lọc), `browser_checks/site_checks.py` |

Không thêm dependency. Không đụng giao diện JS cũ ngoài việc nó vẫn chạy (contract chỉ thêm field).

## 8. Data flow

```text
Đăng nhập / OAuth / xác nhận email / đặt lại mật khẩu → start_session → account_block(user) ─ chặn → 403 / redirect
Mọi request → optional_user → account_block(user) ─ chặn → coi như chưa đăng nhập
Admin → POST /api/admin/users/{id}/lock → admin_ops.lock_user → users.locked_* + revoke_sessions + audit
Checkout → OrderItem(product_name, product_size, product_color, product_thumbnail) → order_line() → /api/orders, /api/admin/orders, đổi trả
Hành vi: record() bỏ qua admin → interactions
CF / evaluate / thống kê → shopper_only(select(Interaction…)) → chỉ hành vi khách
```

## 9. API / database changes

### Database — revision `0030` (`db_migrations/versions/20261207_0030_account_lock_order_snapshot.py`)

| Bảng | Cột | Kiểu | Ghi chú |
| --- | --- | --- | --- |
| `users` | `locked_at` | `DateTime NULL` | NULL = đang hoạt động |
| `users` | `locked_reason` | `String(200) NULL` | Lý do khóa gần nhất |
| `order_items` | `product_name` | `String(150) NULL` | Bằng độ dài `products.name` |
| `order_items` | `product_size` | `String(20) NULL` | Bằng `product_variants.size` |
| `order_items` | `product_color` | `String(50) NULL` | Bằng `product_variants.color` |
| `order_items` | `product_thumbnail` | `String(300) NULL` | Đường dẫn ảnh chính lúc đặt |

Idempotent theo mẫu revision `0028` (kiểm tra cột trước khi `add_column`); `downgrade` để trống như các revision trước.
Không có `UPDATE` dữ liệu. Code cũ bỏ qua cột mới, nên quay lại code cũ không cần khôi phục DB.
Không thêm cột cho `interactions` (Phụ lục A, phương án C để sau).

### API

| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Mới | `POST /api/admin/users/{id}/lock` body `{reason: str 1–200}` → 200 tài khoản đã serialize; 404 không thấy; 409 nếu là admin/chính mình/đã khóa | Thêm mới |
| Mới | `POST /api/admin/users/{id}/unlock` → 200; 409 nếu chưa khóa | Thêm mới |
| Đổi | `GET /api/admin/users`: thêm `locked`, `locked_at`, `locked_reason`, `account_state` (`active`/`locked`/`pending_review`), `stored_role` (vai trò gốc khi là vai trò cũ, còn lại `null`). `role` vẫn chỉ `user`/`admin` | Chỉ thêm field |
| Đổi | `PUT /api/admin/users/{id}`: `role` tùy chọn, `null` = giữ nguyên. Không còn xóa `staff_role_id` | Client cũ luôn gửi `role` → hành vi như cũ với tài khoản `user`/`admin` |
| Đổi | `POST /api/auth/login`, `/verify-email`, `/reset-password`: thêm 403 `{code: 'account_locked' \| 'account_pending', message}`, chỉ sau khi mật khẩu/mã đúng | Thêm mã lỗi; client cũ hiện `message` |
| Đổi | OAuth callback: thêm kết quả `?google=locked`, `?google=pending` (và `facebook=`) | Thêm giá trị |
| Đổi | Phiên của tài khoản bị khóa / chờ duyệt: `/api/auth/me` trả `null`, API cần đăng nhập trả 401 | Hành vi mới theo yêu cầu |
| Đổi | `GET /api/orders`, `GET /api/admin/orders`, dòng đổi trả: mỗi dòng thêm `snapshot: bool`; `name`, `thumbnail`, `size`, `color` lấy từ thông tin đã lưu khi có | Chỉ thêm field |
| Đổi | `GET /api/admin/interactions` thêm `internal: bool`; bản xuất `interactions` thêm cột “Nội bộ” | Chỉ thêm |
| Đổi số liệu | `dashboard`, `overview`, `interactions/summary`, `online`, `dataset`, `methodology`, `ai/status` (cf_stats): số đếm hành vi không còn tính admin | Tên field giữ nguyên, giá trị đổi |
| Không đổi | `/api/recommendations/*`, `/api/products*`, checkout request/response | — |

## 10. Affected files and modules

| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `db_migrations/versions/20261207_0030_account_lock_order_snapshot.py` | Tạo | Cột mới |
| `app/models/__init__.py` | Sửa | `User.locked_*`, `OrderItem.product_*` |
| `app/services/auth.py` | Sửa | `account_block`, `start_session`, `optional_user`, `public_user` |
| `app/routes/auth.py` | Sửa | Mã lỗi khóa/chờ duyệt ở login, verify-email, reset-password, OAuth |
| `app/services/admin_ops.py` | Sửa | `lock_user`, `unlock_user`; `admin_ids` dùng bộ lọc chung |
| `app/routes/admin.py` | Sửa | Endpoint khóa/mở; `serialize_admin_user`; `edit_user`; `admin_order_detail`; truy vấn tương tác dòng 32, 59, 636, 758, 859, 883 |
| `app/schemas/__init__.py` | Sửa | `AdminUserUpdate.role` tùy chọn; `UserLockIn` |
| `app/repositories/interactions.py` | Tạo | `shopper_only()` |
| `app/services/interactions.py` | Sửa | `record()` bỏ qua admin (nhận `user` thay vì `user_id`, hoặc kiểm tra role) |
| `app/routes/api.py` | Sửa | Checkout ghi thông tin dòng đơn + một tín hiệu mua/sản phẩm; `serialize_order`; `rec_events` bỏ qua admin |
| `app/services/returns.py` | Sửa | Dùng `order_line` cho tên/ảnh |
| `app/ai/hybrid_recommender.py`, `app/ai/evaluation.py` | Sửa | Bộ lọc khách, khóa cache |
| `app/services/methodology.py`, `experiments.py`, `analytics.py`, `overview.py` | Sửa | Bộ lọc khách |
| `scripts/train_cf.py`, `scripts/robustness_check.py` | Sửa | Bộ lọc khách |
| `frontend/src/types.ts` | Sửa | `AdminUser` field mới, `OrderItem.snapshot` |
| `frontend/src/pages/admin/Customers.tsx` | Sửa | Mục lọc, nhãn, nút khóa/mở, form vai trò cho tài khoản chờ duyệt |
| `frontend/src/context.tsx`, `frontend/src/pages/Auth.tsx` | Sửa | Thông báo `locked`/`pending` |
| `frontend/src/pages/Detail.tsx`, `Home.tsx`, `ForYou.tsx` | Sửa | Dự phòng khi API gợi ý lỗi |
| `frontend/src/test/*.test.tsx` | Sửa/Tạo | Test giao diện mới |
| `app/static/dist/*` | Build | `npm run build` |
| `scripts/browser_checks/site_checks.py` | Sửa | 2 chỗ lệch |
| `tests/test_account_lock.py` | Tạo | Khóa/mở, vai trò cũ |
| `tests/test_admin_l5.py` | Sửa | Ca `test_legacy_staff_sessions_only_have_customer_access` đổi kỳ vọng theo FR4 (Quyết định D3) |
| `tests/test_commerce.py`, `tests/test_recommendation.py`, `tests/test_migrations.py` | Sửa | Thông tin dòng đơn, bộ lọc, revision 0030 |
| `README.md`, `docs/architecture/overview.md`, `docs/architecture/recommender.md` | Sửa | Hành vi mới, quy tắc dữ liệu |
| `docs/acceptance/nghiem-thu-2-vai-tro-<ngày>.md` | Tạo | Báo cáo nghiệm thu 15 tiêu chí |
| `.claude/plans/README.md` | Sửa | Thêm dòng plan này |

## 11. Implementation steps

Mỗi gói kết thúc bằng kiểm chứng riêng. Thứ tự theo phụ thuộc; G1 và G2 độc lập với migration.

**G0 — Chuẩn bị, sao lưu (0,5–1 giờ)**
1. Ghi kết quả gốc: `pytest -q`, `npm test`, `npm run typecheck`, `npm run lint`, `ruff check`, E2E nếu chạy được. — kiểm chứng: số liệu ghi vào Progress log.
2. Đề nghị chủ dự án commit trạng thái hiện tại (thư mục làm việc đang có nhiều thay đổi chưa commit) để diff của plan này tách bạch. Chỉ commit khi được yêu cầu.
3. **Sao lưu trước migration** (chạy khi đã được đồng ý, trước G4/G5):
   - `pg_dump -Fc -d hyma -f data/hyma-backup-truoc-2-vai-tro-<ngày>.dump`
   - Ghi số dòng `users`, `orders`, `order_items`, `order_events`, `interactions`, `rec_events`, `model_runs`, `model_evaluations` (chỉ đọc) để đối chiếu sau.
   - Thử khôi phục vào DB riêng: `createdb hyma_restore_check` → `pg_restore -d hyma_restore_check <file>` → so số dòng → `dropdb hyma_restore_check`. Không đụng `hyma`.
   - **Khôi phục khi cần:** dừng server → `pg_restore --clean --if-exists -d hyma <file>` (chỉ chạy theo quyết định của chủ dự án). Vì revision chỉ thêm cột NULL, quay lại code cũ không bắt buộc khôi phục DB.

**G1 — Dự phòng gợi ý + E2E (2–3 giờ, mục 16, 19)**
4. `Detail.tsx`: bỏ “Tương tự” khỏi `Promise.all`, tải trong `RecommendationTabs` bằng `useAsync` riêng, lỗi → `LoadError`. — kiểm chứng: test React mô phỏng API lỗi, trang vẫn render sản phẩm.
5. `Home.tsx` (`HomeForYou`), `ForYou.tsx`: lỗi → tải `/api/products?sort=popular` và hiện nhãn dự phòng, không tracking. — kiểm chứng: test React.
6. `site_checks.py:54,88`. — kiểm chứng: `RUN_E2E=1 pytest tests/test_browser_e2e.py` (cần Chrome; ghi rõ nếu không chạy được).

**G2 — Loại admin khỏi dữ liệu hành vi (3–4 giờ, mục 12, 13)**
7. Đếm chỉ đọc trên `hyma`: tương tác/rec_events theo vai trò và theo `simulated`, đối chiếu con số 149 “tương tác thật” của README.
8. Tạo `app/repositories/interactions.py` + áp vào mọi điểm đọc ở mục 2; sửa khóa phiên bản trong `fitted()` dùng cùng bộ lọc.
9. `record()` và `rec_events` bỏ qua admin.
10. Test: chèn tương tác admin trong DB tạm → không có trong CF, `evaluate`, các API thống kê; vẫn còn trong bảng; `product_usage` không đổi. — kiểm chứng: `pytest -q`.

**G3 — Chạy lại đánh giá (2–4 giờ, mục 14; cần đồng ý vì ghi DB)**
11. Chạy `scripts/evaluate_models.py` (chỉ đọc, in JSON) **trước** G2 trên dữ liệu hiện tại → lưu `artifacts/evaluation-<ngày>-truoc-loc.json`; **sau** G2 → `artifacts/evaluation-<ngày>-loai-noi-bo.json`. Hai tệp mới, không ghi đè.
12. Chạy job đánh giá trong trang quản trị (tạo ModelRun mới, run #44 giữ nguyên) để luận văn trích dẫn được số lượt chạy. Chạy `scripts/robustness_check.py` (tệp ngày mới).
13. Lập bảng so sánh run #44 / trước lọc / sau lọc (Precision, Recall, NDCG, Hit Rate, Coverage @10 cho CF, CLIP, Hybrid). Chủ dự án quyết định giữ hay cập nhật số liệu luận văn (Quyết định D5).

**G4 — Migration + khóa tài khoản + vai trò cũ (8–12 giờ, mục 1–4)**
14. Revision `0030` + model. — kiểm chứng: `test_migrations.py` (DB mới, DB cũ, chạy lặp), `alembic check`, PostgreSQL tạm nếu có.
15. `account_block`, `start_session`, `optional_user`, các route auth, OAuth. — kiểm chứng: test cho từng đường tạo phiên.
16. `admin_ops.lock_user/unlock_user`, endpoint, `serialize_admin_user`, `edit_user`, schema. — kiểm chứng: test quyền (khách 403, chưa đăng nhập 401), 409 với admin, nhật ký.
17. `Customers.tsx`, `types.ts`, `context.tsx`, `Auth.tsx`. — kiểm chứng: test React + kiểm tra trình duyệt desktop/390 px.
18. Cập nhật `tests/test_admin_l5.py` theo FR4.

**G5 — Lưu thông tin dòng đơn (4–6 giờ, mục 8)**
19. Checkout ghi 4 cột; `order_line()`; `serialize_order`, `admin_order_detail`, `returns`. Seed `demo_data.py:207` ghi cùng thông tin cho DB mới. — kiểm chứng: test đổi tên/ảnh/ẩn sản phẩm sau khi đặt; đơn cũ `snapshot: false`.

**G6 — Tín hiệu mua tối thiểu (1 giờ, mục 15 phương án A)**
20. Checkout: tập `product_id` đã ghi `purchase` trong lần đặt này, bỏ qua lần thứ hai. — kiểm chứng: test đặt 2 size cùng sản phẩm → 1 dòng `purchase`.

**G7 — Regression, tài liệu, nghiệm thu (3–5 giờ, mục 24)**
21. Chạy đủ: `pytest -q`, bộ PostgreSQL (nếu có cluster test), `npm test`, `typecheck`, `lint`, `build`, `ruff`, `node --check app/static/js/app.js`, E2E.
22. README, `overview.md`, `recommender.md`; báo cáo nghiệm thu `docs/acceptance/nghiem-thu-2-vai-tro-<ngày>.md` đối chiếu 15 tiêu chí với bằng chứng chạy thật.
23. `/change-review` trên diff; đổi plan sang `done` kèm kết quả.

**Ước tính tổng: 24–36 giờ** (chưa gồm sửa số liệu trong VER14 nếu G3 cho kết quả khác).

## 12. Testing strategy

| Nhóm | Test |
| --- | --- |
| Khóa tài khoản (mới `tests/test_account_lock.py`) | Khóa/mở bởi admin; 409 với tài khoản admin và chính mình; khách gọi API khóa → 403; đăng nhập đúng mật khẩu khi khóa → 403 `account_locked`, sai mật khẩu → 401; phiên đang mở bị thu hồi; verify-email/reset-password/OAuth (mock) không tạo phiên; mở khóa → đăng nhập lại được; nhật ký có lý do |
| Vai trò cũ | Đăng nhập `staff` → 403 `account_pending`; phiên cũ vô hiệu; danh sách trả `pending_review` + `stored_role='staff'`; PUT không có `role` giữ `staff` và `staff_role_id`; PUT `role='user'` chuyển đổi, nhật ký `before: staff`; vẫn 422 với `role='staff'` |
| Dòng đơn | Checkout lưu 4 cột; đổi tên/ảnh/ẩn sản phẩm → đơn hiển thị giá trị cũ; đơn không có thông tin lưu → `snapshot: false`; chi tiết quản trị và đổi trả dùng cùng dữ liệu |
| Hành vi | Admin xem/thêm giỏ không tạo dòng mới; dòng admin có sẵn không vào CF (`fitted`), `evaluate`, `interactions/summary`, `dashboard`, `overview`, `online`, `dataset`; khóa cache đổi khi thêm tương tác khách; số dòng bảng không đổi |
| Tín hiệu mua | 2 size cùng sản phẩm trong một đơn → 1 `purchase`; 2 sản phẩm → 2 |
| Migration | `0030` trên DB mới (`stamp head`), DB ở `0029`, chạy hai lần; `alembic check` |
| React | Trang chi tiết khi “Tương tự” lỗi; trang chủ/Dành cho bạn dự phòng; nút khóa/mở và mục lọc ở trang Khách hàng |
| PostgreSQL | `test_migrations.py`, `test_admin_l5.py`, `test_commerce.py`, `test_account_lock.py` với `TEST_DATABASE_URL` (tên kết thúc `_test`) |
| Trình duyệt | E2E 37/37; thủ công: trang Khách hàng khóa/mở, đăng nhập bị khóa, lịch sử đơn, trang chi tiết khi chặn API gợi ý — desktop và 390 px. Nếu không chạy được thì ghi “chưa kiểm tra giao diện” |

Không xóa, skip hay nới assert để test qua. Riêng `test_legacy_staff_sessions_only_have_customer_access` đổi kỳ vọng vì hành vi được đổi có chủ đích (Quyết định D3), không phải nới lỏng.

## 13. Risks and dependencies

| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Khóa phiên bản cache `fitted()` tính trên toàn bảng; nếu không lọc cùng điều kiện, CF có thể dùng tập cũ | Gợi ý sai sau khi lọc | Dùng `shopper_only` cho cả truy vấn phiên bản; test đổi phiên bản |
| Số liệu đánh giá lệch so với run #44 | Sửa bảng/hình trong VER14 (+4–8 giờ) | Chạy trước/sau lọc để tách tác động; chủ dự án quyết định (D5) |
| 145/149 “tương tác thật” có thể là của admin | Câu chữ README/luận văn về dữ liệu thật bị sai | Đếm lại ở bước 7, sửa câu chữ trong G7 |
| Sót một đường tạo phiên khi kiểm tra khóa | Tài khoản bị khóa vẫn vào được | Kiểm tra đặt ở `start_session` + `optional_user`; test từng route |
| Sót một chỗ hiển thị dòng đơn | Đơn mới vẫn đọc catalog ở chỗ đó | Một hàm `order_line`; grep `item.variant.product` khi review |
| Đổi kỳ vọng test vai trò cũ | Vi phạm quy tắc “không nới assert” nếu không ghi rõ | Ghi trong Decisions (D3) trước khi sửa |
| Thư mục làm việc còn nhiều thay đổi chưa commit | Khó review diff của plan | Đề nghị commit mốc trước G1 (bước 2) |
| Plan draft `2026-12-07-admin-order-details.md` viết cho vai trò Nhân viên “Bán hàng” và cũng thêm cột `orders` | Xung đột số revision, mô tả quyền đã lỗi thời | Plan đó nếu làm sau sẽ là `0031` và cần sửa phần quyền theo 2 vai trò |
| Khách bị khóa vẫn có thể nằm trong danh sách gửi chiến dịch email | Gửi email cho tài khoản đã khóa | Ngoài phạm vi; ghi vào báo cáo nghiệm thu như giới hạn |
| Lọc theo vai trò hiện tại: nếu admin bị hạ xuống khách, 145 dòng cũ của họ lại được tính | Lệch nhỏ | Ghi trong tài liệu; hiện DB chỉ có 1 admin |
| Danh sách dự phòng bị hiểu là gợi ý AI | Vi phạm quy tắc AGENTS.md §6.5 | Nhãn rõ “chưa cá nhân hóa”, nguồn `popular`, không tracking |

Phụ thuộc: G3 cần G2; G4, G5 cần G0 bước 3 (sao lưu) và revision `0030`; G7 cuối cùng.

## 14. Definition of Done

- [x] Toàn bộ acceptance criteria mục 4 đạt, có test tương ứng — pytest 17/12/2026: 399 passed, 17 skipped; nhóm test của plan 70 passed, 11 skipped (ca đồng thời cần PostgreSQL riêng); Vitest `recommendationFallback` 3/3.
- [x] Hồi quy đạt 344 ca SQLite thường và 1 ca CLIP thật chạy riêng từ cache. PostgreSQL đạt 346 ca, 3 bỏ qua. Ca PostgreSQL bảo vệ ảnh lịch sử được chạy lại sau review và đạt.
- [x] `npm test` 104 đạt, `typecheck`, `lint`, `build` đạt; cập nhật `app/static/dist`; `node --check app/static/js/app.js` và `ruff check` đạt.
- [x] Hai bài E2E chuẩn qua, checklist cấu trúc 37/37. Bài Chrome bổ sung qua.
- [x] Lịch sử đơn, khóa/mở và xử lý lỗi gợi ý kiểm tra trên Chrome desktop 1440 px và 390 px.
- [x] Sao lưu đã tạo và thử khôi phục vào cụm riêng. Migration trên `hyma` chờ duyệt. Đến 17/12/2026, kiểm tra chỉ đọc cho thấy `hyma` đã ở revision `0035` và có đủ cột của `0030`: 1.895/1.969 dòng đơn đã lưu thông tin lúc đặt.
- [x] Revision `0030` chạy hai lần trên bản sao, giữ nguyên nội dung tám bảng và để NULL các cột mới của dữ liệu cũ.
- [x] Kết quả đánh giá trước/sau lọc, năm seed và ModelRun #45 của bản sao lưu riêng, đối chiếu với run #44.
- [x] README, `overview.md`, `recommender.md` và [báo cáo nghiệm thu 15 tiêu chí](../../docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md) cập nhật.
- [x] Review đối chiếu phân quyền, thu hồi phiên, migration, ảnh dòng đơn, lọc sự kiện và gợi ý. Đã bổ sung bảo vệ ảnh lịch sử. Không còn phát hiện nghiêm trọng trong phạm vi thay đổi.

## Phụ lục A — Phân tích mục 15 (tín hiệu mua cho CF + CLIP)

### Hiện trạng (đã đối chiếu mã)

| Điểm | Hiện trạng | Ảnh hưởng thực tế đến mô hình |
| --- | --- | --- |
| Mốc ghi | `purchase` ghi trong transaction checkout (`app/routes/api.py:434`), rollback cùng đơn nếu checkout lỗi | Đúng danh tính (user từ phiên), đúng sản phẩm |
| Theo dòng hàng | Mua 2 size cùng sản phẩm → 2 dòng `purchase` | **Không ảnh hưởng CF/CLIP:** CF gộp (người, sản phẩm, loại, ngày) lấy trọng số lớn nhất (`collaborative_filtering.py:19-25`), hồ sơ CLIP gộp cùng cách (`content_recommender.py:64-68`), tập đánh giá chia theo sản phẩm (`evaluation.py:24-38`). Chỉ làm tăng số đếm trong thống kê |
| Đơn online chưa trả, hết hạn, bị hủy | Tín hiệu vẫn giữ | Có, nhưng rất nhỏ: cả DB chỉ có 57 đơn |
| Dữ liệu mô phỏng | `purchase` mô phỏng được chèn trực tiếp bởi bộ sinh (`seed.py:68`, `demo_data.py:84`), không qua đơn | Phần lớn tín hiệu mua trong luận văn không gắn với đơn nào; mọi quy tắc dựa trên đơn chỉ áp được cho dữ liệu mới |
| Nguồn thao tác | Không có cột nguồn | Không ảnh hưởng tính toán hiện tại |

### Phương án

| Phương án | Nội dung | Schema | Sửa dữ liệu cũ | Đổi số liệu luận văn | Đề xuất |
| --- | --- | --- | --- | --- | --- |
| **A** | Mỗi lần checkout chỉ ghi 1 `purchase` cho mỗi sản phẩm | Không | Không | Không (CF đã gộp sẵn) | **Làm ngay (G6)** |
| **B** | Ghi rõ định nghĩa trong README, `recommender.md` và mục hạn chế của luận văn: “tín hiệu mua = đặt đơn thành công (ý định mua mạnh); không thu hồi khi đơn hủy/hết hạn” | Không | Không | Không | **Làm ngay (G7)** |
| C | Thêm `interactions.order_id` (NULL) cho dòng mới; khi đọc, loại `purchase` của đơn đã hủy/hết hạn; dòng cũ (NULL) giữ nguyên | Có (+1 cột, có thể gộp vào `0030`) | Không | Rất nhỏ (chỉ đơn mới) | Để hướng phát triển; thêm 4–6 giờ nếu muốn làm |
| D | Thêm cột nguồn, khóa idempotency, đổi mốc ghi mua theo thanh toán | Có | Có (phải điền ngược) | Có | Không làm trong luận văn |

Kết luận: với dữ liệu hiện tại, A + B đủ để tín hiệu mua phục vụ CF + CLIP chính xác mà không đụng dữ liệu lịch sử.
Sai lệch còn lại (đơn hủy vẫn tính) được nêu rõ thành giới hạn.

## Decisions

Chủ dự án đã phê duyệt toàn bộ D1–D7 ngày 07/12/2026. Phạm vi phê duyệt bao gồm mã nguồn và kiểm thử cô lập. Mỗi thao tác ghi vào PostgreSQL `hyma` cần một xác nhận riêng sau khi thông báo câu lệnh, dữ liệu chịu tác động và cách sao lưu/khôi phục.

| # | Câu hỏi | Đề xuất |
| --- | --- | --- |
| D1 | Thông tin dòng đơn cũ: để NULL (hiển thị như hiện nay, `snapshot: false`) hay điền ngược từ catalog hiện tại với cờ ước lượng? | Để NULL: không sửa dữ liệu cũ, đúng yêu cầu 3; cả 75 dòng cũ hiện vẫn nối được sản phẩm |
| D2 | Phạm vi khóa: chỉ tài khoản khách? | Chỉ `role='user'`; tài khoản admin không khóa được, muốn chặn thì hạ quyền trước (đã có bảo vệ admin cuối cùng) |
| D3 | Tài khoản vai trò cũ: chặn đăng nhập “chờ xét duyệt”, admin chọn vai trò thủ công; đổi kỳ vọng test `test_admin_l5.py:46` | Đồng ý theo yêu cầu 6 |
| D4 | Mục 15: phương án A + B ngay, C để sau? | A + B |
| D5 | Đánh giá: tạo ModelRun mới qua trang quản trị + 2 tệp JSON + robustness ngày mới. Nếu số sau lọc khác run #44 ở mức làm tròn của luận văn thì cập nhật luận văn hay giữ run #44 và ghi chú? | Chạy đủ; quyết định sau khi xem bảng so sánh |
| D6 | Ngừng ghi tương tác/rec_events mới của admin (dữ liệu cũ giữ, lọc khi đọc), hay vẫn ghi và chỉ lọc khi đọc? | Ngừng ghi + lọc khi đọc (ít nhiễu nhất). Đổi lại, mục “đã xem gần đây” của tài khoản admin sẽ trống |
| D7 | Có commit trạng thái hiện tại trước khi bắt đầu không? | Có, để tách diff |

| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 07/12/2026 | D1 — Giữ NULL cho snapshot đơn cũ, đọc catalog và trả `snapshot: false`. | Chủ dự án |
| 07/12/2026 | D2 — Chỉ khóa/mở tài khoản `user`. | Chủ dự án |
| 07/12/2026 | D3 — Chặn vai trò cũ, giữ dấu vết, chờ chọn vai trò thủ công và cập nhật ca kiểm thử tương ứng. | Chủ dự án |
| 07/12/2026 | D4 — Áp dụng phương án A + B, hoãn C và D. | Chủ dự án |
| 07/12/2026 | D5 — Chạy đánh giá trước/sau, tạo ModelRun mới và chạy robustness; giữ run #44 để so sánh. Chủ dự án xem kết quả trước khi quyết định cập nhật luận văn. Ghi ModelRun trên `hyma` phải được duyệt riêng. | Chủ dự án |
| 07/12/2026 | D6 — Dừng ghi tương tác và event gợi ý mới của admin, giữ dòng cũ và lọc khi đọc. | Chủ dự án |
| 07/12/2026 | D7 — Tạo commit mốc sau khi kiểm tra tệp nhạy cảm. | Chủ dự án |

## Progress log

- 2026-12-07: Tạo plan (draft) sau khi khảo sát mã: auth, tài khoản quản trị, checkout/serialize đơn, các điểm đọc/ghi tương tác, trang gợi ý, script E2E, mẫu revision. Chưa sửa mã, chưa chạy migration.
- 2026-12-07: Codex đối chiếu kế hoạch với mã hiện tại, tạo commit mốc `29dfbbb` và ghi D1–D7 đã duyệt. Đánh giá và migration trong đợt này dùng bản sao riêng. Các thao tác ghi trên `hyma` chờ xác nhận riêng.
- 2026-12-07: Triển khai G1–G6 trong mã nguồn, bao gồm chặn xóa ảnh tải lên còn được lịch sử dòng đơn tham chiếu. Bản sao PostgreSQL đã nhận ModelRun #45 và chạy revision 0030 hai lần. Báo cáo nghiệm thu ghi kết quả G7 và các bước trên `hyma` đang chờ xác nhận. Trạng thái `approved` giữ tới khi chốt triển khai trên `hyma`.
- 2026-12-17: Chủ dự án yêu cầu rà lại và đóng plan.
  - Kiểm tra chỉ đọc `hyma`: revision `0035`, có cột khóa tài khoản và bốn cột dòng đơn, có ModelRun #44 và #45. 145 tương tác cũ của admin vẫn còn, không có dòng mới từ 08/12.
  - Đã đối chiếu 14 tiêu chí mục 4 với test (ghi ngay ở từng ô).
  - Chạy lại: pytest 399 passed, 17 skipped; Vitest `recommendationFallback` 3/3.
  - Riêng ca E2E 37/37 đạt ngày 07/12. Ngày 17/12, `site_checks.py` lỗi 1 ca vì tiêu đề trang Dữ liệu đã đổi sau đợt giao diện 09/12. Lỗi này xử lý riêng.
  - Đổi `status: done`.
