---
title: Khách xác nhận "Đã nhận được hàng", admin không tự hoàn thành đơn
status: done
created: 2026-12-18
owner: chủ dự án
related: [2026-12-03-account-addresses-returns-points.md, 2026-12-07-inventory-and-warranty.md]
---

# Khách xác nhận "Đã nhận được hàng", admin không tự hoàn thành đơn

## 1. Business objective
Chỉ người nhận mới biết hàng đã tới tay mình. Bước "Hoàn thành" (trạng thái `Đã giao`) đổi từ admin sang khách: khách bấm
"Đã nhận được hàng" trong trang đơn hàng của mình. Bước này thu tiền COD, cộng điểm thưởng, và làm mốc bắt đầu tính bảo hành và đổi trả.
Nếu khách quên bấm, đơn tự hoàn thành sau 7 ngày ở "Đang giao", giống các sàn thương mại điện tử.

## 2. Problem statement
- `ORDER_TRANSITIONS` (`backend/app/services/commerce/order_status.py:10`) cho `Đang giao → Đã giao | Giao hàng thất bại`, và chỉ
  `PATCH /api/admin/orders/{id}` gọi `advance_order` (`backend/app/services/admin/sales.py:64`). Vì vậy admin là người duy nhất hoàn thành đơn.
- Trang chi tiết đơn của admin có nút "Hoàn thành đơn" (`frontend/src/pages/admin/OrderDetail.tsx:99`, `frontend/src/constants/orderStatuses.ts:7`).
- Phía khách (`frontend/src/pages/Account.tsx`, khu đơn hàng) chỉ có hủy đơn, thanh toán lại, đổi trả và bảo hành; không có nút xác nhận nhận hàng.
- Dữ liệu `hyma` (đọc ngày 18/12/2026): 683 `Đã giao`, 9 `Đã hủy`, 1 `Đang giao` (đơn #726 của user 2, COD, "Đang giao" từ 12/12/2026 15:58 UTC).

## 3. User stories
- Là khách đã đăng nhập, tôi muốn bấm "Đã nhận được hàng" khi đơn đang giao tới tôi, để đơn hoàn thành và tôi nhận điểm thưởng.
- Là quản trị, tôi chỉ đưa đơn tới "Đang giao" hoặc ghi "Giao hàng thất bại"; tôi không thể tự đánh dấu khách đã nhận.
- Là chủ cửa hàng, tôi muốn đơn khách quên xác nhận vẫn tự hoàn thành sau 7 ngày, để điểm, bảo hành và báo cáo không bị treo.

## 4. Acceptance criteria
- [ ] Given đơn `Đang giao` của tôi, When tôi bấm "Đã nhận được hàng" và đồng ý, Then đơn thành `Đã giao` (hiện "Hoàn thành"), dòng thời gian
      có sự kiện "Khách đã xác nhận nhận được hàng.", và có thông báo thành công. Với đơn COD, trạng thái thanh toán thành "Đã thanh toán"; điểm thưởng được cộng một lần.
- [ ] Given đơn ở trạng thái khác `Đang giao` (hoặc đơn của người khác), When gọi xác nhận, Then 409 (hoặc 404 với đơn người khác), dữ liệu không đổi.
- [ ] Given admin, When `PATCH /api/admin/orders/{id}` với `status: "Đã giao"`, Then 409 "Chỉ khách hàng xác nhận đã nhận hàng…"; `Giao hàng thất bại` vẫn làm được.
- [ ] Given đơn `Đang giao` quá 7 ngày (tính từ sự kiện "Đang giao") mà khách chưa xác nhận, When lượt quét chạy (mỗi phút) hoặc có người mở danh sách đơn,
      Then đơn tự thành `Đã giao` với ghi chú tự hoàn thành, các tác dụng như ở trên, và khách nhận thông báo.
- [ ] Bấm xác nhận hai lần, hoặc khách bấm đúng lúc lượt quét chạy, chỉ tạo một sự kiện `Đã giao` và cộng điểm một lần.
- [ ] Giao diện admin không còn nút "Hoàn thành đơn"; đơn `Đang giao` ghi "Chờ khách xác nhận đã nhận hàng (tự hoàn thành sau 7 ngày)".

## 5. Functional requirements
- FR1 (API khách): `POST /api/orders/{order_id}/received` (cần đăng nhập, chỉ đơn của mình) → trả đơn sau khi cập nhật (giống `cancel`).
- FR2 (luồng trạng thái): `advance_order(db, order, status, by)` nhận thêm người làm (`'staff' | 'customer' | 'auto'`). `Đã giao` chỉ hợp lệ khi `by` là `customer` hoặc `auto`.
  `ORDER_TRANSITIONS` giữ nguyên, vì báo cáo dùng nó để liệt kê trạng thái.
- FR3 (tự hoàn thành): `complete_unconfirmed_deliveries(db)` trong `services/commerce/orders.py`, hằng `AUTO_COMPLETE_DAYS = 7`. Được gọi từ:
  lượt quét nền trong `main.py` (luôn bật, không phụ thuộc `payment_timeout_minutes`), danh sách đơn của khách và danh sách đơn của admin (giống `expire_unpaid_orders`).
- FR4 (payload): `serialize_order` thêm `receivable` (bool) và `auto_complete_at` (ISO UTC hoặc `null`). Chỉ thêm field, không đổi field cũ.
- FR5 (UI khách): nút "Đã nhận được hàng" ở đơn có `receivable`, hộp xác nhận (`confirmAction`), toast thành công (theo quy tắc toast sau mọi thao tác), kèm dòng nhỏ
  "Đơn sẽ tự hoàn thành vào <ngày> nếu bạn chưa xác nhận".
- FR6 (UI admin): bỏ `Đã giao` khỏi bước tiếp theo của `Đang giao`; hiện dòng chờ khách xác nhận.
- FR7 (giao diện JS cũ dự phòng): bỏ `Đã giao` khỏi lựa chọn trạng thái của admin để không gọi API sẽ bị từ chối. Không thêm nút cho khách (chỉ sửa để bản dự phòng không hỏng).

## 6. Non-functional requirements
- Bảo mật: user lấy từ session (`current_user`), đơn kiểm bằng `owned_order` / `order_for_update(..., user_id)`. Không nhận `user_id` từ client; CSRF giữ nguyên.
- Đồng thời: cập nhật có điều kiện `WHERE status = 'Đang giao'` như `advance_order` hiện có; xác nhận lặp lại không cộng điểm hai lần.
- Giao diện: tiếng Việt, desktop và 390 px.
- Dữ liệu mô phỏng: không đổi cờ hay nhãn.

## 7. Architecture impact
Theo đúng phân lớp: route mới chỉ khai báo và gọi `services/shop/orders.py`. Logic chung nằm ở `services/commerce/orders.py`. Không thêm bảng hay cột,
không thêm dependency.

## 8. Data flow
```text
Account.tsx "Đã nhận được hàng" → POST /api/orders/{id}/received → services/shop/orders.confirm_received
  → commerce/orders.advance_order(by='customer') → Order.status, payment_status (COD), earn_for_order, OrderEvent → PostgreSQL
main.py sweep / GET danh sách đơn → complete_unconfirmed_deliveries → advance_order(by='auto') → như trên + thông báo khách
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint mới | `POST /api/orders/{order_id}/received` → 200 đơn đã cập nhật; 404 không phải đơn của mình; 409 đơn không ở `Đang giao` | Thêm mới |
| Endpoint đổi hành vi | `PATCH /api/admin/orders/{id}` với `Đã giao` → 409 (trước: 200) | **Đổi hành vi**; frontend admin bỏ nút cùng lúc |
| Field mới | `receivable`, `auto_complete_at` trong đơn của khách | Chỉ thêm |
| Bảng/cột | Không có | |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `backend/app/services/commerce/orders.py` | Sửa | `advance_order(by)`, ghi chú theo người xác nhận, `AUTO_COMPLETE_DAYS`, `complete_unconfirmed_deliveries` |
| `backend/app/services/shop/orders.py` | Sửa | `confirm_received`; gọi tự hoàn thành khi liệt kê đơn |
| `backend/app/routes/shop/orders.py` | Sửa | Route `POST /orders/{id}/received` |
| `backend/app/services/admin/sales.py` | Sửa | Gọi tự hoàn thành khi liệt kê; `advance_order(by='staff')` |
| `backend/app/repositories/orders.py` | Sửa | `receivable`, `auto_complete_at` |
| `backend/app/main.py` | Sửa | Lượt quét nền gọi thêm tự hoàn thành |
| `backend/tests/test_returns_points.py`, `test_commerce.py`, `test_order_concurrency.py`, `conftest.py` | Sửa | Đơn `Đã giao` giờ do khách xác nhận |
| `backend/tests/test_order_received.py` | Tạo | Test cho FR1–FR4 |
| `frontend/src/pages/Account.tsx`, `frontend/src/types.ts` | Sửa | Nút xác nhận, field mới |
| `frontend/src/constants/orderStatuses.ts`, `frontend/src/pages/admin/OrderDetail.tsx` | Sửa | Bỏ "Hoàn thành đơn", hiện chờ khách |
| `frontend/src/test/*` | Sửa/Tạo | Test nút khách và admin |
| `frontend/src/pages/Journal.tsx`, `backend/app/services/content/help_content.py` | Sửa | Câu mô tả các bước đơn hàng (nếu đang nói cửa hàng hoàn thành) |
| `backend/app/static/js/app.js` | Sửa | Bỏ `Đã giao` khỏi lựa chọn của admin (bản dự phòng) |
| `README.md`, `docs/architecture/overview.md` | Sửa | Luồng đơn hàng và endpoint mới |
| `docs/uml/build_sequence.py` + ảnh sinh ra trong `docs/uml/sequence*` | Sửa | Sơ đồ "51 Cập nhật trạng thái đơn" không còn admin → `Đã giao`; thêm nhánh khách xác nhận |

## 11. Implementation steps
1. Backend: `advance_order(by)`, `confirm_received`, route, `complete_unconfirmed_deliveries`, payload — kiểm chứng: pytest mới và cũ.
2. Sửa các test và fixture đang dùng admin để giao đơn — kiểm chứng: `pytest -q` (mốc 400 passed, 17 skipped).
3. Frontend khách và admin, cùng bản JS cũ — kiểm chứng: typecheck, oxlint, Vitest, `node --check app.js`, build.
4. Trình duyệt trên máy chủ cô lập (8012): khách xác nhận, admin không còn nút; desktop và 390 px.
5. Docs và sơ đồ tuần tự (chạy lại script vẽ trong `docs/uml`).
6. Khởi động lại máy chủ 8010 khi chủ dự án đồng ý, vì đây là thay đổi mã máy chủ.

## 12. Testing strategy
- pytest: khách xác nhận (COD → đã thanh toán, điểm cộng một lần, sự kiện, không thông báo trùng); đơn của người khác → 404; sai trạng thái → 409;
  admin `Đã giao` → 409 còn `Giao hàng thất bại` → 200; tự hoàn thành trước và sau đủ 7 ngày (lùi giờ sự kiện trong DB test); bấm hai lần hoặc chạy đua → một hiệu ứng.
- Vitest: nút "Đã nhận được hàng" gọi đúng API, có hộp xác nhận và toast; admin không có nút "Hoàn thành đơn".
- Trình duyệt: `scripts/browser_checks/isolated_server.py` + script tạm (không đụng `hyma`).

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Đổi hành vi API admin (`Đã giao` → 409) | Script hay công cụ cũ gọi API này sẽ lỗi | Đổi frontend admin cùng đợt; câu lỗi tiếng Việt nói rõ lý do |
| Lượt quét ghi vào `hyma` khi máy chủ 8010 chạy mã mới | Đơn #726 (user 2) sẽ tự hoàn thành khoảng 22:58 ngày 19/12/2026 (giờ Việt Nam): thu COD, cộng điểm, gửi thông báo | Đây là hành vi đúng của tính năng; báo trước cho chủ dự án. Không chạy lên `hyma` trong lúc test |
| Dữ liệu seed hoặc mô phỏng có đơn `Đang giao` cũ | Lần mở danh sách đầu tiên ở DB test hay DB mới sẽ tự hoàn thành chúng | Test tính tới điều này; seed hiện tạo đơn `Đã giao` trực tiếp nên không qua luồng này |
| Luận văn (Word) và slide vẫn tả admin hoàn thành đơn ở sơ đồ hoặc lời nói | Lệch giữa code và báo cáo | Ngoài phạm vi (chủ dự án chọn để sau); liệt kê chỗ cần sửa trong báo cáo cuối |
| Giao diện JS cũ không có nút cho khách | Bản dự phòng chỉ dựa vào tự hoàn thành | Chấp nhận: bản cũ không phát triển tính năng mới |

## 14. Definition of Done
- [ ] Acceptance criteria đạt
- [ ] `pytest -q` chạy, không có lỗi mới (ghi kết quả)
- [ ] Vitest, typecheck, oxlint, build; `node --check app.js`
- [ ] Kiểm tra trình duyệt desktop và 390 px
- [ ] README, docs, sơ đồ tuần tự cập nhật
- [ ] Review không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 18/12/2026 | Admin không được chuyển đơn sang `Đã giao`; nút xác nhận nhận hàng nằm ở phía khách | Chủ dự án |
| 18/12/2026 | Khách không xác nhận thì đơn tự hoàn thành sau 7 ngày ở "Đang giao" | Chủ dự án |
| 18/12/2026 | Lần này sửa code và docs (gồm sơ đồ trong `docs/uml`); Word luận văn để một lần riêng | Chủ dự án |

## Progress log
- 2026-12-18: tạo plan (draft).
- 2026-12-18: chủ dự án duyệt plan và yêu cầu làm. Bước 1–4 xong:
  - pytest `403 passed, 17 skipped` (thêm `tests/test_order_received.py`, 3 test);
  - Vitest 161/161 (thêm `src/test/orderReceived.test.tsx`; `homeLooks` một lần lỗi ngẫu nhiên khi máy tải nặng, chạy lại đạt);
  - typecheck, oxlint, `node --check app.js`, build đều sạch;
  - trình duyệt trên máy chủ cô lập 8012: 22/22 (desktop + 390 px).

  Bước 5: README, `docs/architecture/overview.md`, dữ liệu sơ đồ `docs/uml` (01, 33, 36 mới, 51) đã sửa.
- 2026-12-18: xong (done).
  - Chạy lại `build_sequence.py`: 50 ảnh trong `sequence/` (36 mới; 01, 33, 51 đổi).
  - Chạy lại `build_flows.py`: Luồng 2, 5, 9 đổi; README của `docs/uml` ghi 50 sơ đồ.
  - StarUML một lần treo sau ảnh đầu tiên (hết giờ chờ 900 giây); lần chạy lại xuất bình thường.
    Chạy `build_flows.py` qua ống dẫn thì cần `PYTHONIOENCODING=utf-8`.
  - Chưa commit. Máy chủ 8010 cần khởi động lại mới chạy phần backend mới.
  - Word luận văn để một lần riêng.
