---
title: Backlog quản trị đợt L, phần 5: vai trò và phân quyền (#26)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt L trong backlog đi", chọn "Làm cả #26 phân quyền", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-l1-stock-reviews.md, 2026-12-05-admin-l2-categories-collections.md, 2026-12-05-admin-l3-sales-campaigns.md, 2026-12-05-admin-l4-site-content.md]
---

# Đợt L, phần 5: vai trò và phân quyền

## 1. Business objective
Cho phép tạo tài khoản **nhân viên** chỉ vào được một phần trang quản trị, ví dụ nhân viên kho chỉ thấy Sản phẩm và Kho, chăm sóc khách chỉ thấy Đơn hàng và Khách hàng. Quản trị viên vẫn có toàn quyền.

## 2. Problem statement (kiểm tra 05/12/2026)
- `users.role` là `user` hoặc `admin` (`schemas.AdminUserIn.role: Literal['user','admin']`).
- Router quản trị có `dependencies=[Depends(admin_user)]` (`app/routes/admin.py:21`), tức mọi endpoint chỉ kiểm "có phải admin". Có khoảng 60 endpoint hiện có, sau L1–L4 thêm khoảng 40.
- Các chỗ khác dùng `role == 'admin'`:
  - `api.py:652`: tin liên hệ gửi mọi quản trị viên;
  - `admin_ops.py`: không xóa hay hạ quyền quản trị viên cuối cùng;
  - `segments.py`: người nhận thông báo là `role != 'admin'`;
  - `inventory.py:73`: người lập phiếu tồn đầu kỳ.
- `POST /api/admin/uploads` nằm trong `api.py`, có kiểm quyền riêng.

## 3. User stories
- Là quản trị viên, tôi tạo vai trò "Nhân viên kho" gồm quyền Sản phẩm và Kho, rồi gán cho một tài khoản.
- Là nhân viên kho, tôi đăng nhập và chỉ thấy các mục được phép trên sidebar. Gõ thẳng địa chỉ trang khác thì thấy "Bạn không có quyền xem trang này". Gọi API ngoài quyền thì server trả 403.
- Là quản trị viên, tôi xem nhật ký biết nhân viên nào đã làm gì.

## 4. Acceptance criteria
- [ ] Quyền theo **nhóm sidebar** (xem Decisions). Có 9 quyền, mỗi quyền ứng với một nhóm: `tong-quan`, `ban-hang`, `san-pham`, `khach-hang`, `marketing`, `ai`, `noi-dung`, `phan-tich`, `he-thong`.
- [ ] Bảng mới `staff_roles`:
  - `id`, `name` (unique), `permissions` (JSON danh sách khóa ở trên), `created_at`.
- [ ] Cột mới `users.staff_role_id` (nullable, FK, `ON DELETE SET NULL`).
- [ ] `users.role` nhận thêm `staff`:
  - `admin`: toàn quyền;
  - `staff`: theo `staff_role_id`; chưa gán vai trò thì không có quyền gì;
  - `user`: khách.
- [ ] Server:
  - router quản trị đổi `admin_user` thành `staff_user` (role là `admin` hoặc `staff`);
  - **mỗi endpoint quản trị** khai báo `Depends(require('<quyền>'))`;
  - `admin` qua mọi quyền;
  - **test kiến trúc** duyệt mọi route `/api/admin/*` và trượt nếu route nào thiếu khai báo quyền, nên endpoint mới không thể quên.
- [ ] Chỉ quyền `he-thong` được quản lý nhân viên, vai trò, cài đặt và nhật ký.
  - Chỉ `admin` được tạo hoặc nâng ai đó lên `admin`, và được sửa vai trò có quyền `he-thong`.
  - Nhân viên không tự nâng quyền của mình (403).
- [ ] Giữ các luật cũ: không xóa hay hạ quyền quản trị viên cuối cùng, không tự xóa mình.
- [ ] Đổi vai trò hoặc quyền thì phiên của người đó vẫn dùng được, nhưng quyền mới có hiệu lực ngay ở request kế tiếp (server đọc vai trò mỗi request, không lưu quyền trong cookie).
- [ ] `GET /api/auth/me` thêm `permissions` (danh sách). Sidebar ẩn nhóm không được phép, và `/quan-tri/<mục>` ngoài quyền hiện trang "Không có quyền". Giao diện chỉ để tiện dùng; **server mới là nơi chặn**.
- [ ] Các chỗ `role == 'admin'` ở mục 2 được xem lại:
  - tin liên hệ: gửi `admin` và nhân viên có quyền `khach-hang`;
  - người nhận thông báo và nhóm khách: chỉ `role == 'user'`;
  - thống kê "khách": bỏ cả `staff`.
- [ ] Endpoint:
  - `GET/POST /admin/roles`, `PUT/DELETE /admin/roles/{id}` (vai trò đang gán cho người thì không xóa được, 409);
  - `POST/PUT /admin/users` nhận `role='staff'` và `staff_role_id`;
  - nhật ký `area` = `user`.
- [ ] Trang `/quan-tri/vai-tro`: bảng vai trò, ma trận ô đánh dấu 9 quyền, số người đang giữ. Danh sách nhân viên có cột Vai trò. Sidebar gỡ "Sắp có".
- [ ] Hai vai trò mẫu có sẵn ("Nhân viên kho": `san-pham`; "Chăm sóc khách hàng": `ban-hang`, `khach-hang`), tạo khi bảng trống. Không tạo tài khoản nhân viên mẫu trong DB thật.

## 5. Functional requirements
- FR1: `services/permissions.py` (mới):
  - `PERMISSIONS` (khóa → nhãn, nhóm sidebar);
  - `permissions_of(user)`;
  - `require(key)` trả dependency, gắn thuộc tính để test kiến trúc đọc được.
- FR2: mỗi endpoint trong `admin.py` thêm `dependencies=[Depends(require('…'))]` theo nhóm trang của nó. Bảng ánh xạ endpoint → quyền ghi trong docs.
- FR3: `adminUi.tsx` gắn khóa quyền vào từng nhóm của `ADMIN_NAV`. Có test vitest kiểm khóa quyền ở frontend khớp danh sách của server (một file JSON dùng chung).

## 6. Non-functional requirements
- **Bảo mật:**
  - mặc định từ chối: route không khai báo quyền thì test trượt, còn khi chạy thì chỉ `admin` qua;
  - CSRF giữ nguyên;
  - không tin quyền từ client.
- **Tương thích:** tài khoản `admin` hiện có giữ toàn quyền; khách không đổi gì. Toàn bộ test cũ phải qua mà không sửa assert.
- **Hiệu năng:** đọc vai trò kèm user trong cùng request (một truy vấn).

## 7. Architecture impact
- models: bảng `staff_roles`, cột `users.staff_role_id`. Alembic: 1 revision.
- `services/auth.py`: `staff_user`; `admin_user` giữ nguyên cho chỗ cần đúng `admin`.
- routes: `admin.py` (mọi endpoint), `api.py` (`/api/admin/uploads`, tin liên hệ), `auth.py` (`/me`).
- services: `permissions.py` (mới), `admin_ops.py`, `segments.py`.
- tests: `tests/test_architecture.py` thêm kiểm tra quyền.
- **Nên làm sau cùng** trong đợt L, để gắn quyền một lần cho mọi endpoint mới của L1–L4.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Sửa | `role` nhận thêm `staff`; `AdminUserIn` thêm `staff_role_id` | Có |
| Sửa | `GET /api/auth/me`: thêm `permissions` | Có (thêm field) |
| Sửa | Mọi `/api/admin/*`: 403 cho `staff` ngoài quyền | `admin` không đổi |
| Mới | `/admin/roles…` | Có |
| Bảng/cột | `staff_roles`, `users.staff_role_id` | Revision idempotent |

## 9. Affected files
- Backend: models, 1 revision, schemas, `services/{auth,permissions,admin_ops,segments}.py`, `routes/{admin,api,auth}.py`, `tests/test_architecture.py`.
- Frontend: `context.tsx` (user có `permissions`), `pages/admin/{Admin,adminUi,Customers}.tsx`, `pages/admin/Roles.tsx` (mới), `types.ts`.
- Test: `tests/test_admin_l5.py`: ma trận vai trò × một endpoint đại diện mỗi quyền; leo quyền. Docs: overview có bảng endpoint → quyền.

## 10. Implementation steps
1. Model, revision, `permissions.py`, `staff_user`; test kiến trúc (lúc đầu trượt), rồi gắn quyền cho từng endpoint đến khi qua.
2. Endpoint vai trò, sửa `users`, các chỗ `role == 'admin'`; test ma trận và leo quyền.
3. Frontend: sidebar theo quyền, trang "Không có quyền", trang Vai trò.
4. Playwright trên 8012: đăng nhập nhân viên kho, chỉ thấy Sản phẩm; gọi API đơn hàng trả 403; admin vẫn đầy đủ. e2e.
5. `alembic upgrade head` trên DB thật chỉ khi chủ dự án đồng ý.

## 11. Testing strategy
- Mọi route `/api/admin/*` có khai báo quyền (test kiến trúc).
- Ma trận quyền:
  - `staff` không có vai trò: 403 mọi nơi;
  - `staff` có quyền `san-pham`: 200 ở sản phẩm, 403 ở đơn hàng, người dùng, AI;
  - `admin`: 200 mọi nơi;
  - `user`: 403.
- Leo quyền:
  - nhân viên `he-thong` không tạo được `admin`;
  - nhân viên không tự đổi vai trò;
  - không xóa vai trò đang dùng.
- Quyền mới có hiệu lực ngay ở request kế tiếp.
- Thông báo và nhóm khách không tính nhân viên.

## 12. Risks
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Quên gắn quyền cho endpoint | Nhân viên vào được chỗ không được phép | Test kiến trúc bắt buộc mọi route; mặc định chỉ `admin` |
| Gắn sai nhóm | Nhân viên bị chặn hoặc lọt | Bảng ánh xạ trong docs, test đại diện mỗi nhóm |
| Leo quyền qua sửa người dùng | Chiếm quyền admin | Chỉ `admin` gán `admin` hoặc `he-thong`; test |
| Đụng toàn bộ admin.py | Lỗi lan rộng | Làm sau cùng; toàn bộ test cũ phải qua không sửa assert |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build; trình duyệt (admin và nhân viên) 2 cỡ; e2e; docs có bảng quyền.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm #26 trong đợt L | Chủ dự án |
| 05/12/2026 | Duyệt plan, làm lần lượt L1 → L2 → L4 → L3 → L5 | Chủ dự án |
| 05/12/2026 | Quyền theo 9 nhóm sidebar | Chủ dự án |
| 05/12/2026 | Làm sau cùng trong đợt L (theo thứ tự đã duyệt) | Chủ dự án |

## Progress log
- 2026-12-05: tạo plan (draft).
- 2026-12-05: xong.
  - Revision 0023 (`staff_roles`, `users.staff_role_id`). Chưa chạy trên DB thật `hyma`: tự chạy khi server thật khởi động lại; `ensure_roles` (lifespan) thêm hai vai trò mẫu một lần (cờ `staff_roles_seeded` trong `settings`, xóa rồi không tạo lại). Không tạo tài khoản nhân viên nào.
  - Backend: `services/admin_permissions.json` (9 quyền, frontend đọc chung), `services/permissions.py` (`staff_user`, `require`/`allow`, `gate` của router quản trị, `holders`, `ensure_roles`, `check_account_change`). Mọi route `/api/admin/*` (92 trong `admin.py` và upload trong `api.py`) có `dependencies=allow(...)`; bảng ánh xạ ở `docs/architecture/overview.md`.
  - Khác plan / làm rõ:
    - router quản trị dùng `gate`: route không khai báo quyền thì nhân viên bị 403, admin vẫn qua; test kiến trúc trượt nếu thiếu;
    - một số trang đọc chung dữ liệu nên GET cho nhiều quyền (ví dụ `GET /admin/users`: Khách hàng, Hệ thống, Marketing, Phân tích; `GET /admin/orders`: Bán hàng, Phân tích); nhật ký mở cho cả 9 quyền nhưng chỉ trả mục thuộc quyền của người xem (Hệ thống thấy hết);
    - nhập CSV sản phẩm (`/admin/import/*`) cho Sản phẩm hoặc AI vì nút "Import CSV" nằm ở trang Sản phẩm;
    - "Tồn kho" trên sidebar là một phần của Tổng quan; nhân viên không có Tổng quan thì link đó dẫn tới "Sắp hết hàng" của trang Sản phẩm;
    - "Theme" (nhóm Nội dung) là một phần của Cài đặt nên ẩn với nhân viên không có Hệ thống;
    - tài khoản nhân viên và quản trị chỉ người có Hệ thống thấy nút sửa, xóa; nhân viên không tự đổi vai trò của mình; quản trị viên tự hạ quyền vẫn bị chặn bằng luật cũ (409).
  - Frontend: `pages/admin/Roles.tsx` (mới), `adminUi.tsx` (`PERMISSIONS`, `SECTION_PERMISSIONS`, `holds`, `canOpen`, `canDownload`, `navFor`, `openGroups`; sidebar và menu tải xuống lọc theo quyền), `Admin.tsx` (nhân viên vào được, trang "Không có quyền", `/quan-tri/vai-tro`), `Customers.tsx` (vai trò Nhân viên, chọn vai trò nhân viên, tab "Quản trị & nhân viên"), `Operations.tsx`, `Reports.tsx` (khách = `role == 'user'`), `Dashboard.tsx`, `Account.tsx`, `Auth.tsx`, `types.ts`. CSS: khối "Admin backlog round L, part 5" cuối `editorial.css`.
  - Kiểm chứng: `tests/test_admin_l5.py` (7 test) và test kiến trúc mới; vitest `src/test/permissions.test.ts` (5 test); Playwright trên server cô lập 8012: 29/29 (admin tạo vai trò, tạo nhân viên kho qua form; nhân viên chỉ thấy Sản phẩm, `/admin/orders` 403, trang ngoài quyền hiện "Không có quyền"; admin thêm Bán hàng thì request kế tiếp của nhân viên được 200; xóa vai trò; desktop 1440 và điện thoại 390 không tràn ngang, không lỗi JS).
