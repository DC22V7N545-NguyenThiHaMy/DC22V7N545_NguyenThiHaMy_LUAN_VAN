---
title: Trang tài khoản — số điện thoại, voucher, đánh giá của tôi, đăng xuất mọi thiết bị
status: done
created: 2026-12-03
owner: chủ dự án (bảng "Trang tài khoản khách hàng (My Account)", 03/12/2026)
related: [2026-12-03-account-addresses-returns-points.md]
---

# Trang tài khoản: bốn mục cần API nhỏ

## 1. Business objective
Hoàn thiện trang "Tài khoản" theo bảng 13 tab của chủ dự án. Phần giao diện đã làm ngày 03/12/2026: Tổng quan có đơn gần đây, menu theo bảng, thẻ đơn đầy đủ. Plan này gồm bốn tab cần thêm API nhưng **không thêm bảng hay cột**:
- Hồ sơ cá nhân có số điện thoại;
- Voucher của tôi;
- Đánh giá của tôi;
- Bảo mật: đăng xuất mọi thiết bị.

## 2. Problem statement
- **Số điện thoại.** `users.phone` đã có (`app/models/__init__.py:15`, nhập khi đăng ký) và được trả trong `public_user`. Nhưng `Profile` (`app/schemas/__init__.py:108`) không nhận `phone`, nên khách không sửa được. Ô số điện thoại ở bước thanh toán cũng không được điền sẵn.
- **Voucher.** Chưa có API công khai liệt kê voucher. Chỉ có `GET /api/cart/voucher?code=` để kiểm tra một mã. Khách chỉ biết mã qua dòng "Mã minh họa" ở trang thanh toán.
- **Đánh giá.** Đánh giá được lưu mỗi khách một lần cho mỗi sản phẩm (`add_review`, `app/routes/api.py:153`). Nhưng không có nơi nào liệt kê đánh giá của chính khách. Cũng không có danh sách món đã nhận mà chưa đánh giá: `serialize_order` không trả `product_id` của từng món.
- **Phiên đăng nhập.** Bảng `sessions` chỉ có `token_hash, user_id, expires_at`. Hiện chỉ đổi mật khẩu mới đăng xuất các phiên khác (`change_password`, `app/routes/auth.py:112`).

## 3. User stories
- Là khách đã đăng nhập, tôi muốn sửa số điện thoại trong hồ sơ để lần đặt sau không phải gõ lại.
- Là khách, tôi muốn xem mã giảm giá đang dùng được, mã tôi đã dùng và mã đã hết hạn.
- Là khách đã nhận hàng, tôi muốn thấy món nào chưa đánh giá để viết đánh giá, và xem lại các đánh giá cũ.
- Là khách nghi tài khoản bị dùng ở máy khác, tôi muốn đăng xuất tất cả thiết bị khác mà không phải đổi mật khẩu.

## 4. Acceptance criteria
- [ ] Lưu hồ sơ với `phone` hợp lệ (`^0\d{9,10}$`, cùng mẫu với đăng ký) → `GET /api/auth/me` trả số mới. Sai mẫu → 422, thông báo tiếng Việt. Để trống → xóa số (null).
- [ ] Trang thanh toán điền sẵn số điện thoại từ tài khoản. Khách vẫn sửa được, và số sửa không ghi ngược vào hồ sơ.
- [ ] `GET /api/vouchers` (đăng nhập) trả ba nhóm:
  - `available`: đang bật, chưa hết hạn, còn lượt;
  - `used`: mã có trong đơn của chính khách, kèm mã đơn và ngày;
  - `expired`: hết hạn hoặc hết lượt, chỉ những mã từng công khai.
  Không trả mã đang tắt mà khách chưa từng dùng.
- [ ] Tab Voucher hiện ba nhóm, mỗi mã có mô tả, điều kiện (đơn tối thiểu, giảm tối đa), hạn dùng và nút "Sao chép mã".
- [ ] `GET /api/my/reviews` trả:
  - `pending`: món trong đơn **Đã giao** của khách mà chưa có đánh giá của chính khách, mỗi sản phẩm một lần;
  - `written`: đánh giá của khách, mới nhất trước.
  Đánh giá mô phỏng (`simulated`) không tính.
- [ ] Tab Đánh giá: mỗi món chờ có nút "Viết đánh giá" mở form, dùng lại `ReviewForm` và `POST /api/products/{id}/reviews`. Lịch sử có số sao, nội dung, ảnh, ngày, link sản phẩm.
- [ ] `POST /api/auth/logout-others` xóa mọi phiên của khách trừ phiên hiện tại và trả số phiên đã đăng xuất. Sau đó cookie của phiên khác nhận 401, phiên hiện tại vẫn dùng được.
- [ ] Mục Bảo mật có nút "Đăng xuất mọi thiết bị khác", hỏi xác nhận trước khi chạy.

## 5. Functional requirements
- FR1: `Profile.phone: str | None` (tùy chọn). Khi có giá trị, chuẩn hóa bỏ khoảng trắng rồi kiểm tra mẫu như `UserCreate.phone`. `PUT /profile` ghi `user.phone`.
- FR2: `GET /api/vouchers`:
  ```json
  { "available": [VoucherOut], "used": [{ ...VoucherOut, "order_id", "used_at" }], "expired": [VoucherOut] }
  ```
  `VoucherOut = {code, description, kind, value, min_order, max_discount, expires_at, remaining}`. Không trả `id`, `used_count` hay `usage_limit` thô.
- FR3: `GET /api/my/reviews` → `{pending: [{product_id, name, thumbnail, order_id, delivered_at}], written: [{product_id, name, thumbnail, rating, comment, image, created_at}]}`. Ngày giao lấy từ `order_events` có status "Đã giao".
- FR4: `POST /api/auth/logout-others` → `{ok, signed_out: n}`. Dùng `throttle(request)` như `change_password`.
- FR5: Menu tài khoản thêm "Voucher của tôi" và "Đánh giá của tôi". Đây là các mục `/tai-khoan#voucher` và `/tai-khoan#danh-gia` trên trang Tài khoản, không thêm route mới.

## 6. Non-functional requirements
- **Bảo mật:**
  - Mọi endpoint dùng `Depends(current_user)` và không nhận `user_id` từ client.
  - CSRF giữ nguyên (các request POST đi qua middleware).
  - `logout-others` chỉ xóa phiên của chính khách.
- **Hiệu năng:**
  - `/my/reviews` dùng một truy vấn đơn + món + review, có `order_by`.
  - `/vouchers` đọc toàn bảng voucher (vài chục dòng), không phân trang.
- **Giao diện:** tiếng Việt, AA ở cả hai giao diện, chữ tối thiểu 11px. Kiểm tra ở 390 px và 1440 px.
- **Dữ liệu:** đánh giá mô phỏng không xuất hiện trong "Đánh giá của tôi". Voucher là dữ liệu thật của cửa hàng mẫu.

## 7. Architecture impact
- **routes:** thêm 3 endpoint vào `api.py` / `auth.py`. Logic chọn voucher theo nhóm đặt trong `services/commerce.py` (đã có `voucher_discount`).
- **Không đổi:** models, Alembic, `ai/`.
- **Phân lớp:** giữ đúng; `tests/test_architecture.py` vẫn kiểm tra.

## 8. Data flow
```text
Account.tsx (tab Voucher/Đánh giá/Bảo mật) → /api/vouchers · /api/my/reviews · /api/auth/logout-others → services/commerce · models → PostgreSQL
Cart.tsx (thanh toán) ← user.phone (đã có trong /api/auth/me)
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint sửa | `PUT /api/profile` nhận thêm `phone` (tùy chọn) | Có: thiếu `phone` thì giữ nguyên số cũ |
| Endpoint mới | `GET /api/vouchers` | Có |
| Endpoint mới | `GET /api/my/reviews` | Có |
| Endpoint mới | `POST /api/auth/logout-others` | Có |
| Bảng/cột | Không có | — |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/schemas/__init__.py` | Sửa | `Profile.phone` |
| `app/routes/api.py` | Sửa | `PUT /profile` ghi phone; `GET /vouchers`; `GET /my/reviews` |
| `app/routes/auth.py` | Sửa | `POST /logout-others` |
| `app/services/commerce.py` | Sửa | hàm `vouchers_for(db, user)` chia nhóm |
| `frontend/src/pages/Account.tsx` | Sửa | ô số điện thoại, tab Voucher, tab Đánh giá, nút đăng xuất thiết bị khác |
| `frontend/src/pages/Cart.tsx` | Sửa | điền sẵn `defaultValue={user.phone}` |
| `frontend/src/pages/Detail.tsx` | Sửa | xuất `ReviewForm` để dùng lại |
| `frontend/src/types.ts` | Sửa | kiểu `VoucherList`, `MyReviews` |
| `app/static/css/editorial.css` | Sửa | khối CSS cho hai tab mới |
| `tests/test_account_tabs.py` | Tạo | test 4 mục |
| README, `docs/architecture/overview.md`, `docs/design/ui-guidelines.md` | Sửa | endpoint + giao diện |

## 11. Implementation steps
1. Schema + `PUT /profile` + test (phone hợp lệ, sai mẫu, để trống) — kiểm chứng: pytest.
2. `vouchers_for` + `GET /vouchers` + test (đủ 3 nhóm, không lộ mã tắt chưa dùng, mã đơn của người khác không vào `used`).
3. `GET /my/reviews` + test (chỉ đơn Đã giao, bỏ món đã đánh giá, bỏ đánh giá mô phỏng, không thấy của người khác).
4. `POST /auth/logout-others` + test (2 client đăng nhập cùng tài khoản; sau lệnh, client kia 401, client này 200).
5. Giao diện các tab + điền sẵn SĐT khi thanh toán — kiểm chứng: typecheck, oxlint, vitest, build, Playwright trên server cô lập 8012 (1440 sáng / 390 tối).
6. Docs.

## 12. Testing strategy
- pytest: `tests/test_account_tabs.py` (mới); chạy toàn bộ `pytest -q`.
- Frontend: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Trình duyệt: `scripts/browser_checks/isolated_server.py` + script Playwright (có ghi dữ liệu nên chỉ chạy trên server cô lập).

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Lộ voucher nội bộ (đang tắt) | Khách thấy mã chưa phát hành | `available` chỉ gồm `active` + chưa hết hạn; `expired` chỉ gồm mã từng bật |
| SĐT tài khoản trùng hoặc sai với SĐT nhận hàng | Giao nhầm | Thanh toán chỉ điền sẵn, khách sửa được; đơn vẫn lưu SĐT riêng |
| `logout-others` xóa cả phiên hiện tại | Khách bị văng | So `token_hash` của cookie hiện tại, có test |

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng (chưa chạy skill; chỉ tự rà diff)

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 03/12/2026 | Bốn mục này đưa vào plan; giao diện thuần (Tổng quan, menu, thẻ đơn) đã làm riêng | Chủ dự án (chọn trong câu hỏi) |
| 03/12/2026 | Email chỉ xem, không đổi trong hồ sơ (đổi email cần xác minh lại, ngoài phạm vi) | Đề xuất; 05/12/2026 tách thành plan riêng `2026-12-05-change-email.md`, đã làm xong 05/12/2026 |
| 03/12/2026 | Không làm danh sách từng phiên (thiết bị, thời gian) vì cần thêm cột vào `sessions` | Đề xuất; 05/12/2026 chủ dự án duyệt làm, plan riêng `2026-12-05-session-list.md`, đã làm xong 05/12/2026 |
| 05/12/2026 | Duyệt plan và triển khai cả bốn mục | Chủ dự án ("làm mục 1 đi") |
| 05/12/2026 | Thay đổi so với bản 03/12 vì code đã đổi: đơn **đã hủy** không tính vào `used` (hủy đơn trả lại lượt dùng mã); `written` trả thêm `status` (duyệt đánh giá, revision 0017) và `active` (sản phẩm còn bán); `pending` chỉ gồm sản phẩm còn bán, vì `POST /reviews` từ chối sản phẩm đã ẩn | AI, theo code hiện tại |

## Progress log
- 2026-12-03: tạo plan (draft).
- 2026-12-05: được duyệt, bắt đầu triển khai.
- 2026-12-05: xong cả bốn mục.
  - Backend: `Profile.phone` (`app/schemas`), `PUT /profile` ghi `phone` khi có gửi; `GET /api/vouchers` (`commerce.vouchers_for`, `serialize_voucher`); `GET /api/my/reviews` (`reviews.mine`); `POST /api/auth/logout-others`. Không đổi model, không revision Alembic.
  - Giao diện: `Account.tsx` (menu thêm 2 mục, ô số điện thoại, `VoucherWalletCard`, `MyReviewsCard`, `SignOutOthers`), `Cart.tsx` (điền sẵn SĐT khi nhập địa chỉ mới), `Detail.tsx` (xuất `ReviewForm`), `types.ts`; CSS khối "Voucher wallet" cuối `editorial.css`.
  - Kiểm chứng: `tests/test_account_tabs.py` 5/5; `pytest -q` toàn bộ trên SQLite 282 passed, 5 skipped; ruff sạch; typecheck, oxlint sạch; vitest 88/88; build xong (cảnh báo chunk > 600 kB là của `chunk-ChRqr3ac.js`, không đổi trong lần build này). Playwright trên server cô lập 8012: 16/16 (1440 px sáng, 390 px tối, không cuộn ngang, chữ nhỏ nhất 12 px, không lỗi console).
  - Chưa kiểm chứng: `pytest` trên PostgreSQL (truy vấn `reviews.mine` có `GROUP BY` theo khóa chính, hợp lệ trên PostgreSQL nhưng chưa chạy thử); chưa chạy `/change-review`.
