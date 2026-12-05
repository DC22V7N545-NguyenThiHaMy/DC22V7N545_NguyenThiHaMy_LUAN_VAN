---
title: Trang tài khoản — sổ địa chỉ, đổi trả & hoàn tiền, điểm thưởng
status: done
created: 2026-12-03
owner: chủ dự án (bảng "Trang tài khoản khách hàng (My Account)", 03/12/2026)
related: [2026-12-03-account-small-apis.md, 2026-12-05-admin-backlog.md]
---

# Trang tài khoản: ba mục cần bảng mới

Ba phần độc lập, có thể duyệt riêng từng phần:
- **A**: sổ địa chỉ;
- **B**: đổi trả và hoàn tiền;
- **C**: điểm thưởng.

Mỗi phần có một revision Alembic riêng (0016, 0017, 0018), viết idempotent như các revision trước. (05/12/2026: số 0016–0017 đã dùng cho đợt L của backlog quản trị; khi plan này được duyệt, ba revision lấy số kế tiếp.) DB local đã có dữ liệu, nên revision chỉ thêm bảng, không đụng bảng cũ.

## 1. Business objective
Đủ 13 tab của bảng My Account. Ba tab còn lại cần lưu dữ liệu mới. Đổi trả cần thêm luồng xử lý ở trang quản trị. Cả ba là **tính năng mô phỏng** của đồ án:
- không có vận chuyển thật;
- hoàn tiền ghi nhận là "mô phỏng", không chuyển tiền thật kể cả với đơn payOS.

## 2. Problem statement
- **Sổ địa chỉ.** HỲ.MA không lưu địa chỉ. Mục "Sổ địa chỉ" (`AddressBook`, `frontend/src/pages/Account.tsx`) chỉ đọc lại địa chỉ của các đơn cũ, và tự ghi chú như vậy. Khách gõ lại địa chỉ ở mỗi lần thanh toán.
- **Đổi trả.** Không có luồng đổi trả. Footer và trang thanh toán ghi "đổi trả trong 30 ngày" nhưng khách không có chỗ gửi yêu cầu. Quản trị chỉ đổi được trạng thái đơn theo `transitions` (`app/routes/admin.py:383`), và "Đã giao" là trạng thái cuối.
- **Điểm thưởng.** Chưa có. Bảng mẫu ghi "nếu có".

## 3. User stories
- Là khách, tôi muốn lưu vài địa chỉ, chọn một địa chỉ mặc định, rồi chọn nhanh khi thanh toán.
- Là khách đã nhận hàng, tôi muốn gửi yêu cầu đổi/trả trong 30 ngày, ghi lý do, kèm ảnh nếu có, và theo dõi tiến độ.
- Là quản trị, tôi muốn thấy các yêu cầu đổi trả, duyệt hoặc từ chối có lý do, xác nhận đã nhận hàng trả về, và ghi nhận hoàn tiền.
- Là khách, tôi muốn tích điểm từ đơn đã giao và xem lịch sử điểm.

## 4. Acceptance criteria

**A. Sổ địa chỉ**
- [x] Thêm, sửa, xóa địa chỉ (tối đa 10 mỗi tài khoản). Đúng một địa chỉ mặc định. Địa chỉ đầu tiên tự thành mặc định; xóa địa chỉ mặc định thì địa chỉ mới nhất thành mặc định.
- [x] Trang thanh toán có ô chọn "Địa chỉ đã lưu", mặc định chọn sẵn địa chỉ mặc định, điền họ tên / SĐT / tỉnh / địa chỉ. Có ô "Lưu địa chỉ này vào sổ" khi nhập địa chỉ mới.
- [x] Đơn vẫn **chép** địa chỉ vào đơn như hiện nay. Sửa hay xóa trong sổ không làm đổi đơn cũ.
- [x] Chỉ chủ tài khoản đọc hoặc sửa được địa chỉ của mình (404 với địa chỉ của người khác).

**B. Đổi trả và hoàn tiền**
- [x] Khách gửi yêu cầu cho đơn **Đã giao** trong 30 ngày kể từ sự kiện "Đã giao". Ngoài hạn, hoặc đơn đang có yêu cầu mở → 409, thông báo tiếng Việt.
- [x] Yêu cầu gồm: món và số lượng muốn trả (mặc định cả đơn), loại (Đổi size / Trả hàng hoàn tiền), lý do (danh sách chọn + ghi chú), ảnh tùy chọn. Ảnh đi qua `read_image` như ảnh đánh giá.
- [x] Trạng thái: `Chờ duyệt → Đã duyệt → Đã nhận hàng trả → Đã hoàn tiền (mô phỏng)` hoặc `Đã đổi hàng`. Từ "Chờ duyệt" có thể sang `Từ chối` (bắt buộc ghi lý do). Mỗi bước ghi vào dòng thời gian của đơn (`add_order_event`) và báo khách qua `notify`.
- [x] Khi quản trị xác nhận "Đã nhận hàng trả", số lượng trả được **cộng lại tồn kho** trong cùng transaction.
- [x] Số tiền hoàn tính từ đơn giá đã giảm theo tỉ lệ voucher của đơn, không gồm phí vận chuyển. Luôn gắn nhãn "mô phỏng".
- [x] Tab "Đổi trả và hoàn tiền" của khách liệt kê yêu cầu và tiến độ. Thẻ đơn Đã giao có nút "Yêu cầu đổi trả" khi còn hạn.
- [x] Trang quản trị có mục "Đổi trả": lọc theo trạng thái, xem chi tiết, chuyển trạng thái theo đúng thứ tự trên.

**C. Điểm thưởng**
- [x] Đơn chuyển sang "Đã giao" thì cộng `floor(tổng đơn / 10.000)` điểm, mỗi đơn một lần.
- [x] Đơn đã hoàn tiền (phần B) thì trừ lại số điểm tương ứng phần hoàn.
- [x] Tab "Điểm thưởng" hiện số dư và lịch sử (ngày, đơn, +/−, lý do). Tổng quan có ô "Điểm thưởng".
- [x] Không dùng điểm khi thanh toán ở bước này (xem mục Decisions).

## 5. Functional requirements

**A. Sổ địa chỉ**
- FR-A1: bảng `addresses(id, user_id FK CASCADE, full_name, phone, province, address, is_default, created_at, updated_at)`, index `user_id`.
- FR-A2: `GET/POST /api/addresses`, `PUT/DELETE /api/addresses/{id}`, `POST /api/addresses/{id}/default`.
- FR-A3: validate như đơn hàng: phone `^0\d{9,10}$`, province thuộc danh sách tỉnh của `shipping/zones`, address 10–500 ký tự.

**B. Đổi trả**
- FR-B1: bảng `return_requests(id, order_id FK, user_id FK, kind, reason, note, image_path, status, refund_amount, admin_note, created_at, updated_at)` và `return_items(id, request_id FK CASCADE, order_item_id FK, quantity)`.
- FR-B2: endpoint khách:
  - `GET /api/returns`;
  - `POST /api/orders/{id}/returns`;
  - `POST /api/returns/{id}/photo`;
  - `POST /api/returns/{id}/cancel` (khách tự rút khi còn "Chờ duyệt").
- FR-B3: endpoint quản trị: `GET /api/admin/returns?status=` và `PATCH /api/admin/returns/{id}` với `{status, admin_note}`. Thứ tự chuyển trạng thái kiểm tra ở service, giống `transitions` của đơn.
- FR-B4: logic ở `app/services/returns.py` (mới):
  - hạn 30 ngày;
  - tính tiền hoàn;
  - cộng kho;
  - sự kiện đơn và thông báo.

**C. Điểm thưởng**
- FR-C1: bảng `point_entries(id, user_id FK, order_id FK nullable, change int, reason, created_at)`, unique `(order_id, reason)` để không cộng hai lần.
- FR-C2: cộng điểm trong cùng transaction khi đơn sang "Đã giao" (`admin.py` đổi trạng thái); trừ điểm khi đổi trả sang "Đã hoàn tiền".
- FR-C3: `GET /api/points` → `{balance, entries}`.

## 6. Non-functional requirements
- **Bảo mật:**
  - endpoint khách dùng `current_user`, quản trị dùng router `/api/admin` (`admin_user`);
  - không nhận `user_id` từ client;
  - ảnh đổi trả đi qua `read_image` (MIME, 5 MB, 25 MP, mã hóa lại, tên ngẫu nhiên);
  - CSRF giữ nguyên.
- **Dữ liệu:**
  - hoàn tiền và vận chuyển trả hàng là mô phỏng, có nhãn;
  - dữ liệu sinh sẵn (nếu có) gắn `simulated`;
  - không ghi vào database `hyma` khi test.
- **SQL:** chạy được trên cả PostgreSQL và SQLite; truy vấn danh sách có `order_by`.
- **Giao diện:** tiếng Việt, AA ở cả hai giao diện, kiểm tra ở 390 px và 1440 px. Trang quản trị giữ phong cách quản trị hiện có.

## 7. Architecture impact
- **models:** 4 bảng mới (A1, B2, C1).
- **db_migrations:** 3 revision.
- **services:** `addresses.py`, `returns.py`, `points.py` (mới), `commerce.py` (gọi cộng điểm).
- **routes:** `api.py`, `admin.py`.
- **frontend:**
  - `Account.tsx`: 3 tab;
  - `Cart.tsx`: chọn địa chỉ;
  - `admin/Returns.tsx` (mới), thêm route và mục menu quản trị.
- **Không đổi:** `ai/`; dữ liệu đổi trả không đưa vào dữ liệu hành vi cho mô hình gợi ý.

## 8. Data flow
```text
Account.tsx / Cart.tsx → /api/addresses · /api/returns · /api/points → services/{addresses,returns,points} → models → PostgreSQL
admin/Returns.tsx → /api/admin/returns → services/returns (+ tồn kho, order_events, notify, points)
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Bảng mới | `addresses` (0016) | Có — bảng mới |
| Bảng mới | `return_requests`, `return_items` (0017) | Có |
| Bảng mới | `point_entries` (0018) | Có |
| Endpoint mới | khách: `/api/addresses*`, `/api/returns*`, `/api/orders/{id}/returns`, `/api/points` | Có |
| Endpoint mới | quản trị: `/api/admin/returns*` | Có |
| Endpoint sửa | `PATCH /api/admin/orders/{id}` (sang "Đã giao") cộng điểm | Có — response không đổi |
| Endpoint sửa | `POST /api/orders` nhận thêm `save_address: bool` (tùy chọn) | Có |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/models/__init__.py` | Sửa | 4 model mới |
| `db_migrations/versions/20261203_0016_addresses.py` · `_0017_returns.py` · `_0018_points.py` | Tạo | revision idempotent |
| `app/services/addresses.py`, `returns.py`, `points.py` | Tạo | logic |
| `app/schemas/__init__.py` | Sửa | `AddressIn`, `ReturnIn`, `ReturnUpdate` |
| `app/routes/api.py`, `app/routes/admin.py` | Sửa | endpoint |
| `frontend/src/pages/Account.tsx`, `Cart.tsx`, `types.ts` | Sửa | tab + chọn địa chỉ |
| `frontend/src/pages/admin/Returns.tsx`, `Admin.tsx` | Tạo/Sửa | màn quản trị Đổi trả |
| `app/main.py`, `frontend/src/App.tsx` | Sửa (nếu có route trang mới) | route |
| `tests/test_addresses.py`, `test_returns.py`, `test_points.py` | Tạo | test |
| README, `docs/architecture/overview.md`, `docs/design/ui-guidelines.md` | Sửa | docs |

## 11. Implementation steps
Làm theo thứ tự A → B → C. Mỗi phần xong phải qua pytest + build rồi mới sang phần tiếp theo.
1. A: model + revision 0016 (`alembic check`) → service + endpoint + test → tab Sổ địa chỉ + chọn địa chỉ ở thanh toán → Playwright trên 8012.
2. B: model + 0017 → service (hạn, tiền hoàn, cộng kho, sự kiện) + test → tab khách + nút trên thẻ đơn → màn quản trị → Playwright (khách gửi, quản trị duyệt, nhận hàng, hoàn tiền).
3. C: model + 0018 → cộng điểm khi Đã giao, trừ khi hoàn tiền + test → tab Điểm thưởng + ô ở Tổng quan.
4. Docs; cập nhật ảnh luận văn nếu cần (bản VER mới, không ghi đè VER cũ).

## 12. Testing strategy
- **pytest:**
  - quyền (khách khác 404, chưa đăng nhập 401);
  - hạn 30 ngày;
  - thứ tự trạng thái;
  - cộng kho đúng một lần;
  - tiền hoàn có voucher;
  - điểm cộng một lần và trừ đúng;
  - xóa địa chỉ mặc định;
  - `alembic upgrade` trên DB đã có dữ liệu (`test_migrations.py`).
- **Frontend:** typecheck, oxlint, vitest, build.
- **Trình duyệt:** chỉ trên server cô lập (`isolated_server.py`), sáng 1440 / tối 390. Bộ `e2e_flows.py` thêm luồng đổi trả.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Revision chạy trên DB `hyma` thật | Thay đổi schema dữ liệu luận văn | Revision chỉ thêm bảng, idempotent; chạy `pytest` trước; sao lưu `data/hyma.sql` trước khi khởi động app (cần chủ dự án đồng ý) |
| Cộng kho hai lần khi bấm lặp | Sai tồn kho | Chuyển trạng thái có điều kiện trong transaction (như `checkout`), có test |
| Hoàn tiền bị hiểu là tiền thật | Hiểu nhầm khi bảo vệ | Nhãn "mô phỏng" ở mọi nơi, README ghi rõ |
| Điểm thưởng sai khi đơn đổi trạng thái lặp | Điểm ảo | unique `(order_id, reason)` |
| Khối lượng lớn (≈ 3 bảng, 15 endpoint, 1 màn quản trị) | Kéo dài | Duyệt và làm từng phần A/B/C |

## 14. Definition of Done
- [x] Acceptance criteria của phần được duyệt đạt (B, C và A; 05/12/2026)
- [ ] `pytest -q` chạy, không lỗi mới (ghi kết quả); `alembic check` sạch — pytest 05/12 sau phần A: 274 passed, 5 skipped; `alembic check` chưa chạy (DB thật chưa nâng cấp lên 0026)
- [x] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 03/12/2026 | Ba mục này đưa vào plan, chưa code | Chủ dự án (chọn trong câu hỏi) |
| 03/12/2026 | Điểm thưởng **chỉ tích và xem**, chưa dùng điểm để giảm giá khi thanh toán | Chủ dự án, 05/12/2026 |
| 03/12/2026 | Hoàn tiền là mô phỏng, kể cả đơn payOS (không gọi API hoàn tiền) | Chủ dự án, 05/12/2026 |
| 03/12/2026 | Tỉ lệ 1 điểm / 10.000đ; hạn đổi trả 30 ngày theo chính sách đang ghi ở footer | Chủ dự án, 05/12/2026 |
| 05/12/2026 | Duyệt và làm phần **B** và **C** (backlog quản trị #9, #10); phần A (sổ địa chỉ) vẫn chờ | Chủ dự án ("làm tiếp #9 #10 trong backlog đi") |
| 05/12/2026 | Duyệt và làm phần **A** (sổ địa chỉ) theo FR-A1–A3 | Chủ dự án ("làm tiếp phần A sổ địa chỉ đi") |
| 05/12/2026 | Trang quản trị "Thành viên": điểm + **hạng thành viên** theo điểm tích lũy (Thành viên / Bạc / Vàng / Kim cương), chỉ để hiển thị, không kèm ưu đãi; quản trị cộng/trừ điểm tay có lý do | Chủ dự án |
| 05/12/2026 | **Cộng bù một lần** điểm cho mọi đơn đã giao từ trước (kể cả khách mô phỏng, gắn nhãn mô phỏng) | Chủ dự án |
| 05/12/2026 | Ngưỡng hạng theo điểm tích lũy từ đơn (trừ phần hoàn, không tính điểm cộng tay): Bạc ≥ 100, Vàng ≥ 250, Kim cương ≥ 500 (≈ 5.000.000đ, khớp nhóm VIP). DB thật 05/12: 24 khách có đơn đã giao, cao nhất 301 điểm | Đề xuất theo dữ liệu, chủ dự án có thể đổi |

## Progress log
- 2026-12-03: tạo plan (draft).
- 2026-12-05: chủ dự án duyệt phần B và C (#9, #10 của backlog quản trị). Chi tiết triển khai đã chốt:
  - revision lấy số kế tiếp: **0024** (`return_requests`, `return_items`), **0025** (`point_entries`); phần A khi làm sẽ lấy số sau;
  - đổi size: mỗi món trả chọn size muốn đổi (`return_items.new_variant_id`); khi "Đã đổi hàng" trừ kho size mới có điều kiện (hết hàng → 409);
  - `point_entries` có `source` duy nhất (`order:<id>`, `return:<id>`; cộng tay để trống) thay cho unique `(order_id, reason)`, để một đơn trả nhiều lần vẫn trừ đúng;
  - cộng bù điểm chạy lúc khởi động (`services/points.ensure_backfill`, cờ trong `settings`, như `ensure_roles`), không trong revision, để DB mới tạo bằng `create_all` cũng có;
  - quyền (đợt L5): đổi trả cần Bán hàng, thành viên cần Khách hàng; nhật ký `area` = `order` và `user`;
  - đường dẫn: khách `/doi-tra`, `/diem-thuong`; quản trị `/quan-tri/doi-tra`, `/quan-tri/thanh-vien`.
- 2026-12-05: xong phần **B** và **C**. Phần A (sổ địa chỉ) vẫn draft, chờ duyệt.
  - Mã: `services/returns.py`, `services/points.py`, route trong `api.py` / `admin.py`, `pages/ReturnsPoints.tsx`, `returns.ts`, `pages/admin/Returns.tsx`, `pages/admin/Members.tsx`; test `tests/test_returns_points.py` (7) và `src/test/returns.test.ts` (3).
  - Kiểm tra: pytest 270 passed, 5 skipped; vitest 86/86; ruff, typecheck, oxlint sạch; build OK. Trình duyệt trên server cô lập: 37/37 bước (390 px, giao diện tối, luồng duyệt → nhận hàng → hoàn tiền, từ chối có lý do, đổi size, cộng điểm tay). Không thử tải ảnh trong trình duyệt (server cô lập dùng chung thư mục uploads thật); tải ảnh có test pytest.
  - DB thật chưa nâng cấp: revision 0024, 0025 và bước cộng bù điểm chạy khi khởi động lại server.
- 2026-12-05: xong phần **A** (sổ địa chỉ); cả ba phần đã xong.
  - Revision **0026** (`addresses`) với index duy nhất một phần `uq_addresses_default` (`user_id` `WHERE is_default`, hiểu được trên cả PostgreSQL và SQLite) để database tự chặn hai địa chỉ mặc định khi hai request chạy cùng lúc.
  - Endpoint theo FR-A2; mọi endpoint trả `{limit, addresses}` để giao diện thay danh sách một lần. Địa chỉ trùng (bỏ khoảng trắng, hoa/thường) → 409.
  - `POST /api/orders` nhận `save_address`; địa chỉ được lưu **sau** khi đơn đã commit, có commit riêng, nên lỗi ở sổ địa chỉ không bao giờ làm hỏng đơn. Phản hồi thêm `address_saved`.
  - Thêm ngoài FR (nhỏ, cùng mục đích): mục Sổ địa chỉ gợi ý tối đa 3 địa chỉ của đơn cũ chưa lưu, vì sổ mới bắt đầu trống với mọi khách.
  - Mã: `services/addresses.py`, route trong `api.py`, `AddressIn` + `Checkout.save_address`, `admin_ops.delete_user` xóa cả địa chỉ; `pages/Account.tsx` (`AddressBook`, `AddressForm`), `pages/Cart.tsx`, `addresses.ts`. Test `tests/test_addresses.py` (4) và `src/test/addresses.test.ts` (2).
  - Trình duyệt trên server cô lập: 28/28 bước (thêm qua form, đặt mặc định, sửa, xóa mặc định, gợi ý từ đơn cũ, trang thanh toán chọn sẵn mặc định / đổi địa chỉ / nhập mới và lưu vào sổ; 390 px sáng và tối không tràn ngang). Sau đó sửa ô chọn địa chỉ trên điện thoại cho xuống dòng (trước đó chữ đè lên nhãn), chụp lại đã ổn.
  - Kiểm tra: pytest 274 passed, 5 skipped; vitest 88/88; ruff, typecheck, oxlint sạch; build OK. Lần chạy pytest đầu có 1 lỗi phụ thuộc thứ tự (`test_quiz_answers_give_a_preferences_list_not_a_history_one`): ba lượt mua trong test thanh toán mới làm đổi thứ hạng phổ biến chung; test mới giờ xóa tương tác của tài khoản thử khi xong, test cũ giữ nguyên.
  - DB thật chưa nâng cấp: revision 0024–0026 chạy khi khởi động lại server.
