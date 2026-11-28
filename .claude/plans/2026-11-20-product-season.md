---
title: Trường "mùa" thật cho sản phẩm
status: done
created: 2026-11-20
owner: người dùng (chủ đồ án)
related: []
---

# Kế hoạch: trường "mùa" thật cho sản phẩm (Xuân / Hạ / Thu / Đông / Quanh năm)

## Context

Trang chủ đã có khối "Bốn mùa của tủ đồ" ([frontend/src/pages/Home.tsx:154-194](../../frontend/src/pages/Home.tsx#L154-L194)), nhưng sản phẩm **chưa có trường mùa**: mỗi thẻ mùa đang mở một *danh mục* cố định (Xuân → Đầm & váy, Hạ → Áo & sơ mi, Thu → Quần, Đông → Áo khoác) và số đếm là số sản phẩm của danh mục đó. Báo cáo cũng ghi "khối này lọc theo danh mục". Mục tiêu: thêm cột `season` thật trong CSDL, gán mùa cho 259 sản phẩm trong database `nera`, cho quản trị viên chọn mùa, thêm bộ lọc «Mùa» ở trang Sản phẩm, thẻ mùa trên trang chủ đếm đúng số sản phẩm theo mùa, rồi cập nhật báo cáo vì lược đồ CSDL thay đổi.

Đây là thay đổi schema + API nên theo AGENTS.md §7 bắt buộc có plan được duyệt. Sau khi duyệt, bản plan này được chép vào `deadlineMyy/.claude/plans/2026-11-20-product-season.md` (`status: approved`, mục Decisions ghi ba quyết định dưới đây), rồi mới sửa code.

## Quyết định đã chốt (20/11/2026, người dùng)

1. **Một mùa cho mỗi sản phẩm, có thêm giá trị "Quanh năm"**: `Xuân | Hạ | Thu | Đông | Quanh năm`. Thẻ mùa chỉ đếm sản phẩm của đúng mùa đó; đồ quanh năm không tính vào thẻ nào, vẫn lọc riêng được.
2. **Gán bằng quy tắc theo tên/chất liệu, xuất CSV cho bạn duyệt trước**, bạn đồng ý mới ghi vào `nera`. Mùa không phải kết quả AI, thẻ vẫn ghi "không phải gợi ý AI".
3. **Báo cáo**: sửa chữ + bảng + vẽ lại ERD (Hình 3.3) + chụp lại Hình 3.13 và 4.11, lưu thành bản mới `…VER3.docx`, phần sửa tô đỏ; VER2 giữ nguyên.

## 1. CSDL và migration

- Model [app/models/__init__.py:56-77](../../app/models/__init__.py#L56-L77) `Product`: thêm `season: Mapped[str] = mapped_column(String(20), default='Quanh năm', server_default='Quanh năm', index=True)`.
- Revision mới `db_migrations/versions/20261120_0009_product_season.py` (`revision='0009'`, `down_revision='0008'`), idempotent theo mẫu [0008](../../db_migrations/versions/20261110_0008_facebook_login.py): kiểm tra cột bằng `sa.inspect`, `ALTER TABLE products ADD COLUMN season VARCHAR(20) NOT NULL DEFAULT 'Quanh năm'`, `CREATE INDEX IF NOT EXISTS ix_products_season`. `downgrade()` để `pass` như các revision khác. Migration **chỉ thêm cột**, không ghi giá trị mùa nào khác.
- DB mới (test, cài mới) được `create_all` tạo đủ cột rồi stamp head ([app/services/migrations.py:35-51](../../app/services/migrations.py#L35-L51)), không cần sửa.

## 2. Quy tắc gán mùa (dùng chung)

File mới `app/services/seasons.py`:
- `SEASONS = ('Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm')`, hằng `ALL_YEAR = 'Quanh năm'`.
- `guess_season(name, category, material) -> (season, rule)`: so khớp **theo ranh giới từ** (regex `\b`, chữ thường), luật đầu tiên khớp thắng:
  1. Chất liệu Linen, Chiffon → Hạ
  2. Hạ: kính mát, mũ lưỡi trai, dép, sandal, áo thun, short, quần lửng, maxi, trễ vai, bộ thể thao
  3. Thu: trench, blazer, bộ suit, áo denim, bomber, jeans, jegging, legging, quần dài, jogger
  4. Đông: áo len, áo nỉ, áo khoác (kể cả khoác lửng)
  5. Xuân: đầm hoa, đầm midi, đầm (khác), áo kiểu, áo sơ mi, jumpsuit, áo dáng dài
  6. Còn lại (đồng hồ, túi, ví, balo, thắt lưng, trang sức, tất, cà vạt, giày thường/cao gót/thể thao/bệt/công sở, đầm dạ hội…) → Quanh năm
  - Hai bẫy phải có test: "jumpsuit" không được khớp "suit"; "đầm dạ hội" không phải vải dạ mùa đông.
- Chạy thử (chỉ đọc) trên 257 sản phẩm đang bán: **Xuân ~31, Hạ ~61, Thu ~23, Đông ~12, Quanh năm ~130**. Đông ít vì catalog gần như không có đồ mùa đông; con số thật, không độn.
- Dùng ở: seed ([app/services/seed.py:41-45](../../app/services/seed.py#L41-L45)) và nhập dataset ([app/services/demo_data.py:~161](../../app/services/demo_data.py#L161)) để DB mới có mùa; tạo sản phẩm từ quản trị/CSV khi không gửi `season`.

## 3. API (chỉ thêm, tương thích ngược)

| Chỗ | Thay đổi |
| --- | --- |
| `serialize_product` [app/repositories/catalog.py:5-15](../../app/repositories/catalog.py#L5-L15) | thêm `'season'` vào danh sách key → mọi JSON sản phẩm có field `season` |
| `GET /api/products` [app/routes/api.py:65-90](../../app/routes/api.py#L65-L90) | tham số mới `season: str = ''`, lọc `Product.season == season` (cùng kiểu với `style`, `gender`) |
| `GET /api/storefront` [app/routes/storefront.py:9-19](../../app/routes/storefront.py#L9-L19) | thêm `'seasons': {mùa: số sản phẩm đang bán}` (group by, giống `styles`), đủ 5 khóa, mùa trống = 0 |
| `ProductIn` [app/schemas/__init__.py:112-126](../../app/schemas/__init__.py#L112-L126) | `season: Literal['Xuân','Hạ','Thu','Đông','Quanh năm'] \| None = None` |
| `POST /api/admin/products` [app/routes/admin.py:102-109](../../app/routes/admin.py#L102-L109) | thiếu `season` → `guess_season(...)` |
| `PUT /api/admin/products/{id}` [app/routes/admin.py:111-132](../../app/routes/admin.py#L111-L132) | thiếu `season` → giữ giá trị cũ (loại khỏi `model_dump` khi None) |
| Nhập CSV [app/services/catalog_import.py:14,34](../../app/services/catalog_import.py#L14) | cột tùy chọn `season` (thêm vào `COLUMNS`, `LABELS`); `csv_columns` ở [admin.py:478](../../app/routes/admin.py#L478) |
| Xuất sản phẩm CSV/Excel [app/services/analytics.py:62](../../app/services/analytics.py#L62), `scripts/export_catalog.py` | thêm cột Mùa |

**Không đổi** (để số liệu đánh giá chương 5 giữ nguyên): `fingerprint` CLIP ([app/ai/clip_encoder.py:92-94](../../app/ai/clip_encoder.py#L92-L94)) và văn bản TF-IDF ([app/ai/text_similarity.py:12](../../app/ai/text_similarity.py#L12)) không thêm `season` → embedding không bị đánh dấu cũ, CF/CLIP/Hybrid không đổi. Tìm kiếm ngữ nghĩa, giao diện JS cũ (`app/static/js`) cũng không đổi.

## 4. Script gán mùa cho `nera`

File mới `scripts/assign_seasons.py` (thêm vào bảng AGENTS.md §5 "script có tác dụng phụ"):
- Mặc định **chạy thử, không ghi DB**: đọc 259 sản phẩm (cả 2 sản phẩm ngừng bán: id 18, id 258 "abc"), ghi `data/seasons-2026-11-20.csv` với cột `id, name, category, material, active, season_hien_tai, season_de_xuat, quy_tac`, in tổng theo mùa.
- `--apply <csv>`: đọc lại CSV (bạn có thể đã sửa cột `season_de_xuat`), kiểm tra giá trị hợp lệ, chỉ `UPDATE` dòng có khác biệt, một transaction, in số dòng đã đổi. CSV giữ lại làm bản ghi; muốn quay lại thì chạy `--apply` với CSV toàn "Quanh năm".

## 5. Giao diện React

- [frontend/src/types.ts](../../frontend/src/types.ts): `Product.season: string`, `Storefront.seasons: Record<string, number>`; `SEASONS` dùng chung đặt trong `frontend/src/format.ts` (cạnh `colorHex`).
- **Trang chủ** `SeasonSection` ([Home.tsx:160-194](../../frontend/src/pages/Home.tsx#L160-L194)): bỏ ánh xạ `category`, nhận `summary.seasons`; link `/san-pham?season=Xuân`; dòng meta "`N thiết kế`" lấy từ số đếm thật; mùa có 0 sản phẩm thì ghi "Đang cập nhật" và link `/san-pham`; nhãn basis đổi thành "Theo mùa của sản phẩm · không phải gợi ý AI"; giữ ảnh, lời dẫn, đánh dấu "MÙA NÀY" theo tháng. Sửa comment đầu khối cho đúng.
- **Trang Sản phẩm** [Catalog.tsx](../../frontend/src/pages/Catalog.tsx): nhóm lọc mới «Mùa» (select: Tất cả mùa / 5 giá trị) đặt sau «Danh mục»; chip hiển thị "Mùa Xuân" / "Quanh năm"; `pageTitle` cho `?season=` ("Tủ đồ mùa xuân", "Mặc đẹp quanh năm").
- **Quản trị** [Admin.tsx:270-341](../../frontend/src/pages/admin/Admin.tsx#L270-L341): ô chọn «Mùa» trong `ProductForm` (mặc định `p?.season ?? 'Quanh năm'`); cột "Mùa" trong bảng sản phẩm ([Admin.tsx:373](../../frontend/src/pages/admin/Admin.tsx#L373)) và tìm theo mùa; gợi ý cột CSV ([Admin.tsx:1321](../../frontend/src/pages/admin/Admin.tsx#L1321)) thêm `season`.
- `npm run build` ghi lại `app/static/dist`.

## 6. Kiểm thử mới (pytest, DB tạm)

- `tests/test_migrations.py`: DB cũ có bảng `products` chưa có cột `season` (+ 1 dòng) → `upgrade_database` thêm cột, dòng cũ = "Quanh năm", chạy lại lần 2 không lỗi.
- Test mới cho `guess_season`: các tên mẫu mỗi mùa, jumpsuit ≠ suit, đầm dạ hội → Quanh năm, đồng hồ → Quanh năm.
- `tests/test_storefront.py`: tổng `seasons` = `total`; mỗi mùa, `seasons[m]` = `total` của `/api/products?season=m` và mọi item có `season == m`.
- `tests/test_api.py` (quản trị): tạo có `season` → lưu đúng; tạo không có → theo quy tắc; sửa không gửi `season` → giữ nguyên; giá trị lạ → 422; CSV có cột `season`.

## 7. Thứ tự làm (an toàn với `nera` và server :8010)

1. Chép plan vào `.claude/plans/` (approved). Chạy `pytest -q` lấy baseline hiện tại.
2. Migration + model + `seasons.py` + API + script + test → `pytest -q`, `ruff check .`.
3. Frontend + test → `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`.
4. **Ghi vào nera**: `alembic upgrade head` (chỉ thêm cột) → `alembic check` → chạy thử `assign_seasons.py` → **dừng, báo bạn tổng số + đường dẫn CSV để duyệt/sửa** → bạn đồng ý mới chạy `--apply`. (Server :8010 đang chạy code cũ vẫn hoạt động vì cột mới có giá trị mặc định; khởi động lại server sau bước này.)
5. Kiểm tra trình duyệt (mục Verification), chụp lại Hình 3.13, 4.11.
6. Docs: README (mô tả trang chủ, bộ lọc), `docs/design/ui-guidelines.md` (khối mùa), `docs/architecture/overview.md` nếu có liệt kê cột/migration, AGENTS.md §5, `.claude/plans/README.md`.
7. Báo cáo VER3 (mục 8). Plan → `done` kèm kết quả test.

## 8. Báo cáo `DC22V7N545_NguyenThiHaMy_BaoCaoLuanVanVER3.docx`

Tạo từ VER2 bằng cách giải nén/sửa XML (giữ nguyên các chỉnh sửa Word của bạn), VER2 không bị ghi đè; mọi chữ sửa tô **đỏ**:
- Đoạn mô tả giao diện (đoạn 788, §3.x): thay câu "mỗi thẻ mở trang danh mục phù hợp với mùa … Khối này lọc theo danh mục" bằng: mỗi thẻ lọc theo trường mùa của sản phẩm, số đếm là số thiết kế đang bán của mùa đó; mùa được gán theo quy tắc tên/chất liệu và quản trị viên sửa được; không phải gợi ý AI.
- FR-02 (đoạn 467): thêm "mùa" vào danh sách tiêu chí lọc.
- §3.2 (đoạn 680) và Bảng 3.2 dòng products (đoạn 693): thêm "mùa".
- §4.10.1 (đoạn 940) một ý: biểu mẫu sản phẩm có ô chọn mùa; UC-04 không cần đổi.
- Hình 3.3: thêm `season` vào bảng products trong [docs/uml/build_erd.py:35](../../docs/uml/build_erd.py#L35), sinh lại `NERA-ERD.mdj` + `render_erd.py` → `docs/uml/erd/CSDL01…png`, thay ảnh cùng tên media, giữ khung 15,5 × 20,3 cm.
- Hình 3.13 (trang danh mục có bộ lọc Mùa) và Hình 4.11 (biểu mẫu sản phẩm có ô Mùa): chụp từ server, Playwright (`X-Automation: 1`), 2x, cùng tên media; 4.11 đăng nhập admin chỉ xem rồi đăng xuất (tạo/xóa 1 dòng session).
- **Không** sửa đoạn 991 (127 đạt / 3 bỏ qua, ghi rõ ngày 11/11) và số liệu chương 5 (không bị ảnh hưởng).
- Kiểm tra: render các trang bằng Word COM (mở instance riêng, chỉ Quit instance tự tạo), số trang/mục lục không lệch.

## 9. Verification

- `pytest -q` (so với baseline bước 1), `ruff check .`, `alembic check`, `npm run typecheck && npm test && npm run lint && npm run build`.
- API khách (chỉ đọc): `/api/storefront` → `seasons` cộng lại = `total` (257); `/api/products?season=Hạ&limit=60` → `total` khớp thẻ Hạ.
- Trình duyệt (khách, `X-Automation`): trang chủ desktop 1440 px + điện thoại 390 px — 4 thẻ hiện số thật, bấm thẻ mở đúng bộ lọc; trang Sản phẩm: chọn «Mùa», chip, xóa lọc; quản trị: mở biểu mẫu, ô Mùa hiện đúng giá trị (không bấm Lưu).
- Báo cáo lại mọi dòng đã ghi vào `nera` (cột mới + số dòng cập nhật + session admin).

## 10. Rủi ro

| Rủi ro | Giảm thiểu |
| --- | --- |
| Gán sai mùa do khớp chuỗi | Khớp theo ranh giới từ + test bẫy; bạn duyệt CSV trước khi ghi |
| Server đang chạy với code mới trước khi DB có cột → lỗi truy vấn | Chạy migration trên `nera` trước khi khởi động lại server với code mới |
| Mùa Đông chỉ ~12 sản phẩm, trông lệch | Số thật của catalog; nêu rõ khi báo cáo, bạn có thể chỉnh trong CSV hoặc trang quản trị |
| Word đang mở VER2 | Chỉ đọc VER2, ghi ra tên mới VER3 |
| Hình chụp ghi dữ liệu thật | Khách + `X-Automation`; admin chỉ xem; báo lại dòng session |

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-11-20 | Một mùa mỗi sản phẩm, 5 giá trị Xuân/Hạ/Thu/Đông/Quanh năm | Người dùng |
| 2026-11-20 | Gán theo quy tắc tên/chất liệu, duyệt CSV trước khi ghi nera | Người dùng |
| 2026-11-20 | Báo cáo VER3: chữ + bảng + ERD + chụp lại Hình 3.13, 4.11, phần sửa tô đỏ | Người dùng |
| 2026-11-20 | Plan được duyệt qua plan mode | Người dùng |

## Progress log
- 2026-11-20: plan duyệt. Baseline `pytest -q`: 127 passed, 3 skipped (21 s).
- 2026-11-20: bước 2–3 xong. `pytest -q`: 133 passed, 3 skipped (thêm 6 test). `ruff check .` sạch. Frontend: typecheck sạch, `npm test` 8 file / 44 test đạt (chạy bằng PowerShell; từ Git Bash vitest lỗi môi trường ở mọi file), lint sạch, build xong. Ghi chú: `test_quiz_answers_give_a_preferences_list_not_a_history_one` lỗi khi chạy riêng nhóm file storefront+migrations+api theo thứ tự đó, kể cả khi bỏ hết test mới — phụ thuộc thứ tự có sẵn (history lấy 12 log mới nhất), theo thứ tự mặc định vẫn đạt.
- 2026-11-20: bước 4 phần 1: `alembic upgrade head` trên nera (0008 → 0009, cột season = 'Quanh năm' cho 259 dòng, index ix_products_season), `alembic check` sạch. Chạy thử script → `data/seasons-2026-11-20.csv`; đề xuất (đang bán): Xuân 31, Hạ 61, Thu 23, Đông 12, Quanh năm 130. Chờ người dùng duyệt CSV trước `--apply`.
- 2026-11-20: `--apply` bị bộ phân loại auto mode chặn (ghi DB thật cần người dùng đồng ý rõ ràng) — chưa ghi mùa vào nera. Làm trước các phần độc lập: ERD (build_erd.py thêm `season`, render lại, 1856×2428 như cũ); docs (README, ui-guidelines, AGENTS §5, plans README); báo cáo `DC22V7N545_NguyenThiHaMy_BaoCaoLuanVanVER3.docx` từ VER2 (đoạn 467, 680, 693, 788, 940 sửa chữ đỏ; image13.png = ERD mới). Word: VER2 và VER3 đều 106 trang, trang của 119 tiêu đề/chú thích không đổi. Word COM qua PowerShell lỗi TYPE_E_CANTLOADLIBRARY → dùng VBScript (cscript). Còn: --apply, chụp Hình 3.13 + 4.11, kiểm tra trình duyệt.
- 2026-11-20: người dùng đồng ý rõ ràng → `assign_seasons.py --apply data/seasons-2026-11-20.csv`: 128/259 dòng đổi; đang bán Xuân 31, Hạ 61, Thu 23, Đông 12, Quanh năm 130. Kiểm tra trên bản sao chỉ đọc của nera (SQLite tạm, server :8013, đã xóa sau đó; không ghi gì vào nera ngoài --apply): storefront `seasons` = tổng của `?season=`; trang chủ 1440 px và 390 px: 4 thẻ 31/61/23/12, không tràn chữ, bấm thẻ mở đúng bộ lọc; biểu mẫu quản trị hiện ô Mùa. Chụp lại Hình 3.13 (lọc Mùa Hạ, 2688×1508) và 4.11 (2000×1194), thay image23/image34 trong VER3; VER3 106 trang, trang tiêu đề/chú thích không đổi so với VER2. Cuối cùng: pytest 133 passed / 3 skipped, ruff sạch, alembic check sạch. status → done.
