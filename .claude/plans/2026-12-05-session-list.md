---
title: Danh sách phiên đăng nhập theo thiết bị
status: done
created: 2026-12-05
owner: chủ dự án
related: [2026-12-03-account-small-apis.md]
---

# Danh sách phiên đăng nhập theo thiết bị

## 1. Business objective
Khách thấy tài khoản đang đăng nhập ở những thiết bị nào, từ khi nào, lần cuối dùng lúc nào, và đăng xuất riêng từng thiết bị lạ thay vì phải đăng xuất tất cả.

## 2. Problem statement
Thẻ "Đăng xuất mọi thiết bị khác" (`SignOutOthers` trong `frontend/src/pages/Account.tsx`, `POST /api/auth/logout-others`) chỉ đăng xuất hết. Bảng `sessions` chỉ có `token_hash`, `user_id`, `expires_at`, nên không biết phiên nào là máy nào. Quyết định 03/12/2026 trong `2026-12-03-account-small-apis.md` để mục này chờ duyệt vì cần thêm cột.

## 3. User stories
- Là khách đã đăng nhập, tôi muốn xem danh sách thiết bị đang đăng nhập và đăng xuất một thiết bị cụ thể.

## 4. Acceptance criteria
- [x] Given khách đã đăng nhập, When mở Tài khoản › Bảo mật, Then thấy các phiên còn hạn của chính mình: thiết bị (trình duyệt + hệ điều hành đọc từ User-Agent), thời điểm đăng nhập, lần dùng gần nhất; phiên hiện tại được đánh dấu và đứng đầu.
- [x] Given một phiên khác, When bấm "Đăng xuất", Then phiên đó hết hiệu lực ngay, có toast, danh sách cập nhật.
- [x] Không xóa được phiên hiện tại qua nút này (dùng Đăng xuất thường), không xóa được phiên của tài khoản khác (404).
- [x] API không trả `token_hash` hay cookie; mã định danh phiên là băm của `token_hash` (không dùng được để đăng nhập).
- [x] Phiên tạo trước revision 0028 vẫn dùng được, hiện là "Thiết bị chưa rõ".
- [x] "Đăng xuất thiết bị khác" vẫn hoạt động như cũ.

## 5. Functional requirements
- `GET /api/auth/sessions` → `[{id, device, created_at, last_seen_at, current}]`.
- `DELETE /api/auth/sessions/{id}` → `{ok: true}`; 404 nếu không phải phiên khác còn của tài khoản; 400 nếu là phiên hiện tại.
- `start_session` ghi `created_at`, `last_seen_at`, `user_agent` (cắt 300 ký tự). `optional_user` cập nhật `last_seen_at` tối đa 5 phút một lần để không ghi DB mỗi request.
- Không lưu IP (giảm dữ liệu cá nhân; danh sách chỉ cần đủ để nhận ra thiết bị).

## 9. API / database changes
- Ba cột nullable trên `sessions`: `created_at`, `last_seen_at` (DateTime), `user_agent` (String 300). Revision Alembic `0028`, idempotent.
- Hai endpoint mới ở trên (contract mới, duyệt theo AGENTS.md §6.2).

## 10. Affected files and modules
`app/models/__init__.py`, `db_migrations/versions/20261205_0028_session_devices.py`, `app/services/auth.py`, `app/routes/auth.py`, `frontend/src/pages/Account.tsx`, `frontend/src/types.ts`, `app/static/css/editorial.css`, `tests/test_session_list.py`, README, `docs/architecture/overview.md`.

## 13. Risks and dependencies
- `optional_user` chạy ở hầu hết request: ghi `last_seen_at` có giới hạn 5 phút/phiên nên số lần ghi nhỏ.
- User-Agent do trình duyệt gửi, có thể giả; chỉ để khách tự nhận ra máy, không dùng cho bảo mật.

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Docs/README cập nhật
- [x] Review không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm danh sách phiên (thêm cột vào `sessions`), duyệt đề xuất chờ từ 03/12/2026 | Chủ dự án ("làm mục 2 đi, nhưng ko làm #16", mục 2 của bản rà soát 05/12/2026) |
| 05/12/2026 | Không lưu IP; mã phiên trả cho client là `sha256(token_hash)[:16]`, không thêm cột id | Đề xuất trong plan |

## Progress log
- 2026-12-05: tạo plan, bắt đầu triển khai.
- 2026-12-05: xong.
  - Backend: 3 cột trên `Session` + revision `0028` (idempotent); `start_session(db, user, response, request)` ghi `created_at`, `last_seen_at`, `user_agent` (cả 7 chỗ gọi trong `app/routes/auth.py`, gồm Google/Facebook); `optional_user` cập nhật `last_seen_at` khi đã cũ hơn 5 phút; `device_label`, `session_key` trong `services/auth.py`; `GET /api/auth/sessions`, `DELETE /api/auth/sessions/{id}`.
  - Giao diện: thẻ `SignOutOthers` trong `Account.tsx` thành "Thiết bị đang đăng nhập" (danh sách `data-device-list`, nút `data-end-session`, toast sau khi đăng xuất), giữ nút `data-logout-others`; kiểu `SignedInDevice` (`types.ts`); biểu tượng `phone`, `monitor` (Lucide sẵn có); CSS cuối `editorial.css`.
  - Kiểm chứng: `tests/test_session_list.py` 6 test; `pytest -q` SQLite 305 passed, 5 skipped; PostgreSQL 17 (container CI) 307 passed, 3 skipped; ruff sạch; `init_db` + `alembic check` khớp trên SQLite và PostgreSQL, cả DB cũ ở 0027 chưa có 3 cột (stamp 0027 → upgrade → check); typecheck, oxlint, Vitest 88/88, build. Trình duyệt trên server cô lập 24/24 (1440 px sáng, 390 px tối: thiết bị này đứng đầu, đăng xuất riêng điện thoại có toast và điện thoại mất phiên, máy này còn phiên, không cuộn ngang, chữ nhỏ nhất 13 px, không lỗi console).
  - DB `hyma` thật chưa được nâng cấp bởi AI: app tự chạy `upgrade_database` (Alembic head) khi khởi động, như các revision trước.
  - Review thủ công: hai endpoint dùng `current_user`, chỉ lọc phiên theo `user.id` của cookie, không nhận user id từ client; id trả về là băm của băm, so bằng `hmac.compare_digest`; DELETE có `throttle`. Không có mục Nghiêm trọng.
