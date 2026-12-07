---
title: Đổi email đăng nhập trong hồ sơ khách
status: done
created: 2026-12-05
owner: chủ dự án
related: [2026-12-03-account-small-apis.md]
---

# Đổi email đăng nhập trong hồ sơ khách

## 1. Business objective
Khách tự đổi email đăng nhập mà không cần nhờ quản trị, và không ai đổi được email của người khác chỉ vì mượn được máy đang đăng nhập.

## 2. Problem statement
Hồ sơ (`frontend/src/pages/Account.tsx`, ô `profile-email`) đang để email chỉ xem với ghi chú "Email đăng nhập, không đổi được tại đây" (quyết định 03/12/2026 trong `2026-12-03-account-small-apis.md`). Email là khóa đăng nhập, nơi nhận mã đặt lại mật khẩu và thông báo, nên đổi email phải chứng minh hai điều: người đổi là chủ tài khoản, và họ nhận được thư ở địa chỉ mới.

## 3. User stories
- Là khách đã đăng nhập, tôi muốn đổi email sang hộp thư mới để tiếp tục nhận mã và thông báo.

## 4. Acceptance criteria
- [x] Given khách đã đăng nhập có mật khẩu, When nhập email mới + mật khẩu hiện tại đúng, Then mã 6 số được gửi tới email mới (mục đích `change-email`, cùng thời hạn và giới hạn gửi lại như mã xác nhận).
- [x] Given mã đúng, When xác nhận, Then email đổi, `email_verified` vẫn đúng, các phiên khác bị đăng xuất, email cũ nhận thư báo đã đổi, nhật ký ghi lại.
- [x] Given email mới đã có tài khoản khác dùng, Then báo 409 ở bước xác nhận (không báo ở bước gửi mã, để không lộ email đã đăng ký).
- [x] Given mật khẩu sai, hoặc mã sai quá 5 lần, Then không đổi gì, thông báo tiếng Việt như các luồng mã hiện có.
- [x] Given tài khoản chỉ đăng nhập bằng Google/Facebook (chưa có mật khẩu), Then hướng dẫn đặt mật khẩu qua "Quên mật khẩu" trước.
- [x] Sau khi thành công có toast; thao tác ở 1440 px và 390 px.

## 5. Functional requirements
- Hai endpoint mới, cùng throttle của `auth.py`: `POST /api/auth/change-email/start {new_email, password}` → 202 + `resend_after`; `POST /api/auth/change-email/confirm {new_email, code}` → `public_user`.
- Mã băm theo email **mới** + mục đích (`services/verification.py`, thêm `MESSAGES['change-email']`); mã phải gắn với user đang đăng nhập (lưu `user_id` trong bản ghi mã hoặc băm kèm user id).

## 9. API / database changes
- Contract mới: hai endpoint trên (cần duyệt theo AGENTS.md §6.2).
- Có thể cần cột `user_id` (nullable) trên `email_codes` → revision Alembic idempotent; hoặc đưa user id vào chuỗi băm để khỏi đổi schema (đề xuất cách này).

## 10. Affected files and modules
`app/routes/auth.py`, `app/services/verification.py`, `app/schemas/`, `frontend/src/pages/Account.tsx`, `tests/test_api.py`, README, `docs/architecture/overview.md`.

## 13. Risks and dependencies
- Gửi thư thật cần SMTP trong `.env`; không có thì dùng chế độ ghi log như các luồng mã hiện có.
- Đơn cũ, đánh giá, nhật ký giữ `user_id` nên không bị ảnh hưởng; bản tin email marketing mô phỏng đọc email lúc gửi.

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Docs/README cập nhật
- [x] Review (`/change-review`) không còn mục Nghiêm trọng (review thủ công, xem log)

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Duyệt plan, làm theo ba đề xuất: chỉ báo email đã có người dùng ở bước nhập mã; gửi thư báo về email cũ; tài khoản Google/Facebook chưa có mật khẩu phải đặt mật khẩu qua "Quên mật khẩu" trước | Chủ dự án ("vậy thì hãy làm mục 3 và mục 4 đi", sau khi được hỏi ba điểm này) |
| 05/12/2026 | Gắn mã với tài khoản bằng mục đích `new-email:<user id>` (cột `purpose` 20 ký tự), không thêm cột hay revision | Đề xuất trong plan |

## Progress log
- 2026-12-05: Viết bản nháp khi rà việc còn lại ("làm tất cả đi"). Chưa sửa code: đây là contract API mới nên chờ duyệt.
- 2026-12-05: Được duyệt và làm xong. `app/routes/auth.py` (2 endpoint), `app/services/verification.py` (mẫu thư `new-email`), `app/schemas` (`ChangeEmailStart`, `ChangeEmailConfirm`), `frontend/src/pages/Account.tsx` (`ChangeEmailDialog`, dùng lại `ResendButton` của `Auth.tsx`), CSS cuối `editorial.css`. Test mới `tests/test_change_email.py` (5 test). Kiểm chứng: pytest SQLite 299 passed, 5 skipped; PostgreSQL 17 (container) 301 passed, 3 skipped; ruff sạch; typecheck, oxlint, Vitest 88/88, build; trình duyệt trên server cô lập (SMTP tắt, đọc mã từ log) 20/20 ở 1440 px sáng và 390 px tối; e2e 2/2. Tất cả acceptance criteria đạt.
  - Khác bản nháp: mục đích mã là `new-email:<user id>` (không phải `change-email`, để vừa cột 20 ký tự và gắn với tài khoản); bước gửi mã trả 200 chứ không phải 202 (giống `/resend-code`); "nhật ký" là log ứng dụng (`log.info`), không ghi vào nhật ký quản trị vì đây là thao tác của khách.
  - Review thủ công (skill `/change-review` không gọi được qua công cụ): cả hai endpoint dùng `current_user` và `throttle`, không nhận id từ client; mã gắn với tài khoản nên tài khoản khác không dùng được (có test); email đã có người dùng chỉ lộ cho người đọc được hộp thư mới; mã sai tính lần thử như luồng cũ; mã dùng một lần; đổi xong hủy mọi phiên. Mã đặt lại mật khẩu gửi tới email cũ trước đó hết tác dụng vì `reset-password` tìm tài khoản theo email. Gửi mã tới địa chỉ bất kỳ có giới hạn: 20 lần/phút/IP và 120 s mỗi địa chỉ, như đăng ký. Không có mục Nghiêm trọng.
