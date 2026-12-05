---
title: Backlog quản trị đợt L, phần 1: xuất kho và kiểm kê (#19), duyệt đánh giá và báo cáo vi phạm (#8)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt L trong backlog đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-backlog-m.md]
---

# Đợt L, phần 1: kho và đánh giá

## 1. Business objective
Hoàn thiện hai luồng hiện chỉ có một nửa:
- **Kho:** đã có nhập kho, nhưng chưa có xuất kho (hàng lỗi, hàng mẫu, quà tặng) và kiểm kê (đếm thực tế rồi chỉnh tồn).
- **Đánh giá:** đánh giá đăng ngay, quản trị chỉ xóa được. Chưa có hàng chờ duyệt và chưa có báo cáo vi phạm từ khách.

## 2. Problem statement (kiểm tra trong code 05/12/2026)
- **Kho:**
  - `stock_receipts` / `stock_receipt_items` (revision 0014) chỉ cộng tồn.
  - Muốn giảm tồn ngoài đơn hàng thì phải sửa ô tồn trong form sản phẩm. Lần sửa đó không có phiếu và không vào Lịch sử biến động (giới hạn ghi ở plan M).
- **Đánh giá:**
  - `POST /api/products/{id}/reviews` ghi `Review` và hiện ngay.
  - `reviews` không có cột trạng thái.
  - `serialize_product` tính sao trung bình trên mọi đánh giá.
  - Đánh giá **không** được dùng trong `app/ai/` (đã grep), nên số liệu luận văn không đổi.

## 3. User stories
- Là quản trị viên, tôi lập phiếu xuất kho cho các size bị lỗi hoặc dùng làm mẫu chụp, ghi lý do, để tồn khớp thực tế.
- Tôi kiểm kê một thiết kế: nhập số đếm được từng size, hệ thống tự tính chênh lệch và chỉnh tồn.
- Tôi bật "duyệt đánh giá trước khi đăng". Đánh giá mới chờ tôi duyệt hoặc từ chối.
- Là khách, tôi báo cáo một đánh giá vi phạm (spam, xúc phạm, sai sản phẩm). Quản trị viên thấy và xử lý.

## 4. Acceptance criteria
### #19 Xuất kho, kiểm kê
- [ ] Bảng mới `stock_issues` (phiếu xuất) và `stock_issue_items`, cùng kiểu với phiếu nhập.
  - Cột của phiếu: sản phẩm, ngày, người lập, lý do (`loi`, `mau`, `qua-tang`, `khac`), ghi chú.
  - Mỗi dòng: size và số lượng.
- [ ] `POST /api/admin/products/{id}/issues` trừ tồn trong cùng transaction, bằng `UPDATE … WHERE stock >= n`.
  - Size không đủ hàng thì trả 409 và không trừ gì.
  - Size không có thì trả 409.
  - Có ghi nhật ký (`area` = `inventory`).
- [ ] Bảng mới `stocktakes` (phiếu kiểm kê) và `stocktake_items`. Mỗi dòng có: size, tồn trên hệ thống lúc kiểm, số đếm được, chênh lệch.
- [ ] `POST /api/admin/products/{id}/stocktakes {items:[{size, counted}], note}` đặt tồn = số đếm được, có điều kiện tồn chưa đổi kể từ lúc mở form.
  - Body có `expected` cho từng size. Nếu tồn đã khác (vừa có người đặt hàng) thì trả 409 "Tồn vừa thay đổi, hãy đếm lại".
  - Size đếm khớp không tạo dòng chênh lệch.
- [ ] `GET /admin/stock-movements` có thêm 2 loại dòng: `issue` (−) và `stocktake` (±), mã `PX#id` / `KK#id`.
- [ ] Trang `/quan-tri/xuat-kho` và `/quan-tri/kiem-ke`:
  - chọn sản phẩm, nhập theo size, xem trước tồn sau khi lưu;
  - danh sách phiếu gần đây;
  - sidebar gỡ "Sắp có" ở hai mục này.

### #8 Duyệt đánh giá, báo cáo vi phạm
- [ ] Cột mới `reviews.status`: `published` / `pending` / `rejected`, mặc định `published`. Mọi đánh giá cũ là `published`.
- [ ] Cài đặt `settings['review_moderation']` (bật/tắt), mặc định **tắt** (xem Decisions).
  - Bật: đánh giá mới hoặc sửa lại vào `pending`. Khách thấy "Đánh giá của bạn đang chờ duyệt".
  - Đánh giá mô phỏng không đổi.
- [ ] Phía khách:
  - Trang sản phẩm và `GET /api/products/{id}/reviews` chỉ hiện `published`.
  - Sao trung bình và số đánh giá trong `serialize_product` chỉ tính `published`.
- [ ] Bảng mới `review_reports`: đánh giá, người báo, lý do (`spam`, `xuc-pham`, `sai-san-pham`, `khac`), ghi chú ≤ 300 ký tự, thời điểm, đã xử lý chưa.
  - Mỗi người báo một đánh giá một lần (unique), báo lần nữa thì trả 409.
  - Không tự báo đánh giá của mình.
- [ ] `POST /api/reviews/{id}/report` cần đăng nhập và có giới hạn tần suất như form liên hệ.
- [ ] Endpoint quản trị:
  - `GET /admin/reviews?status=` có thêm `status` và `reports` (số báo cáo);
  - `POST /admin/reviews/{id}/approve`, `/reject`;
  - `GET /admin/review-reports`;
  - `POST /admin/review-reports/{id}/dismiss` (giữ đánh giá).
  - Xóa đánh giá thì xóa luôn các báo cáo của nó. Mọi thao tác có nhật ký `review`.
- [ ] Trang Tất cả đánh giá có tab Chờ duyệt / Bị báo cáo, đếm số trên tab. Sidebar gỡ "Sắp có" ở hai mục này.
- [ ] Duyệt hoặc từ chối gửi thông báo trong ứng dụng cho khách thật (không email). Khách mô phỏng thì không gửi.

## 5. Functional requirements
- FR1: `app/services/inventory.py` thêm `issue(db, product, actor, payload)`, `stocktake(...)`, và nguồn mới trong `stock_movements`.
- FR2: `app/services/reviews.py` (mới) gom: đổi trạng thái, báo cáo, `published_filter()` dùng chung cho `serialize_product` và `api.reviews`.
- FR3: thông báo của #8 dùng `Notification(...)` trực tiếp, `kind='review'`.

## 6. Non-functional requirements
- Tồn kho không bao giờ âm. Đã có ràng buộc `CHECK stock >= 0`, nay thêm điều kiện trong `UPDATE`.
- Dữ liệu cũ: revision phải idempotent, cột mới có `server_default`.
- Giao diện: AA hai giao diện, chữ ≥ 11px, kiểm 390 / 1440.

## 7. Architecture impact
- models: 5 bảng mới (`stock_issues`, `stock_issue_items`, `stocktakes`, `stocktake_items`, `review_reports`) và 1 cột `reviews.status`.
- Alembic:
  - 2 revision: `…_stock_issues_stocktakes`, `…_review_moderation`.
  - Số thứ tự lấy tiếp sau 0015 theo thứ tự làm thực tế. Plan tài khoản (draft) đang ghi 0016–0018, sẽ đổi số khi được duyệt.
- routes: `admin.py` thêm khoảng 8 endpoint; `api.py` thêm `POST /api/reviews/{id}/report` và sửa lọc `published`.
- Không đụng `app/ai/`, không đổi số liệu đánh giá mô hình.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Mới | `POST /admin/products/{id}/issues`, `GET /admin/issues?start&end` | Có |
| Mới | `POST /admin/products/{id}/stocktakes`, `GET /admin/stocktakes?start&end` | Có |
| Sửa | `GET /admin/stock-movements`: thêm `kind` `issue`, `stocktake` | Có (thêm giá trị) |
| Mới | `POST /api/reviews/{id}/report` | Có |
| Mới | `POST /admin/reviews/{id}/approve|reject|keep`, `GET /admin/review-reports`, `GET/PUT /admin/review-moderation` (thực tế: "giữ" đóng mọi báo cáo của một đánh giá thay cho `dismiss` từng báo cáo) | Có |
| Sửa | `GET /admin/reviews`: thêm `status`, `reports`; nhận `?status=` | Có |
| Sửa | `POST /api/products/{id}/reviews`: trả thêm `status` | Có (thêm field) |
| Sửa | `GET /api/products/{id}/reviews`, `rating`, `review_count`: chỉ đánh giá `published` | Hành vi đổi khi bật duyệt |
| Bảng/cột | 5 bảng + `reviews.status` | Revision idempotent |

## 9. Affected files
- Backend: `app/models/__init__.py`, `db_migrations/versions/` (2 file), `app/schemas/__init__.py`, `app/services/{inventory,reviews}.py`, `app/routes/{admin,api}.py`, `app/repositories/catalog.py`.
- Frontend: `pages/admin/Operations.tsx` (hoặc file mới `Inventory.tsx`), `Admin.tsx`, `adminUi.tsx`, `types.ts`; `components/ProductDetail.tsx` (nút báo cáo, nhãn chờ duyệt).
- CSS: khối mới cuối `editorial.css`. Test: `tests/test_admin_l1.py`. Docs: README, overview, ui-guidelines, backlog.

## 10. Implementation steps
1. Models và 2 revision, rồi chạy `alembic upgrade head` trên DB test và `alembic check`.
2. #19 service, endpoint và test, rồi 2 trang quản trị.
3. #8 service, endpoint, lọc `published` và test, rồi tab quản trị, nút báo cáo ở trang sản phẩm.
4. Sidebar, docs, Playwright trên server cô lập 8012, e2e.
5. **DB thật `hyma`:** chạy `alembic upgrade head` chỉ khi chủ dự án đồng ý (chỉ thêm bảng/cột, không đổi dữ liệu cũ).

## 11. Testing strategy
- Xuất kho:
  - trừ đúng;
  - không đủ hàng thì 409 và không trừ dòng nào;
  - hai phiếu cùng lúc không làm tồn âm.
- Kiểm kê:
  - chỉnh đúng;
  - `expected` lệch thì 409.
- Biến động kho có `PX` / `KK`.
- Duyệt đánh giá:
  - bật duyệt thì đánh giá mới ẩn khỏi trang sản phẩm, sao trung bình không đổi; duyệt xong thì hiện;
  - tắt duyệt thì như cũ (test cũ vẫn qua).
- Báo cáo vi phạm:
  - báo cáo 2 lần thì 409;
  - tự báo cáo đánh giá của mình thì 422;
  - khách gọi endpoint quản trị thì 403.
- Revision chạy 2 lần không lỗi.

## 12. Risks
| Rủi ro | Giảm thiểu |
| --- | --- |
| Kiểm kê ghi đè đơn vừa đặt | Điều kiện `expected`, trả 409 |
| Bật duyệt làm khách tưởng mất đánh giá | Nhãn "đang chờ duyệt" ngay sau khi gửi |
| Lạm dụng báo cáo | Unique mỗi người, giới hạn tần suất, không tự ẩn đánh giá |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build.
- [ ] Trình duyệt 2 cỡ, e2e; docs và backlog cập nhật.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm cùng các phần L2–L5 trong đợt L; #9, #10 (plan tài khoản) chưa làm | Chủ dự án |
| 05/12/2026 | Duyệt plan, làm lần lượt L1 → L2 → L4 → L3 → L5 | Chủ dự án |
| 05/12/2026 | Duyệt đánh giá mặc định tắt, bật trong Cài đặt | Chủ dự án |
| — | Báo cáo vi phạm không tự ẩn đánh giá; quản trị quyết | Đề xuất |

## Progress log
- 2026-12-05: tạo plan (draft).
- 2026-12-05: xong.
  - Revision 0016 (`stock_issues`, `stock_issue_items`, `stocktakes`, `stocktake_items`) và 0017 (`reviews.status`, `review_reports`). Chưa chạy trên DB thật `hyma`: đợi chủ dự án đồng ý.
  - Backend: `services/inventory.py` (`issue`, `stocktake`, nguồn mới trong `stock_movements`), `services/reviews.py` (mới), endpoint cuối `routes/admin.py`, `POST /api/reviews/{id}/report`, lọc `published` ở `api.reviews` và `serialize_product`, `admin_ops` xóa phiếu và báo cáo đi kèm.
  - Khác plan:
    - "Giữ đánh giá" là `POST /admin/reviews/{id}/keep`, đóng mọi báo cáo của đánh giá đó, thay cho `dismiss` từng báo cáo;
    - nút bật/tắt duyệt đặt ở trang Tất cả đánh giá, không ở Cài đặt;
    - thông báo duyệt/từ chối dựa trên cờ `simulated` của **đánh giá** (tài khoản demo Myy là khách mô phỏng nhưng đánh giá viết trên web là thật).
  - Frontend: `pages/admin/StockOps.tsx` (mới), phần đánh giá và biến động kho của `Operations.tsx`, nút và hộp báo cáo ở `pages/Detail.tsx`.
  - Kiểm chứng:
    - pytest 234 passed, 5 skipped (thêm `tests/test_admin_l1.py`, 7 test, gồm test revision trên DB cũ);
    - vitest 68/68; typecheck, oxlint, ruff sạch; build;
    - Playwright trên server cô lập 32/32 (desktop 1440 sáng, điện thoại 390 tối; không lỗi JS).
