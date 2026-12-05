---
title: Trang Tổng quan quản trị nhiều dạng biểu đồ + ghi từ khóa tìm kiếm
status: done
created: 2026-12-03
owner: chủ dự án
related: [2026-12-02-admin-redesign.md, 2026-12-02-frontend-libraries.md]
---

# Trang Tổng quan quản trị nhiều dạng biểu đồ + ghi từ khóa tìm kiếm

## 1. Business objective
Trang `/quan-tri` (Tổng quan) trông chuyên nghiệp hơn, đọc được xu hướng trong một màn hình. Chủ dự án gửi hai ảnh mẫu
ngày 03/12/2026 và chốt: lấy **các dạng biểu đồ** của mẫu 1 (ô số liệu có biểu đồ nhỏ, đường, cột + đường, cột theo tháng,
vòng tròn, thanh xếp hạng từ khóa), lấy **tông chanh + đen** của mẫu 2 (biểu đồ vùng chanh, thẻ sản phẩm bán chạy có ảnh,
bảng đơn gần đây có nhãn trạng thái). Thêm hai mục mới: **Từ khóa tìm kiếm nhiều** (cần lưu từ khóa) và **Sản phẩm được
xem nhiều**.

## 2. Problem statement
- [Dashboard.tsx](../../frontend/src/pages/admin/Dashboard.tsx) hiện có: 5 ô số liệu chỉ có con số (`StatTiles`), một
  biểu đồ cột doanh thu theo ngày (`ColumnChart`), khung "Cần xử lý" và "Hoạt động gần đây", các tab Tồn kho / Bán hàng / Hệ gợi ý.
- Chưa có: % so với kỳ trước, biểu đồ nhỏ trong ô số liệu, biểu đồ đường/vùng có chú giải khi rê chuột, biểu đồ vòng
  tròn, doanh thu theo tháng / theo danh mục, thẻ sản phẩm bán chạy có ảnh.
- `GET /api/admin/dashboard` ([admin.py:26](../../app/routes/admin.py#L26)) không trả chuỗi số liệu theo ngày cho
  lượt xem, đơn, khách mới; không có so sánh kỳ trước.
- **Website không lưu câu tìm kiếm.** `GET /api/products?q=` ([api.py:68](../../app/routes/api.py#L68)) chỉ trả kết quả.
  Không thể ghi ở đây vì: carousel trang chủ ([HeroCarousel.tsx:53](../../frontend/src/components/HeroCarousel.tsx#L53)),
  ô tìm nhanh ở header ([Layout.tsx:193](../../frontend/src/components/Layout.tsx#L193)) và trang So sánh tự gọi
  `?q=`; ô tìm ở trang sản phẩm tìm ngay khi gõ ([Catalog.tsx:129](../../frontend/src/pages/Catalog.tsx#L129), "v",
  "va", "vay"…). Ghi mọi lượt gọi sẽ ra số sai.

## 3. User stories
- Là quản trị viên, tôi muốn thấy 6 chỉ số chính kèm % so với kỳ trước và xu hướng nhỏ, để biết ngay hôm nay tốt hay xấu.
- Là quản trị viên, tôi muốn xem doanh thu, đơn hàng, tương tác theo ngày và doanh thu theo tháng / danh mục bằng biểu đồ.
- Là quản trị viên, tôi muốn biết khách tìm từ khóa nào nhiều nhất và từ khóa nào **không ra kết quả**, để bổ sung hàng.
- Là quản trị viên, tôi muốn biết sản phẩm nào được xem nhiều nhất trong kỳ.
- Là khách, tôi muốn việc tìm kiếm của mình không gắn với danh tính khi được thống kê.

## 4. Acceptance criteria
- [ ] Given quản trị viên mở `/quan-tri` When trang tải xong Then thấy 6 ô số liệu (biểu tượng, số, ↑/↓ % so với kỳ trước
      cùng độ dài, biểu đồ nhỏ theo ngày) và bộ chọn kỳ 7 / 30 / 90 ngày (mặc định 30) áp cho mọi biểu đồ của khối mới.
- [ ] Given kỳ đã chọn Then có: biểu đồ vùng doanh thu + đơn hàng có chú giải khi rê chuột; thẻ "Bán chạy nhất" có ảnh, tên,
      giá, số đã bán, tồn kho; cột + đường "Tương tác theo ngày" (cột lượt xem, đường người mua); cột "Doanh thu theo
      tháng" (6 tháng gần nhất); vòng tròn "Doanh thu theo danh mục" (5 danh mục lớn nhất + "Khác"); thanh xếp hạng
      "Từ khóa tìm kiếm nhiều" (8 từ khóa); thanh xếp hạng "Sản phẩm được xem nhiều" (8 sản phẩm, có ảnh nhỏ); bảng
      "Đơn hàng gần đây" có nhãn trạng thái màu như trang Đơn hàng.
- [ ] Given khách gõ "vay" ở trang sản phẩm, dừng ≥ 1,5 giây và kết quả đã hiện Then ghi **một** lượt tìm "vay"; các chữ gõ
      dở ("v", "va") không được ghi. Tải lại trang hoặc lật trang 2 không ghi thêm. Cùng khách tìm lại "vay" trong 30
      phút không ghi thêm.
- [ ] Given carousel trang chủ, ô tìm nhanh ở header, trang So sánh, trợ lý mua sắm gọi tìm kiếm Then không ghi lượt tìm.
- [ ] Given trình duyệt tự khai báo tự động (`X-Automation: 1`) Then không ghi (như lượt xem).
- [ ] "Váy", "vay", "  VÁY " gom chung một từ khóa trên bảng xếp hạng (bỏ dấu, bỏ hoa, gộp khoảng trắng), hiển thị dạng
      gõ nhiều nhất. Từ khóa có tỷ lệ không ra kết quả > 0 có đánh dấu "không có kết quả".
- [ ] Chưa có lượt tìm nào Then mục từ khóa hiện trạng thái trống có câu giải thích, không vẽ biểu đồ rỗng.
- [ ] Người không phải quản trị gọi `GET /api/admin/overview` → 401/403 như các route admin khác.
- [ ] Số liệu mô phỏng vẫn gắn nhãn "Dữ liệu thử nghiệm"; số liệu tính từ tài khoản mô phỏng có ghi chú.
- [ ] Màu: chanh `#c6f432` + mực `#111` + thang xám; không xanh dương, không mỗi ô một màu. Chữ đạt AA ở cả sáng và tối.

## 5. Functional requirements
- FR1 **Bảng `search_logs`**: `id`, `query` (chuỗi đã gọn khoảng trắng, ≤ 80 ký tự), `query_key` (bỏ dấu, chữ thường; để
  gom), `mode` (`keyword` | `ai`), `results` (số kết quả trang 1 trả về), `visitor_hash` (16 ký tự đầu SHA-256 của id
  khách hoặc id người dùng, chỉ để chống ghi trùng; **không lưu `user_id`**), `simulated` (bool), `created_at` (UTC).
  Chỉ mục trên `created_at`, `query_key`.
- FR2 **`POST /api/search-log`** body `{q: str 2–80, mode: 'keyword'|'ai', results: int ≥ 0, visitor: str ≤ 36}` →
  `204`. Dùng `optional_user`; bỏ qua khi `X-Automation: 1`; bỏ qua nếu cùng `visitor_hash` + `query_key` + `mode` trong
  30 phút; giới hạn tốc độ như `ai_throttle`. CSRF same-origin có sẵn áp dụng. Không trả dữ liệu.
- FR3 **Ghi ở trình duyệt**: chỉ trang `/san-pham` ([Catalog.tsx](../../frontend/src/pages/Catalog.tsx)), khi có `q`,
  trang 1, kết quả đã tải, và `q` giữ nguyên ≥ 1,5 giây; mỗi cặp (q, mode) một lần mỗi lần tải trang. Gửi lỗi thì bỏ qua
  im lặng (không làm phiền khách).
- FR4 **`GET /api/admin/overview?days=7|30|90`** (endpoint mới, admin). Trả:
  - `kpis`: `revenue`, `orders`, `new_users`, `views`, `conversion`, `recommendation_revenue`; mỗi mục
    `{value, previous, series: number[days]}` (kỳ trước = `days` ngày liền trước).
  - `daily`: `[{date, revenue, orders, views, favorites, carts, purchases, buyers}]` đủ `days` ngày (ngày trống = 0),
    theo ngày giờ Việt Nam (`local_date`, plan 2026-12-02-report-days-in-vietnam-time).
  - `monthly_revenue`: 6 tháng gần nhất `[{month: 'YYYY-MM', total}]`.
  - `revenue_by_category`: 5 danh mục lớn nhất + `Khác`, `[{name, total}]`, từ `order_items` × `products.category`.
  - `best_seller`: sản phẩm bán nhiều nhất kỳ `{id, name, thumbnail, price, sold, stock}` hoặc `null`.
  - `most_viewed`: 8 sản phẩm `[{id, name, thumbnail, views}]` (tương tác `view`).
  - `top_searches`: 8 từ khóa `[{query, count, zero_share}]`, `searches` (tổng lượt), `zero_results` (lượt không ra).
  - `simulated`: có dữ liệu mô phỏng trong kỳ hay không.
  Đơn hủy không tính doanh thu (như `/admin/dashboard`). `GET /api/admin/dashboard` **giữ nguyên**.
- FR5 **Giao diện** (Recharts, đã có): `KpiTile` (biểu tượng trong ô chanh nhạt, số, ↑/↓ %, đường nhỏ), `TrendArea`,
  `ComboChart` (cột + đường, hai trục), `MonthColumns`, `Donut` (+ chú thích %), `RankBars` (thanh ngang, số bên phải),
  `ProductSpotlight`, bảng đơn gần đây dùng lại nhãn trạng thái sẵn có. Tất cả trong `adminUi.tsx` (hoặc file
  `adminCharts.tsx` mới nếu `adminUi.tsx` quá dài).
- FR6 **Bố cục** (desktop ≥ 1200 px): hàng 6 ô số liệu → [biểu đồ vùng rộng | thẻ bán chạy] → [tương tác theo ngày | doanh
  thu theo tháng | vòng tròn danh mục | từ khóa] → [sản phẩm xem nhiều | đơn gần đây] → "Cần xử lý" + "Hoạt động gần đây"
  → các tab chi tiết hiện có (giữ). 768–1199 px: 2 cột; < 768 px: 1 cột, ô số liệu cuộn ngang 2 cột.
- FR7 **Quyền riêng tư**: thêm một dòng vào trang Quyền riêng tư (mục "Dữ liệu HỲ.MA lưu"): từ khóa bạn tìm ở trang sản
  phẩm được lưu ẩn danh để thống kê từ khóa phổ biến.

## 6. Non-functional requirements
- Bảo mật: endpoint ghi không nhận `user_id` từ client; `visitor` chỉ dùng để băm; giới hạn độ dài; CSRF giữ nguyên;
  admin route có `admin_user`.
- Hiệu năng: `/admin/overview` ≤ ~300 ms trên dữ liệu hiện tại (≈ 44 nghìn tương tác): gom theo ngày bằng một truy vấn mỗi
  bảng, không truy vấn trong vòng lặp. Đo trước/sau.
- Giao diện: tiếng Việt, 390–1920 px, `prefers-reduced-motion` (tắt hiệu ứng vẽ biểu đồ), chữ ≥ 11 px, AA sáng/tối;
  biểu đồ có `aria-label` tóm tắt (như `ColumnChart` hiện có). Đọc skill `dataviz` trước khi viết biểu đồ.
- Dữ liệu mô phỏng giữ nhãn; số % so kỳ trước hiển thị "—" khi kỳ trước bằng 0.
- PostgreSQL + SQLite đều chạy (không dùng hàm chỉ một bên có).

## 7. Architecture impact
- models: thêm `SearchLog`. services: `app/services/search_log.py` (chuẩn hóa, chống trùng, ghi, top từ khóa);
  `app/services/overview.py` (tính số liệu overview) để route mỏng. routes: `api.py` thêm POST, `admin.py` thêm GET.
- Không vi phạm phân lớp (services không import routes). Không thêm dependency.

## 8. Data flow
```text
Catalog.tsx (q ổn định 1,5 s) → POST /api/search-log → services.search_log.record → search_logs
Dashboard.tsx → GET /api/admin/overview?days= → services.overview → orders, order_items, interactions, users, products, search_logs
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint mới | `POST /api/search-log` → 204; 422 khi sai dữ liệu; 429 khi quá nhanh | Có (thêm mới) |
| Endpoint mới | `GET /api/admin/overview?days=7\|30\|90` → 200 JSON như FR4; 422 khi `days` khác | Có (thêm mới) |
| Bảng mới | `search_logs` (FR1) — model trong `app/models/__init__.py` + revision Alembic `0015` idempotent (`IF NOT EXISTS`) | Có; không đụng bảng cũ |
| Không đổi | `GET /api/admin/dashboard`, `GET /api/products` | — |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/models/__init__.py` | Sửa | model `SearchLog` |
| `db_migrations/versions/20261203_0015_search_logs.py` | Tạo | bảng + chỉ mục, idempotent |
| `app/schemas/__init__.py` | Sửa | `SearchLogIn` |
| `app/services/search_log.py` | Tạo | chuẩn hóa, băm khách, chống trùng 30 phút, top từ khóa |
| `app/services/overview.py` | Tạo | số liệu FR4 |
| `app/routes/api.py` | Sửa | `POST /search-log` |
| `app/routes/admin.py` | Sửa | `GET /overview` |
| `tests/test_admin_overview.py` | Tạo | test FR2, FR4, quyền |
| `frontend/src/types.ts` | Sửa | `Overview` |
| `frontend/src/pages/Catalog.tsx` | Sửa | ghi lượt tìm (FR3) |
| `frontend/src/pages/admin/Dashboard.tsx` | Sửa | bố cục mới (FR6) |
| `frontend/src/pages/admin/adminUi.tsx` hoặc `adminCharts.tsx` | Sửa/Tạo | các biểu đồ (FR5) |
| `frontend/src/pages/Journal.tsx` | Sửa | dòng quyền riêng tư (FR7) |
| `frontend/src/test/*.test.tsx` | Tạo | test biểu đồ / ô số liệu / ghi lượt tìm |
| `app/static/css/editorial.css` | Sửa | lớp cuối "Admin overview charts" trong `body.route-admin` |
| `app/static/dist/` | Build | `npm run build` |
| `docs/architecture/overview.md`, `README.md`, `docs/design/ui-guidelines.md` | Sửa | endpoint, bảng, giao diện |

## 11. Implementation steps
1. Model + migration 0015; `alembic upgrade head` trên DB test tạm và `alembic check` — kiểm chứng: pytest xanh, bảng tạo được hai lần không lỗi.
2. `services/search_log.py` + `POST /api/search-log` + test (ghi, chống trùng, tự động, sai dữ liệu, không lưu user id).
3. `services/overview.py` + `GET /api/admin/overview` + test (cấu trúc, đủ ngày, đơn hủy không tính, kỳ trước, quyền).
4. Ghi lượt tìm ở `Catalog.tsx` + vitest (gõ dở không ghi, ổn định 1,5 s ghi một lần).
5. Biểu đồ + bố cục `Dashboard.tsx` + CSS; đọc skill `dataviz` trước.
6. Build, typecheck, lint, vitest; pytest đủ; kiểm tra trình duyệt trên **server cô lập 8012** (desktop 1440, tablet 900,
   điện thoại 390; sáng + tối; dò tương phản như 02/12) — trang quản trị cần đăng nhập nên không dùng 8010.
7. `site_checks.py` / `e2e_flows.py` vẫn đạt; cập nhật docs; đổi status `done`.
8. **Riêng, cần chủ dự án đồng ý trước:** chạy `alembic upgrade head` trên database `hyma` thật (tạo bảng rỗng). App tự
   chạy `upgrade_database()` khi khởi động lại nên bước này xảy ra khi restart server 8010.

## 12. Testing strategy
- pytest: `tests/test_admin_overview.py` mới; chạy toàn bộ `pytest -q` (mốc hiện tại 210 passed / 5 skipped).
- vitest cho component mới và logic ghi lượt tìm; `npm run typecheck`, `npm run lint`.
- Trình duyệt: script Playwright tạm trong scratchpad trên server cô lập; `site_checks.py` + `e2e_flows.py` (`RUN_E2E=1`).

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Bảng từ khóa rỗng lúc đầu (chưa ai tìm) | Mục "Từ khóa tìm kiếm nhiều" trống trên ảnh luận văn | Xem câu hỏi mở Q1 |
| Lưu từ khóa là dữ liệu cá nhân | Quyền riêng tư | Không lưu user id, chỉ băm khách để chống trùng; thêm dòng ở trang Quyền riêng tư |
| Ghi trùng / ghi chữ gõ dở | Số liệu sai | Chờ ổn định 1,5 s + chống trùng 30 phút ở máy chủ |
| Truy vấn chậm khi kỳ 90 ngày | Trang tải chậm | Gom bằng SQL theo ngày; đo; nếu cần, cache 60 s |
| Nhiều biểu đồ làm trang rối | Mất vẻ chuyên nghiệp | Một màu nhấn (chanh), thang xám, khoảng trắng đều; biểu đồ vùng là lớn nhất |
| Lượt xem chỉ tính khách đã đăng nhập + mô phỏng (bảng `interactions` cần `user_id`) | Thấp hơn thực tế | Ghi chú dưới ô "Lượt xem" |
| Ảnh luận văn Hình 4.9–4.17 và mô tả CSDL mục 3.2 | Lệch với bản mới | Cập nhật VER8 sau khi xong (bảng `search_logs`, ảnh Tổng quan) |

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới: 217 passed, 5 skipped (03/12/2026)
- [x] vitest 54/54, typecheck, oxlint, ruff sạch; build xong
- [x] Kiểm tra trình duyệt 1440 sáng/tối, 900, 390 trên server cô lập: không tràn ngang, không lỗi console; màu chữ mới đạt AA (thấp nhất 5,17:1)
- [x] Docs/README cập nhật (README, AGENTS.md §5, docs/architecture/overview.md, docs/design/ui-guidelines.md; hook hỏi trước `simulate_searches.py --apply`)
- [ ] Review (`/change-review`): chưa chạy

## Câu hỏi mở (cần chủ dự án chốt)
- **Q1. Dữ liệu từ khóa ban đầu.** (a) Để trống, chỉ đếm lượt tìm thật từ nay (trung thực, nhưng mục từ khóa trống một thời
  gian). (b) Thêm script `scripts/simulate_searches.py` tạo lượt tìm **mô phỏng** cho các khách mô phỏng (từ tên/danh mục
  các sản phẩm họ đã xem), cờ `simulated=True`, có nhãn "mô phỏng" trên biểu đồ, như tương tác và đơn hàng hiện nay; script
  ghi database nên chạy riêng khi được đồng ý. **Đề xuất: (b)**, vì toàn bộ số liệu cửa hàng hiện là mô phỏng có nhãn.
- **Q2. Kỳ mặc định** 30 ngày, chọn 7 / 30 / 90. Đồng ý?

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-12-03 | Lấy dạng biểu đồ của mẫu 1, tông chanh + đen của mẫu 2 (không mỗi ô một màu) | chủ dự án |
| 2026-12-03 | Thêm bảng lưu từ khóa tìm kiếm; làm cả "Từ khóa tìm kiếm nhiều" và "Sản phẩm được xem nhiều" | chủ dự án |
| 2026-12-03 | Duyệt plan. Q1 = (b): script lượt tìm mô phỏng có nhãn, chạy riêng khi được đồng ý. Q2: mặc định 30 ngày, chọn 7 / 30 / 90 | chủ dự án |

## Progress log
- 2026-12-03: tạo plan (draft).
- 2026-12-03: chủ dự án duyệt; bắt đầu triển khai.
- 2026-12-03: xong bước 1–7. pytest 217 passed / 5 skipped; `RUN_E2E=1 pytest tests/test_browser_e2e.py` 2 passed; vitest 54/54
  (thêm `searchLog.test.tsx`); typecheck, oxlint, ruff sạch; build xong. Kiểm tra trình duyệt trên server cô lập 8012 với đơn
  hàng tạm và lượt tìm mô phỏng chỉ ghi vào DB cô lập. Sửa sau khi xem ảnh: bảng "Đơn hàng gần đây" bỏ cột Khách hàng, ngày
  đặt nằm dưới mã đơn (hết bị cắt cột ở 1440). Chưa làm: bước 8 (migration 0015 trên `hyma` khi restart 8010) và
  `simulate_searches.py --apply` trên `hyma`, chờ chủ dự án đồng ý.
