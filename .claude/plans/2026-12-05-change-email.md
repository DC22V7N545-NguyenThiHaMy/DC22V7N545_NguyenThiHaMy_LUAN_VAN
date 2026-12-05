---
title: Đổi email đăng nhập trong hồ sơ khách
status: draft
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
- [ ] Given khách đã đăng nhập có mật khẩu, When nhập email mới + mật khẩu hiện tại đúng, Then mã 6 số được gửi tới email mới (mục đích `change-email`, cùng thời hạn và giới hạn gửi lại như mã xác nhận).
- [ ] Given mã đúng, When xác nhận, Then email đổi, `email_verified` vẫn đúng, các phiên khác bị đăng xuất, email cũ nhận thư báo đã đổi, nhật ký ghi lại.
- [ ] Given email mới đã có tài khoản khác dùng, Then báo 409 ở bước xác nhận (không báo ở bước gửi mã, để không lộ email đã đăng ký).
- [ ] Given mật khẩu sai, hoặc mã sai quá 5 lần, Then không đổi gì, thông báo tiếng Việt như các luồng mã hiện có.
- [ ] Given tài khoản chỉ đăng nhập bằng Google/Facebook (chưa có mật khẩu), Then hướng dẫn đặt mật khẩu qua "Quên mật khẩu" trước.
- [ ] Sau khi thành công có toast; thao tác ở 1440 px và 390 px.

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
- [ ] Acceptance criteria đạt
- [ ] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [ ] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |

## Progress log
- 2026-12-05: Viết bản nháp khi rà việc còn lại ("làm tất cả đi"). Chưa sửa code: đây là contract API mới nên chờ duyệt.
