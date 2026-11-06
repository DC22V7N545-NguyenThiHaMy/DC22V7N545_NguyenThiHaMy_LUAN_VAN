---
title: Ảnh đại diện cho tài khoản người dùng
status: done
created: 2026-11-02
owner: Nguyễn Thị Hà My
related: []
---

# Ảnh đại diện cho tài khoản người dùng

## 1. Business objective
Người dùng đã đăng nhập có thể thêm, đổi và xóa ảnh đại diện, để trang tài khoản mang dấu ấn cá nhân thay vì chỉ có chữ cái đầu của tên.

## 2. Problem statement
- Menu tài khoản chỉ hiện chữ cái đầu: `frontend/src/pages/Account.tsx:49`.
- Bảng `users` không có cột lưu ảnh: `app/models/__init__.py:9-23`.
- `public_user` không trả field ảnh: `app/services/auth.py:73-77`.
- Đã có sẵn phần kiểm tra ảnh dùng lại được: `read_image` ở `app/routes/api.py:472-485`. Ảnh đánh giá là mẫu lưu file gần giống: `app/routes/api.py:86-103`.

## 3. User stories
- Là khách đã đăng nhập, tôi muốn tải ảnh lên làm ảnh đại diện để tài khoản mang dấu ấn của mình.
- Là khách đã có ảnh, tôi muốn đổi sang ảnh khác và ảnh cũ không còn được dùng nữa.
- Là khách đã có ảnh, tôi muốn xóa ảnh để quay về chữ cái đầu của tên.

## 4. Acceptance criteria
- [ ] Given đã đăng nhập, chưa có ảnh, When chọn một ảnh JPG/PNG/WebP hợp lệ, Then ảnh hiện ngay trong menu tài khoản và vẫn còn sau khi tải lại trang.
- [ ] Given đã có ảnh, When chọn ảnh khác, Then ảnh mới thay thế và file ảnh cũ bị xóa khỏi `app/static/uploads/avatars/`.
- [ ] Given đã chọn ảnh, When kéo và thu phóng trong khung tròn rồi bấm "Lưu ảnh", Then ảnh lưu đúng vùng đã chọn.
- [ ] Given đã có ảnh, When bấm "Xóa ảnh" trong hộp thoại, Then menu và header quay về mặc định, file ảnh bị xóa.
- [ ] Given chưa có ảnh, Then không hiện nút "Xóa ảnh".
- [ ] Given file sai định dạng, quá 5 MB hoặc hỏng, When tải lên, Then hiện toast lỗi tiếng Việt và ảnh hiện tại không đổi.
- [ ] Given chưa đăng nhập, When gọi API, Then nhận 401.
- [ ] Given ảnh chụp dọc từ điện thoại (có EXIF xoay), When tải lên, Then ảnh hiện đúng chiều.
- [ ] Given ảnh không vuông, Then ảnh được cắt vuông từ giữa và không bị méo.
- [ ] Dùng được bằng bàn phím và trình đọc màn hình, ở desktop lẫn ~390 px, sáng lẫn tối.

## 5. Functional requirements
- FR1: Thêm hoặc đổi ảnh qua `POST /api/profile/avatar`.
- FR2: Xóa ảnh qua `DELETE /api/profile/avatar`. Gọi khi chưa có ảnh vẫn trả 200.
- FR3: Server cắt vuông từ giữa, đưa về 512×512, xử lý chiều EXIF, lưu lại thành JPEG dưới tên ngẫu nhiên.
- FR4: Mọi phản hồi dùng `public_user` đều có thêm field `avatar`.
- FR5: Nơi hiển thị ảnh: xem mục Decisions.

## 6. Non-functional requirements
- **Phân quyền:** dùng `current_user`, không nhận `user_id` từ client, nên chỉ đổi được ảnh của chính mình.
- **CSRF:** cả POST và DELETE đều đi qua middleware `security_headers` có sẵn (`app/main.py:59-66`).
- **Kiểm tra file:** dùng lại `read_image` (MIME, ≤ 5 MB, ≤ 25 MP, decode thật). Lưu lại thành JPEG sẽ bỏ metadata như GPS.
- **Quyền riêng tư:** ảnh nằm trong `/static/uploads/avatars/`, ai có URL đều xem được, như ảnh đánh giá. Tên file ngẫu nhiên 128 bit nên không đoán được. Ảnh không xuất hiện ở trang công khai nào.
- **Hiệu năng:** ảnh 512×512 JPEG, thường dưới 100 KB. Không chạy CLIP.
- **Giao diện:** tiếng Việt, responsive 320–1920 px, chỉ dùng biến màu có sẵn, không thêm animation tự chạy.
- **Dữ liệu mô phỏng:** không ảnh hưởng, không đổi cờ `simulated`.

## 7. Architecture impact
- **Models:** thêm một cột vào `User`.
- **Services:** `public_user` thêm field.
- **Routes:** hai endpoint mới trong `api.py`, cạnh `PUT /profile`.
- **Frontend:** `AccountSidebar` và CSS của menu.
- Không vi phạm phân lớp, không thêm dependency (Pillow đã có).
- Giao diện JS cũ không đổi, vì field mới chỉ là thêm vào.

## 8. Data flow
```text
AccountSidebar (chọn file)
  → POST /api/profile/avatar (FormData, cookie phiên)
  → current_user → read_image → cắt vuông 512×512 → lưu uploads/avatars/<ngẫu nhiên>.jpg
  → users.avatar_path = đường dẫn mới, commit → xóa file cũ
  → trả public_user → setUser → menu vẽ lại
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint mới | `POST /api/profile/avatar`, multipart field `file`. 200 trả `public_user`; 401, 413, 415, 422 | Có, endpoint mới |
| Endpoint mới | `DELETE /api/profile/avatar`. 200 trả `public_user`; 401 | Có, endpoint mới |
| Field JSON | `avatar: string \| null` trong `public_user` (`/auth/me`, `/profile`, đăng nhập…) | Có, chỉ thêm |
| Cột | `users.avatar_path VARCHAR(200) NULL`, revision Alembic `0007` (down_revision `0006`), idempotent: bỏ qua nếu cột đã có | Có, tài khoản cũ nhận NULL và vẫn hiện chữ cái đầu |

JSON dùng tên `avatar`, DB dùng `avatar_path`, giống cách `image` / `image_path` của đánh giá.

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `db_migrations/versions/20261102_0007_user_avatar.py` | Tạo | Thêm cột |
| `app/models/__init__.py` | Sửa | `User.avatar_path` |
| `app/services/auth.py` | Sửa | `public_user` trả `avatar` |
| `app/routes/api.py` | Sửa | Hai endpoint mới |
| `tests/test_avatar.py` | Tạo | Test mục 12 |
| `frontend/src/crop.ts`, `frontend/src/test/crop.test.ts` | Tạo | Hình học vùng cắt và test |
| `frontend/src/types.ts` | Sửa | `User.avatar` |
| `frontend/src/pages/Account.tsx` | Sửa | Hiện ảnh, nút mở hộp thoại |
| `frontend/src/components/AvatarDialog.tsx` | Tạo | Hộp thoại thêm, đổi, xóa và cắt ảnh |
| `frontend/src/components/Layout.tsx` | Sửa | Ảnh trên header |
| `app/static/css/studio.css` | Sửa | Style ảnh và nút trên thẻ tên |
| `app/static/dist/*` | Sinh lại | `npm run build` |
| `docs/architecture/overview.md` | Sửa | Bảng schema và endpoint |
| `README.md`, trang `bao-mat` trong `app/routes/api.py` | Sửa nếu cần | Nêu việc lưu ảnh đại diện trong phần quyền riêng tư |

## 11. Implementation steps
1. Thêm cột, revision `0007`, field `avatar`. Kiểm chứng: `alembic check` sạch, chạy thử trên DB tạm có sẵn dữ liệu.
2. Thêm hai endpoint và test. Kiểm chứng: `pytest -q`.
3. Thêm UI vào `AccountSidebar` và CSS. Kiểm chứng: `npm run typecheck`, `npm test`, `npm run build`.
4. Kiểm tra trên Chrome với server tạm và DB tạm: thêm, đổi, xóa, file lỗi, ở 1440 / 700 / 390 / 320 px, sáng và tối, bàn phím.
5. Cập nhật docs, review bằng `/change-review`, báo cáo.

## 12. Testing strategy
- **pytest (`tests/test_avatar.py`):**
  - Tải lên ảnh hợp lệ: file tồn tại, đúng 512×512, là JPEG, `/auth/me` trả đúng đường dẫn.
  - Ảnh không vuông được cắt, không méo.
  - Ảnh có EXIF xoay ra đúng chiều.
  - Đổi ảnh xóa file cũ; xóa ảnh xóa file và trả `avatar: null`; xóa lần hai vẫn 200.
  - 415 (sai loại), 413 (quá lớn), 422 (file hỏng), 401 (chưa đăng nhập).
  - Người dùng này không ảnh hưởng ảnh của người dùng khác.
  - Test tự dọn file trong `finally`, như `test_review_photo_upload` (`tests/test_commerce.py:312-326`).
- **Frontend:** `npm run typecheck`, `npm test`, `npm run build`.
- **UI:** Playwright với server và DB tạm trong scratchpad, không dùng DB thật, không ghi đè `artifacts/`.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Server :8010 đang chạy code cũ | Giao diện mới gọi endpoint chưa tồn tại, trả 404 | Sau khi xong phải khởi động lại server; báo rõ trong kết quả |
| DB thật được thêm cột khi khởi động lại | Thay đổi schema thật, nhưng chỉ thêm cột | Revision idempotent, thử trên DB tạm trước |
| Cắt tự động làm mất phần ảnh ở rìa | Ảnh dọc hoặc ngang có thể bị cắt mất đầu | Chấp nhận ở bản này, xem Decisions; người dùng có thể chọn ảnh khác |
| Lỗi giữa lúc ghi file và commit | Sót một file không dùng tới | Rủi ro thấp, giống ảnh đánh giá; ghi file trước, commit, rồi mới xóa file cũ nên không mất ảnh đang dùng |
| `read_image` hiện `convert('RGB')` trước khi trả về | Có thể mất thông tin EXIF xoay | Kiểm tra bằng test; nếu mất thì đọc chiều trước khi convert, không làm đổi hành vi các endpoint khác |
| Tải lên liên tục | Tốn CPU nhẹ | Chỉ người đã đăng nhập gọi được, file cũ bị xóa nên không tích lũy dung lượng; không thêm throttle, giống ảnh đánh giá |

Hiện chưa có endpoint xóa tài khoản (đã grep `app/`), nên không có trường hợp ảnh mồ côi vì xóa tài khoản.

## 14. Definition of Done
- [ ] Acceptance criteria đạt
- [ ] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [ ] `npm run typecheck`, `npm test`, `npm run build` đạt
- [ ] Đã kiểm tra trên trình duyệt ở desktop và ~390 px
- [ ] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-11-02 | Người dùng cho triển khai và giao AI chọn phương án "đúng nhất, đẹp cho trang web" | Người dùng |
| 2026-11-02 | Có công cụ cắt ảnh trong hộp thoại (kéo, thu phóng, khung tròn), tự viết bằng canvas, không thêm thư viện. Server vẫn cắt vuông từ giữa để an toàn cho mọi client | AI, theo ủy quyền |
| 2026-11-02 | Ảnh hiện ở menu tài khoản và biểu tượng tài khoản trên header; không hiện ở đánh giá công khai | AI, theo ủy quyền |
| 2026-11-02 | Thêm, đổi, xóa gom trong một hộp thoại mở từ ảnh đại diện. Nút "Xóa ảnh" nằm trong hộp thoại nên không hỏi xác nhận thêm lần nữa | AI, theo ủy quyền |

## Progress log
- 2026-11-02: Tạo bản nháp, chưa sửa code.
- 2026-11-02: Được duyệt, bắt đầu triển khai.
- 2026-11-02: Hoàn thành. `pytest -q`: 84 passed, 1 skipped. `npm test`: 23 passed. Chrome trên server và DB tạm: thêm, đổi, xóa, file lỗi, ảnh EXIF xoay ở 1440 / 900 / 700 / 390 / 320 px, sáng và tối (tối ở 1440 và 390); kéo bằng cảm ứng giả lập. Migration thử trên bản sao DB thật: 0006 → 0007, số dòng không đổi, `alembic check` sạch. Review sửa 2 lỗi: nút ảnh giãn hết cột ở 601–800 px; ngón tay thứ hai đẩy ảnh khi cắt. Chưa thử trên điện thoại thật. Server :8010 cần khởi động lại để có API mới và thêm cột vào DB thật.
