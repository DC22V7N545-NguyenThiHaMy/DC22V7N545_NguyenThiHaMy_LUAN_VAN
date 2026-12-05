---
title: Phiếu nhập hàng (giá nhập, giá bán, ngày nhập, người nhập) và trang Thống kê bán hàng
status: done
created: 2026-12-01
owner: chủ dự án
related: [2026-12-01-admin-delete-and-users.md]
---

# Phiếu nhập hàng và trang Thống kê bán hàng

## 1. Business objective
Người bán quản lý được mỗi lần nhập hàng: nhập size nào, bao nhiêu, giá nhập, giá bán, ngày nhập, ai nhập.
Người bán cũng xem được thống kê theo khoảng ngày tự chọn, sản phẩm bán chạy và sản phẩm sắp hết.

## 2. Problem statement
- Sản phẩm chỉ có `price`/`original_price` và `ProductVariant.stock` ([app/models/__init__.py](../../app/models/__init__.py)).
- Tồn kho bị ghi đè trực tiếp trong form sửa (`edit_product`, [app/routes/admin.py](../../app/routes/admin.py)), nên không biết hàng vào lúc nào, ai nhập, giá nhập bao nhiêu.
- Hiện có sẵn:
  - "Bán chạy nhất" (top 10 theo doanh thu, chỉ 7/30/90 ngày) trong `shop_analytics`.
  - "Sắp hết hàng" (5 dòng, ngưỡng cố định 5) ở trang Tổng quan.
- Chưa có:
  - trang thống kê riêng chọn được khoảng ngày bất kỳ;
  - số liệu sắp hết dựa trên tốc độ bán.

## 3. User stories
- Là quản trị, tôi muốn lập phiếu nhập cho một sản phẩm (số lượng theo size, giá nhập, giá bán, ngày nhập) để tồn kho tăng và có lịch sử nhập.
- Là quản trị, tôi muốn xem ai nhập, nhập ngày nào, giá bao nhiêu, cho từng sản phẩm và cho toàn shop.
- Là quản trị, tôi muốn chọn từ ngày – đến ngày và xem doanh thu, số đơn, số lượng bán, giá vốn ước tính, sản phẩm bán chạy và sản phẩm sắp hết trong khoảng đó.

## 4. Acceptance criteria
- [ ] Lưu phiếu nhập 3 cái size M thì tồn của size M tăng đúng 3. Phiếu ghi người nhập là admin đang đăng nhập, không phải ID do client gửi.
- [ ] Phiếu có giá bán khác giá hiện tại thì giá sản phẩm đổi theo. Khách đã lưu sản phẩm nhận thông báo giảm giá hoặc có hàng lại như khi sửa sản phẩm.
- [ ] Gửi size không có trên sản phẩm, số lượng ≤ 0, giá âm hoặc ngày nhập trong tương lai thì trả 422/409, tồn kho không đổi.
- [ ] Tạo sản phẩm mới trong trang quản trị thì tự có phiếu "Nhập lần đầu" cho tồn ban đầu, người nhập là admin tạo.
- [ ] Sau migration, mỗi sản phẩm đang có tồn có đúng một phiếu "Tồn đầu kỳ (mô phỏng)". Tồn kho, giá và mọi bảng AI không đổi.
- [ ] `GET /api/admin/stats?start=&end=` trả về:
  - tổng quan: đơn, doanh thu, số lượng bán, giá vốn và lãi gộp ước tính, hàng nhập trong kỳ;
  - doanh thu theo ngày;
  - bán chạy (theo số lượng);
  - sắp hết.
  `start > end`, khoảng dài quá 366 ngày, hoặc ngày sai định dạng thì trả 422.
- [ ] Sắp hết = sản phẩm đang bán có tồn ≤ ngưỡng do người bán nhập (mặc định 5), kèm số đã bán trong kỳ và số ngày còn đủ bán ước tính.
- [ ] Tab Thống kê có ô chọn ngày, chạy được ở desktop và ~390 px, sáng và tối.

## 5. Functional requirements
- FR1: Bảng `stock_receipts` (phiếu) và `stock_receipt_items` (dòng theo size).
- FR2: `POST /api/admin/products/{id}/receipts`. Cộng tồn trong cùng transaction, ghi audit vùng `product`.
- FR3: `GET /api/admin/products/{id}/receipts` (lịch sử một sản phẩm) và `GET /api/admin/receipts?start=&end=` (toàn shop).
- FR4: `GET /api/admin/products` thêm `last_receipt: {received_at, by} | null` để bảng Sản phẩm hiện cột "Nhập gần nhất".
- FR5: `GET /api/admin/stats`. Giá vốn ước tính = số lượng bán × giá nhập bình quân gia quyền của sản phẩm. Sản phẩm chưa có giá nhập không tính vào lãi, và có đếm số sản phẩm như vậy.
- FR6: Giao diện:
  - Sản phẩm: icon "Nhập hàng" ở mỗi dòng mở form phiếu kèm lịch sử nhập; tab "Phiếu nhập" xem toàn shop.
  - Mục mới "Thống kê" (`/quan-tri/thong-ke`).

## 6. Non-functional requirements
- Bảo mật:
  - router admin có sẵn `admin_user`;
  - người nhập lấy từ session;
  - validate bằng Pydantic;
  - CSRF giữ nguyên.
- Hiệu năng: thống kê gộp bằng truy vấn GROUP BY, không lặp N+1 qua đơn.
- Dữ liệu mô phỏng:
  - phiếu tồn đầu kỳ có `simulated = true` và nhãn "mô phỏng";
  - thống kê báo khi kỳ có đơn mô phỏng.
- Chuỗi hiển thị tiếng Việt, icon-only cho nút thao tác trong bảng như các tab khác.

## 7. Architecture impact
- models: thêm 2 bảng.
- services:
  - `app/services/inventory.py` (mới): lập phiếu, phiếu đầu kỳ, lịch sử;
  - `app/services/analytics.py`: thêm `sales_stats(db, start, end, low)`.
- routes: `admin.py` thêm endpoint mỏng.
- Không đụng `app/ai/`, interactions hay đánh giá. Số liệu run #30 không đổi.

## 8. Data flow
```text
Products.tsx (form Nhập hàng) → POST /api/admin/products/{id}/receipts → services.inventory.receive → StockReceipt(+Items), ProductVariant.stock += q
Statistics.tsx → GET /api/admin/stats?start&end&low → services.analytics.sales_stats → Order/OrderItem/ProductVariant/StockReceipt
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Bảng | `stock_receipts`: id, product_id → products, received_at (ngày nhập), created_by → users (SET NULL), created_by_name (giữ tên khi tài khoản bị xóa), cost_price int null (giá nhập/sp), sale_price int (giá bán), note, simulated, created_at | Thêm mới |
| Bảng | `stock_receipt_items`: id, receipt_id → stock_receipts (CASCADE), variant_id → product_variants, size, quantity > 0 | Thêm mới |
| Migration | `0014_stock_receipts`: tạo bảng nếu chưa có; nếu bảng phiếu trống thì tạo phiếu "Tồn đầu kỳ (mô phỏng)" cho mỗi sản phẩm có tồn > 0 (ngày = `products.created_at`, người nhập = admin đầu tiên, giá nhập ≈ 50% giá bán làm tròn nghìn, giá bán = giá hiện tại; dòng = các size không ẩn có tồn > 0) | Idempotent; không đổi tồn |
| Endpoint | `POST /api/admin/products/{id}/receipts` body `{received_at?: date, cost_price?: int≥0, sale_price: int>0, note?: str≤300, items: [{size, quantity 1–10000}] 1–20}` → 201 phiếu; 404 sản phẩm không có hoặc ngừng bán; 409 size không có | Mới |
| Endpoint | `GET /api/admin/products/{id}/receipts`, `GET /api/admin/receipts?start&end` | Mới |
| Endpoint | `GET /api/admin/stats?start=YYYY-MM-DD&end=YYYY-MM-DD&low=5&limit=20` | Mới |
| Field | `GET /api/admin/products` thêm `last_receipt` | Chỉ thêm field |
| Hành vi | `POST /api/admin/products` tự tạo phiếu "Nhập lần đầu"; `ProductIn` thêm `cost_price` tùy chọn | Client cũ không gửi vẫn chạy |
| Hành vi | `purge_product` xóa luôn phiếu của sản phẩm (chỉ áp dụng cho sản phẩm chưa có đơn, theo quy tắc hiện có) | |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| app/models/__init__.py | Sửa | StockReceipt, StockReceiptItem |
| db_migrations/versions/20261201_0014_stock_receipts.py | Tạo | bảng + phiếu đầu kỳ |
| app/services/inventory.py | Tạo | receive, opening receipts, history, last_receipts |
| app/services/analytics.py | Sửa | sales_stats |
| app/services/admin_ops.py | Sửa | purge xóa phiếu |
| app/services/seed.py | Sửa | phiếu đầu kỳ cho DB mới, đặt sau mọi bước dùng random nên dữ liệu seed không đổi |
| app/schemas/__init__.py | Sửa | ReceiptIn, ReceiptItemIn, ProductIn.cost_price |
| app/routes/admin.py | Sửa | endpoint |
| frontend/src/pages/admin/Products.tsx, Statistics.tsx (mới), Admin.tsx, adminUi.tsx, types.ts, icons.tsx | Sửa/Tạo | giao diện |
| app/static/css/admin.css (+ build_fresh_css) | Sửa | style form/ô ngày |
| tests/test_stock_and_stats.py | Tạo | test |
| docs/architecture/overview.md, README.md | Sửa | endpoint, bảng |

## 11. Implementation steps
1. Model, migration, `alembic check` — kiểm chứng: `alembic upgrade head` trên một bản sao SQLite tạm, rồi đếm phiếu đầu kỳ.
2. Service, schema, endpoint, test pytest.
3. Giao diện: form Nhập hàng, tab Phiếu nhập, mục Thống kê. Chạy `npm run typecheck`, `npm test`, `npm run build`.
4. Chạy migration trên `hyma` khi khởi động lại server 8010 (`upgrade_database` tự chạy). Đây là bước ghi DB thật, đã nêu trong plan này.
5. Kiểm tra trình duyệt trên server cô lập 8012 (desktop + 390 px), cập nhật docs.

## 12. Testing strategy
- pytest `tests/test_stock_and_stats.py`:
  - nhập hàng cộng tồn, người nhập lấy từ session;
  - size sai hoặc số lượng sai thì 422/409 và tồn không đổi;
  - đổi giá bán qua phiếu;
  - tạo sản phẩm có phiếu lần đầu;
  - stats: khoảng ngày hợp lệ/sai, bán chạy xếp theo số lượng, sắp hết theo ngưỡng, giá vốn ước tính;
  - purge xóa phiếu;
  - không phải admin thì 403.
- Toàn bộ `pytest -q`, vitest, typecheck, lint.
- UI: Playwright trên server cô lập.

## 13. Risks and dependencies
- Form sửa sản phẩm vẫn đặt tồn trực tiếp (dùng để chỉnh sai lệch kiểm kê), nên tồn có thể lệch với tổng phiếu nhập. Chấp nhận: phiếu là lịch sử nhập, không phải sổ kho kép.
- Giá nhập của phiếu đầu kỳ là **ước tính mô phỏng** (50% giá bán), nên lãi gộp trên dữ liệu cũ chỉ mang tính minh họa. Giao diện ghi rõ.
- Chưa có sửa/xóa phiếu: nhập sai thì lập phiếu điều chỉnh hoặc sửa tồn trong form sản phẩm. Có thể bổ sung sau.

## Decisions
- 2026-12-01 (chủ dự án): làm dạng **phiếu nhập hàng**; **tạo phiếu tồn đầu kỳ** cho 404 sản phẩm hiện có; thống kê theo yêu cầu = **khoảng ngày tùy chọn** (không nhóm tuần/tháng, không lọc danh mục, không xuất Excel riêng).
- 2026-12-01 (khi triển khai):
  - Phiếu có `created_by_name` để vẫn hiện tên người nhập khi tài khoản đó bị xóa (`delete_user` đặt `created_by` = NULL).
  - Nhập CSV cũng ghi phiếu "Nhập lần đầu" như form tạo sản phẩm.
  - Ngày nhập trong quá khứ lưu lúc 05:00 UTC (12:00 giờ Việt Nam) để ngày hiển thị không lệch; ngày hôm nay lưu thời điểm thật.
  - Thống kê dùng ngày UTC như trang Tổng quan.
  - Bảng Sản phẩm cho cột Danh mục/Mùa/Biến thể/Nhập gần nhất xuống dòng trên desktop để vừa màn 1440 px.

## Kết quả (01/12/2026)
- pytest: 171 passed, 5 skipped (gồm 7 test mới trong `tests/test_stock_and_stats.py`); ruff sạch.
- Frontend: typecheck, oxlint, vitest 44/44, build.
- Migration 0014:
  - Bản sao SQLite: chạy 2 lần, `alembic check` sạch, tồn kho không đổi.
  - Dry-run trên PostgreSQL `hyma` trong transaction rồi rollback: 405 phiếu, 23.590 sản phẩm, tồn kho và giá không đổi.
  - Áp dụng thật khi khởi động lại server 8010.
- Trình duyệt (server cô lập 8012, 1440 px sáng + 390 px tối):
  - lập phiếu thì tồn tăng đúng, cột "Nhập gần nhất" cập nhật;
  - tab Phiếu nhập hiện phiếu mới;
  - Thống kê đổi ngưỡng được, khoảng ngày ngược bị chặn;
  - không lỗi console, không tràn ngang.
