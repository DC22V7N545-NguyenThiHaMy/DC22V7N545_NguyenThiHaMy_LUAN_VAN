---
title: Cấu trúc thư mục chuẩn — backend/ và frontend/ tách đôi, chia lớp gọn bên trong
status: done
created: 2026-12-17
owner: chủ dự án
related: [2026-12-02-frontend-libraries.md, 2026-11-02-postgresql-migration.md]
---

# Cấu trúc thư mục chuẩn — backend/ và frontend/ tách đôi

## 1. Business objective

Mã nguồn sẽ nộp về trường cùng luận văn. Người chấm mở thư mục gốc phải thấy ngay hai phần:
- `backend/`: toàn bộ phần Python, gồm FastAPI, AI, migration, script và test;
- `frontend/`: React.

Bên trong mỗi phần, mỗi lớp nằm đúng một chỗ, khớp với Phụ lục B.1 và Bảng 4.2 của luận văn.

Cấu trúc theo mẫu full-stack chính thức của FastAPI (`backend/app/` đặt cạnh `frontend/`). Gói Python giữ tên `app` như tài liệu FastAPI. Các tên `routes`, `services`, `repositories` cũng giữ nguyên vì luận văn và các sơ đồ đã dùng.

**Phạm vi:** chỉ sắp xếp lại. Không đổi hành vi, không đổi contract API, không đổi schema DB, không đổi giao diện.

## 2. Problem statement (rà soát 17/12/2026, nhánh `feature/home-dress-window` @ b7f0508)

**Gốc repo**
- Gốc repo trộn mã Python (`app/`, `scripts/`, `tests/`, `db_migrations/`, `alembic.ini`, `requirements*.txt`, `Dockerfile`) với `frontend/`, `mobile/`, `docs/`.
- Không có thư mục `backend/` đứng song song với `frontend/`.

**Backend `app/`**
- `routes/admin.py` có 1.625 dòng, 125 endpoint, thuộc 50 nhóm đường dẫn.
- `routes/api.py` có 1.012 dòng, 68 endpoint, thuộc 33 nhóm.
- `routes/storefront.py` (34 dòng) thật ra là API `/api/storefront` và `/api/journal`. 27 route trang lại nằm trong `main.py`.
- Route gọi DB trực tiếp 279 lần (`db.execute/scalar/scalars/get/add/delete/commit`): admin 162, api 77, auth 32, storefront 8. Trong đó 133 lần là `add`/`commit`.
- Có 206 import đặt trong hàm: admin 132, api 71, storefront 2, auth 1.
- `repositories/` chỉ có 3 tệp, 147 dòng (`catalog.py` 113, `interactions.py` 21, `orders.py` 13). Luận văn lại mô tả đây là "lớp truy vấn dữ liệu".
- `models/__init__.py` 665 dòng cho 50 bảng; `schemas/__init__.py` 834 dòng cho 71 lớp.
- `services/` có 56 module xếp phẳng (6.914 dòng), hạ tầng nằm lẫn với nghiệp vụ. Hạ tầng gồm: `migrations`, `seed`, `demo_data`, `render_catalog`, `render_looks`, `local_time`, `mailer`, `xlsx`, `integrations`.
- `order_status.py` (quy tắc nghiệp vụ) nằm ở gốc `app/`, cạnh `config.py` và `database.py`.

**Frontend `frontend/src/`**
- Gốc `src/` có 24 tệp `.ts/.tsx` và 3 tệp JSON nằm phẳng: tiện ích, hằng số nghiệp vụ, tệp gọi API, dữ liệu ảnh.
- `pages/admin/` lẫn tệp không phải trang: `adminUi.tsx` (1.025 dòng, 29 trang dùng), `adminCharts.tsx`, `adminKpis.ts`, `hooks.ts`, `segments.ts`.
- `hooks/transition.ts` không phải hook.
- CSS giao diện (20.834 dòng) nằm ở `app/static/css` (xem D5).

**Đã đúng, phải giữ**
- Phụ thuộc một chiều: `tests/test_architecture.py` kiểm tra lớp dưới không import `routes`.
- 176 khai báo nhóm quyền trên các route `/api/admin/*`, theo 10 nhóm ở `app/services/admin_permissions.json`.
- Mọi route admin đi qua `admin_user`.
- Gọi API tập trung ở `frontend/src/api.ts`; TypeScript `strict`; oxlint; 42 tệp Vitest.

## 3. User stories

- Là giảng viên chấm, tôi mở mã nguồn và thấy `backend/` cạnh `frontend/`, mỗi lớp một thư mục, để đối chiếu nhanh với Phụ lục B.1.
- Là chủ dự án, sau khi sắp xếp tôi vẫn chạy được `start.ps1`, web, trang quản trị, trợ lý, bản demo Render và build app Android như trước.

## 4. Acceptance criteria

- [x] AC1 — Gốc repo chỉ còn:
  - các thư mục `backend/`, `frontend/`, `mobile/`, `docs/`, `.github/`, `.claude/`;
  - các tệp `README.md`, `AGENTS.md`, `CLAUDE.md`, `start.ps1`, `docker-compose.yml`, `render.yaml`, `.env.example`, `.gitignore`.

  Không còn tệp `.py` nào nằm ngoài `backend/`, trừ công cụ của chính thư mục chứa nó: vẽ sơ đồ (`docs/uml/`, `docs/architecture/`), biểu tượng app (`mobile/scripts/`), hook (`.claude/hooks/`). Các tệp này vẫn qua ruff bằng `--config backend/ruff.toml`.
- [x] AC2 — Contract API không đổi (17/12: đường dẫn, method, tham số, schema giống hệt; chỉ 2 mô tả docstring đổi vì nhắc đường dẫn tệp mới). `app.openapi()` trước và sau giống hệt (đường dẫn, method, tham số, schema). Với mọi cặp route cùng method mà route sau khớp được đường dẫn của route trước, thứ tự tương đối giữ như cũ.
- [x] AC3 — Kiểm tra trước/sau phải khớp nhau:
  - `pytest -q` (SQLite): cùng số test, cùng kết quả như mốc Đợt 0;
  - `npm test`: cùng số test;
  - `ruff check`, `npm run typecheck`, `npm run lint` không có lỗi mới;
  - `npm run build` thành công.
- [x] AC4 — Về `routes/`:
  - không còn lời gọi DB trực tiếp: `grep -E "db\.(execute|scalar|scalars|query|get|add|delete|commit|flush)\("` trong `routes/` trả về 0;
  - không tệp route nào quá 600 dòng.
- [x] AC5 — `models/` và `schemas/` chia theo nhóm. `from app.models import X` vẫn dùng được nhờ re-export. `alembic check` không phát hiện thay đổi schema.
- [x] AC6 — `services/` chia thư mục con theo nhóm, hạ tầng nằm ở `app/core/`. `tests/test_architecture.py` vẫn qua: chỉ cập nhật danh sách router, không nới kiểm tra.
- [x] AC7 — Import trong hàm chỉ còn cho thư viện nặng (torch, transformers…) hoặc để tránh vòng import, mỗi chỗ có comment lý do.
- [x] AC8 — Gốc `frontend/src/` chỉ còn `main.tsx`, `App.tsx`, `context.tsx`, `types.ts`; phần còn lại nằm trong `api/`, `lib/`, `constants/`, `data/`. `pages/admin/` chỉ chứa trang.
- [x] AC9 — Chạy thật:
  - `start.ps1` chạy trên PostgreSQL `hyma`; mở được trang chủ, chi tiết sản phẩm, giỏ hàng, quản trị, trợ lý; kiểm tra trên máy tính và ở bề rộng 390 px;
  - bản Render sau deploy trả 200 ở `/health` và trang chủ;
  - `npm run build:apk` build được.
- [x] AC10 — Word khớp cấu trúc mới (mục 10.4):
  - Phụ lục B.1, Bảng 4.2, các lệnh ở 4.12.3 và Phụ lục A, Hình 3.1, Hình 3.6 và chú thích Hình 3.2;
  - có bản sao lưu; định dạng giữ nguyên; chỉ cập nhật số trang ở mục lục và danh mục.
- [x] AC11 — Tệp zip nộp được tạo lại bằng `git archive` từ commit cuối.

## 5. Functional requirements

- FR1 — Không đổi đường dẫn `/api/...`, tên field JSON, status code, cookie `hyma_session` và địa chỉ trang.
- FR2 — Không đổi bảng, cột hay revision Alembic.
- FR3 — Không đổi markup, class, `data-*` hay CSS của giao diện. Ảnh chụp Hình 4.1–4.20 vẫn đúng.
- FR4 — Không thêm, xóa hay skip test, để số liệu Hình 5.1 và Bảng 5.1 giữ nguyên. Chỉ sửa đường dẫn import trong test và danh sách router trong `test_architecture.py`.

## 6. Non-functional requirements

- Không thêm dependency. Không chạy formatter toàn repo. Không nâng cấp thư viện.
- Mỗi bước nhỏ là một commit, trên nhánh `refactor/cau-truc-thu-muc`. Không push, không deploy khi chưa được phép.
- Dữ liệu được bảo vệ (`data/`, `artifacts/`, `app/static/images/`, `app/static/uploads/`): chỉ di chuyển nguyên thư mục trên cùng ổ D:, không chép, không xóa, không ghi đè. Ghi số tệp và dung lượng trước/sau.
- `.env` không bị đọc, in hay sửa; tệp ở nguyên gốc repo (D2).

## 7. Architecture impact

Cấu trúc đích:

```text
<gốc repo>/
├── backend/
│   ├── app/
│   │   ├── main.py            tạo app, middleware, mount /static, include router
│   │   ├── core/              config.py, database.py + hạ tầng: migrations, seed, demo_data,
│   │   │                      render_catalog, render_looks, local_time, mailer, xlsx, integrations
│   │   ├── routes/
│   │   │   ├── auth.py        /api/auth/*
│   │   │   ├── pages.py       27 route trang + trang 404 (chuyển từ main.py)
│   │   │   ├── shop/          catalog, recommendations, cart, orders, account, assistant
│   │   │   └── admin/         10 tệp theo 10 nhóm quyền: overview, sales, products, inventory,
│   │   │                      customers, marketing, analytics, ai, content, system
│   │   ├── services/          auth/, catalog/, commerce/, inventory/, content/, admin/,
│   │   │                      assistant/, recommendation/
│   │   ├── repositories/      truy vấn theo nhóm (catalog, orders, users, inventory, content…)
│   │   ├── models/            account, catalog, commerce, inventory, content, recommendation
│   │   ├── schemas/           cùng cách chia với models
│   │   ├── ai/                giữ nguyên
│   │   ├── static/  ·  templates/
│   ├── db_migrations/  ·  alembic.ini
│   ├── scripts/  ·  tests/
│   ├── data/  ·  artifacts/          (D1)
│   ├── .venv/                        (D2)
│   └── requirements*.txt · ruff.toml · Dockerfile · .dockerignore
├── frontend/
│   └── src/  main.tsx · App.tsx · context.tsx · types.ts
│             api/ · pages/ (+ admin/) · components/ (+ admin/) · hooks/ · lib/ · constants/ · data/ · three/ · test/
├── mobile/ · docs/ · .github/ · .claude/
└── README.md · AGENTS.md · CLAUDE.md · start.ps1 · docker-compose.yml · render.yaml · .env.example · (.env)
```

Vì `ROOT = Path(__file__).resolve().parent.parent` trong `config.py` sẽ thành `backend/`, các đường dẫn `ROOT/'data/…'`, `ROOT/'app/static'` và `ROOT/'artifacts/…'` vẫn đúng. Riêng `env_file` đổi sang `.env` ở gốc repo.

Phân lớp giữ nguyên: `routes → services/repositories/ai → models`. Lớp `core/` là hạ tầng, được mọi lớp dùng, và không import `routes` hay `services`.

## 8. Data flow

Không đổi.

## 9. API / database changes

Không có. AC2 là bằng chứng.

## 10. Affected files and modules

### 10.1 Đợt 1 — di chuyển vào `backend/`

**Di chuyển nguyên thư mục hoặc tệp:**
- `app/`, `db_migrations/`, `scripts/`, `tests/`;
- `data/` (1,3 GB, phần lớn bị git bỏ qua) và `artifacts/` (D1);
- `.venv/` (D2);
- `alembic.ini`, `requirements.txt`, `requirements-dev.txt`, `requirements-render.txt`, `ruff.toml`, `Dockerfile`, `.dockerignore`.

`app/static/uploads/` (575 MB, git bỏ qua) đi theo `app/`.

**Tệp phải sửa đường dẫn:**

| File | Sửa |
| --- | --- |
| `backend/app/config.py` | `env_file` → `.env` ở gốc repo |
| `start.ps1` | `backend\.venv`, chạy Python trong `backend/`, giữ bước build `frontend/` |
| `render.yaml` | `buildCommand`, `startCommand` chạy trong `backend/`; `frontend` build ra `../backend/app/static/dist` |
| `docker-compose.yml` | `build: ./backend`; volume giữ `/app/...` vì context là `backend/` |
| `.github/workflows/ci.yml` | `working-directory: backend` cho bước Python, `cache-dependency-path`, `node --check backend/app/static/js/*.js` |
| `.gitignore`, `backend/.dockerignore` | các đường dẫn `app/static/uploads`, `data/…` |
| `frontend/vite.config.ts` | `outDir: '../backend/app/static/dist'` |
| `backend/scripts/make_cutout_anchors.py`, `make_hangers.py`, `optimize_images.py` | đường dẫn ghi vào `frontend/src/...` |
| `mobile/scripts/*` | đường dẫn favicon và bản build, nếu trỏ tới `app/` |
| `docs/uml/*.py` | đường dẫn tới `app/`, `data/`, nếu có |

### 10.2 Đợt 2 — bên trong backend

**`models/`** (50 bảng, `__init__.py` re-export toàn bộ):

| Tệp | Bảng |
| --- | --- |
| `account.py` | User, Session, MobileOAuth, EmailCode, StaffRole, Address, Notification, NewsletterSubscriber |
| `catalog.py` | Category, Brand, Product, ProductImage, ProductVariant, Collection, CollectionProduct, Review, ReviewReport |
| `commerce.py` | Favorite, Cart, CartItem, Order, OrderItem, OrderEvent, Voucher, VietQRReconciliation, ReturnRequest, ReturnItem, WarrantyRequest, PointEntry |
| `inventory.py` | Supplier, StockReceipt, StockReceiptItem, StockIssue, StockIssueItem, Stocktake, StocktakeItem |
| `content.py` | Article, StaticPage, Setting, SaleProgram, SaleProgramProduct, EmailCampaign |
| `recommendation.py` | Interaction, ProductEmbedding, RecommendationLog, RecEvent, ModelRun, ModelEvaluation, SearchLog, AssistantConversation |

`schemas/` chia cùng các nhóm, `__init__.py` re-export.

**`services/`** (56 module). Bỏ tiền tố trùng tên nhóm, ví dụ `admin_reports` → `admin/reports.py`. Tên cụ thể chốt khi làm và ghi ở Progress log.

| Thư mục | Module |
| --- | --- |
| `app/core/` | config, database (từ gốc `app/`), migrations, seed, demo_data, render_catalog, render_looks, local_time, mailer, xlsx, integrations |
| `services/auth/` | auth, verification, google_oauth, facebook_oauth, mobile_oauth, permissions (+ `admin_permissions.json`), audit |
| `services/catalog/` | catalog_import, media, thumbnails, product_checks, search, search_log, seasons, collections, reviews |
| `services/commerce/` | commerce, pricing, points, returns, warranty, addresses, payos, vietqr, reconciliation, order_status (từ gốc `app/`) |
| `services/inventory/` | inventory, suppliers |
| `services/content/` | articles, pages, site_content, help_content, store_settings, campaigns |
| `services/admin/` | admin_reports, admin_ops, admin_lookup, overview, analytics, segments |
| `services/assistant/` | assistant, assistant_conversation, assistant_llm, assistant_nvidia |
| `services/recommendation/` | interactions, experiments, methodology, feedback |

**`routes/`:**

| Tệp mới | Lấy từ |
| --- | --- |
| `routes/pages.py` | 27 decorator trang và `lost_page` trong `main.py` |
| `routes/shop/catalog.py` | products, categories, brands, collections, looks, search, search-log, sale-programs, store, info, site-content; cùng `storefront.py` (`/storefront`, `/journal`) |
| `routes/shop/recommendations.py` | recommendations, rec-events, interactions, history |
| `routes/shop/cart.py` | cart, favorites, vouchers |
| `routes/shop/orders.py` | orders, payments, returns, shipping |
| `routes/shop/account.py` | profile, addresses, notifications, points, my, newsletter, contact |
| `routes/shop/assistant.py` | assistant |
| `routes/admin/<nhóm>.py` | route `/api/admin/*` (từ `admin.py` và 1 route trong `api.py`), theo nhóm quyền đã khai báo; route khai báo nhiều nhóm thì xếp theo nhóm đầu |

Tác vụ nền (`_job_lock`, luồng chạy `ModelRun`) chuyển từ `admin.py` sang `services/recommendation/`. Cập nhật `.claude/rules/architecture.md` theo.

Với `repositories/`: truy vấn trong route chuyển vào repository theo nhóm, hoặc vào service khi kèm nghiệp vụ. `commit` nằm trong hàm service.

### 10.3 Đợt 3 — bên trong frontend

| Đích | Tệp |
| --- | --- |
| `src/api/` | api.ts, track.ts, recommendationFallback.ts, siteContent.ts, storeInfo.ts |
| `src/lib/` | format.ts, fit.ts, crop.ts, compare.ts, photo.ts, searchHistory.ts, guestPrefs.ts, cartSelection.ts, mobile.ts, `hooks/transition.ts` |
| `src/constants/` | orderStatuses.ts, returns.ts, warranty.ts, addresses.ts, recGlossary.ts |
| `src/data/` | imageManifest.json, hangerManifest.json, cutoutAnchors.json (sửa 3 script sinh tệp) |
| `src/components/` | icons.tsx; `components/admin/`: adminUi.tsx, adminCharts.tsx |
| `src/hooks/` | `pages/admin/hooks.ts` → `hooks/admin.ts` |
| `src/lib/admin/` | adminKpis.ts, segments.ts |

Sửa import trong `src/` và `src/test/`. Build lại rồi commit `backend/app/static/dist`.

### 10.4 Đợt 4 — tài liệu, sơ đồ, luận văn

**Tài liệu hiện hành**

Cập nhật: `README.md`, `AGENTS.md` (§3 bản đồ mã nguồn, §9 danh sách thư mục bảo vệ), `CLAUDE.md`, `.claude/rules/*.md`, `.claude/skills/*` (đường dẫn), `docs/architecture/overview.md`, `docs/guides/*.md`, `docs/uml/README.md`.

Không sửa: plan cũ, biên bản trong `docs/acceptance/` (là bản ghi lịch sử).

**Sơ đồ**
- `docs/uml/HYMA-Architecture.mdj`:
  - KT01 = Hình 3.1: hộp "Routes (auth, api, admin, storefront)" đổi theo tệp mới; "Truy vấn danh mục (repositories)" thành "Truy vấn dữ liệu (repositories)"; thêm `core`.
  - KT02 = Hình 3.2: kiểm tra chữ "app/static".
- `docs/uml/HYMA-Flowchart.mdj`: LĐ05 = Hình 3.6, nhãn `services.interactions.record` đổi theo module mới.
- Xuất lại bằng StarUML.

**Luận văn CT550**

Sao lưu, đóng Word, sửa tối thiểu, chỉ cập nhật số trang ở mục lục và danh mục (không cập nhật toàn bộ trường).

| Chỗ | Sửa |
| --- | --- |
| Mã phụ lục B.1 và đoạn ngay sau | Vẽ lại cây theo mục 7, viết lại đoạn mô tả lớp (core, routes theo nhóm, repositories) |
| Bảng 4.2 | Thêm `backend/` vào đường dẫn, thêm dòng `app/core/` |
| Mục 4.2 hoặc đầu Phụ lục B | Câu quy ước đường dẫn (D4) |
| Mục 4.12.3 và Lệnh A.1 | Thêm dòng `cd backend` trước `py -3.13 -m venv .venv`; các lệnh sau giữ nguyên; sửa câu giải thích sau A.1 |
| Chương 5 | "Hàm expand_behaviour (app/services/demo_data.py)" → `app/core/demo_data.py` |
| Hình 3.1, Hình 3.6 | Thay ảnh mới, cùng kích thước |
| Chú thích Hình 3.2 | Giữ nguyên nếu chọn quy ước đường dẫn (D4) |

Không đổi:
- Hình 4.1–4.20, Bảng B.1 (danh sách API), Bảng 5.x, Hình 5.1 (số test giữ nguyên);
- slide và kịch bản bảo vệ (đã rà: không nhắc tên tệp trong phạm vi này).

## 11. Implementation steps

**Đợt 0 — Mốc ban đầu**
1. Git sạch. Tạo nhánh `refactor/cau-truc-thu-muc` từ b7f0508.
2. Ghi mốc vào scratchpad, không commit:
   - kết quả `pytest -q` (SQLite) và `npm test`; `ruff check`, `typecheck`, `lint`, `build`;
   - `app.openapi()` và danh sách route theo thứ tự;
   - số tệp và dung lượng của `data/`, `artifacts/`, `app/static/images/`, `app/static/uploads/`.
3. Dừng server hoặc tiến trình mà AI đã mở. Nhờ chủ dự án đóng VS Code terminal hoặc server đang dùng `.venv` và `data/`.

**Đợt 1 — Khung `backend/`** (1–2 commit)

4. Dùng `Move-Item` cho các thư mục và tệp ở mục 10.1 rồi `git add -A`. Git ghi nhận rename. Thư mục và tệp bị git bỏ qua đi theo vì cùng nằm trong thư mục được di chuyển.
   - Kiểm chứng: số tệp và dung lượng khớp mốc.
5. Sửa các tệp ở mục 10.1. Với `.venv` đã chuyển: chỉ dùng `python -m …`. Nếu launcher `pip.exe`/`uvicorn.exe` hỏng thì cài lại riêng launcher (`pip install --force-reinstall --no-deps`).
   - Kiểm chứng: AC2, AC3, `start.ps1`, mở trang chủ và quản trị.

**Đợt 2 — Bên trong backend** (mỗi bước 1 commit; sau mỗi bước chạy AC2 và AC3)

6. Tạo `app/core/`: chuyển `config.py`, `database.py` và 9 module hạ tầng. Thay import bằng script có bảng ánh xạ cũ → mới, không sửa tay. Sau đó import thử mọi module (`pkgutil.walk_packages`).
7. Tách `models/` theo 6 nhóm, re-export. Chạy `alembic check`.
8. Tách `schemas/` theo nhóm, re-export.
9. Gom `services/` vào 8 thư mục con, chuyển `order_status.py`. Thay import bằng script.
10. Tách `routes/`: `pages.py`, `shop/*`, `admin/*`, bỏ `storefront.py`, `main.py` chỉ còn include router. Cập nhật `tests/test_architecture.py` (danh sách router; giữ nguyên mọi điều kiện).
    - Kiểm chứng: AC2 (cả thứ tự khớp route).
11. Chuyển truy vấn và `commit` khỏi route sang `repositories/` hoặc `services/`, lần lượt từng nhóm route.
    - Kiểm chứng: AC4 sau nhóm cuối.
12. Đưa import lên đầu tệp; giữ import lười cho torch/transformers, có comment.
    - Kiểm chứng: AC7.
13. Cập nhật `.claude/rules/architecture.md` và `docs/architecture/overview.md`.

**Đợt 3 — Bên trong frontend** (1–3 commit)

14. Chuyển tệp theo mục 10.3, sửa import và 3 script sinh JSON.
    - Kiểm chứng: typecheck, lint, Vitest (cùng số test), build, AC8.
15. Commit `backend/app/static/dist`. Kiểm tra trình duyệt trên máy tính và ở 390 px: trang chủ, danh mục, chi tiết, giỏ, thanh toán, tài khoản, quản trị (tổng quan, sản phẩm, đơn hàng, mô hình gợi ý), trợ lý.

**Đợt 4 — Đồng bộ và bàn giao**

16. Cập nhật tài liệu hiện hành (mục 10.4).
17. Sửa sơ đồ KT01, KT02, LĐ05; xuất PNG.
18. Sửa luận văn theo mục 10.4. Xuất PDF và soi các trang đã sửa. Số trang vẫn khoảng 113.
19. Build thử `npm run build:apk` khi BlueStacks đã tắt.
20. Khi chủ dự án cho phép, làm lần lượt:
    1. merge vào nhánh làm việc;
    2. push;
    3. đưa `main` lên ngang;
    4. kiểm tra cấu hình service Render bằng CLI (lệnh build và start mới);
    5. deploy bằng commit cụ thể;
    6. kiểm tra `/health` và trang chủ.
21. Tạo lại `DC22V7N545_NguyenThiHaMy_LUAN_VAN.zip` bằng `git archive`. Kiểm tra: không có `.env`, DB hay `.venv`; tên tệp tiếng Việt có cờ UTF-8.
22. Cập nhật Progress log, kết quả test, `status: done`, bảng ở `README.md` của plans.

## 12. Testing strategy

- **pytest** (SQLite, chạy trong `backend/`): cùng số test và kết quả với mốc. Sửa đường dẫn import, không thêm hay bỏ test. `test_architecture.py` giữ mọi điều kiện.
- **Contract:** so sánh `app.openapi()` và thứ tự route với mốc sau mỗi bước của Đợt 1–2. So sánh tạm trong scratchpad, không thêm test mới (FR4).
- **Import:** import thử mọi module trong `app` sau mỗi lần đổi đường dẫn. `ruff check` không có F401/F811/F821 mới.
- **Frontend:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- **Chạy thật:** `start.ps1` trên PostgreSQL `hyma`, chỉ đọc (không chạy script ghi DB khi chưa hỏi). Kiểm tra trình duyệt theo bước 15.
- **Render và Android** theo bước 19–20.
- Ghi rõ việc nào đã chạy, việc nào chưa, và lỗi có sẵn khác lỗi mới.

## 13. Risks and dependencies

| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Sót import hoặc đường dẫn | App lỗi khi chạy | Thay bằng script có bảng ánh xạ; import thử mọi module; ruff; test; `start.ps1` |
| Thứ tự route đổi khi tách router | URL khớp nhầm route | So sánh OpenAPI và thứ tự các cặp route chồng nhau (AC2) |
| Di chuyển `data/` (1,3 GB), `uploads/` (575 MB) | Mất dữ liệu nếu làm sai | `Move-Item` cùng ổ (đổi tên, không chép); đếm tệp và dung lượng trước/sau; không xóa; dừng tiến trình đang mở tệp |
| `.venv` sau khi chuyển | Launcher `.exe` hỏng | Dùng `python -m`; cài lại launcher; phương án lùi: để `.venv` ở gốc, lệnh dùng `..\.venv` |
| Render vẫn dùng lệnh cũ | Bản demo không khởi động | Kiểm tra cấu hình service trước khi deploy; deploy theo commit; giữ commit cũ để quay lại |
| Đợt 2 lớn (gần 200 endpoint, 279 truy vấn) | Kéo dài, khó review | Commit nhỏ theo nhóm; mỗi commit qua AC2 và AC3 |
| Word hỏng định dạng hoặc danh mục hình | Phải sửa lại | Sao lưu; sửa tối thiểu; chỉ cập nhật số trang; xuất PDF soi |
| Tài liệu hoặc ghi nhớ còn đường dẫn cũ | Hướng dẫn sai | Rà `app/` trong tài liệu hiện hành ở bước 16; cập nhật ghi nhớ AI sau khi xong |

## 14. Definition of Done

- [x] AC1–AC11 đạt (ghi kết quả từng mục)
- [x] `pytest -q` và `npm test` cùng số test với mốc, không lỗi mới (ghi kết quả)
- [x] README, AGENTS.md, rules, docs hiện hành cập nhật
- [x] Review (`/change-review`) không còn mục Nghiêm trọng
- [x] Luận văn có bản sao lưu, PDF đã soi các trang sửa

## Decisions

| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-12-17 | Đã bảo vệ xong; luận văn **chưa nộp bản cuối**, được sửa Word theo cấu trúc mới | chủ dự án |
| 2026-12-17 | Lập plan sắp xếp cấu trúc theo mẫu full-stack FastAPI | chủ dự án |
| 2026-12-17 | Đồng ý đề xuất D1–D8 (bảng dưới) và duyệt plan; làm từ Đợt 0 | chủ dự án |

### D1–D8 (đã chốt theo cột Đề xuất, 17/12/2026)

| # | Câu hỏi | Đề xuất |
| --- | --- | --- |
| D1 | `data/` và `artifacts/` vào `backend/` hay để ở gốc? | Vào `backend/`. Đường dẫn `ROOT/'data/…'` trong code giữ nguyên; lệnh luận văn `data/raw/products.csv`, `artifacts/…` vẫn đúng sau `cd backend` |
| D2 | `.venv` vào `backend/`; `.env` để ở gốc? | Có. Lệnh trong luận văn chỉ thêm `cd backend`. `.env` không phải di chuyển |
| D3 | Cho phép di chuyển (không xóa) các thư mục được bảo vệ: `data/`, `artifacts/`, `app/static/images/`, `app/static/uploads/` | Cần có, nếu không thì không làm được Đợt 1 |
| D4 | Luận văn ghi đường dẫn thế nào? | Thêm một câu: "Các đường dẫn app/…, scripts/…, data/…, artifacts/… tính từ thư mục backend/". Chỉ sửa B.1, Bảng 4.2, lệnh và hình |
| D5 | Đưa CSS (20.834 dòng) từ `app/static/css` về `frontend/`? | Không làm trong plan này: đổi cách nạp CSS và rủi ro giao diện lớn. Plan riêng nếu cần |
| D6 | Gỡ quy tắc viết hai lần (phân nhóm khách, chuyển trạng thái đơn) giữa frontend và backend? | Không làm trong plan này vì phải đổi API. Plan riêng nếu cần |
| D7 | Sau Đợt 4: push, đưa `main` lên ngang, deploy lại Render? | Có, hỏi lại trước khi làm |
| D8 | Tách tệp frontend quá dài (`adminUi.tsx`, `Account.tsx`, `Layout.tsx`…) và `components/common.tsx`, `modals.tsx`? | Tùy chọn sau Đợt 3; không bắt buộc cho AC |

## Progress log

- 2026-12-17: Tạo plan (draft) sau khi rà cấu trúc `app/` và `frontend/` (số liệu mục 2) và rà ảnh hưởng tới luận văn (mục 10.4). Chưa sửa code.
- 2026-12-17: Chủ dự án đồng ý D1–D8, duyệt plan (`approved`). Bắt đầu Đợt 0.
- 2026-12-17 Đợt 0 (nhánh `refactor/cau-truc-thu-muc` từ b7f0508): mốc `pytest -q` 399 passed, 17 skipped; ruff sạch; typecheck, oxlint sạch; Vitest 41 tệp, 151 test; build không đổi `dist`. Route: 251 mục (126 `/api/admin`, 93 API khác, 27 trang), OpenAPI 206 đường dẫn (FastAPI 0.159 gắn router lồng `_IncludedRouter`, phải duyệt `effective_candidates()` mới thấy đủ). Số tệp, dung lượng: data 5.336 tệp 1,30 GB; artifacts 26; images 1.916; uploads 2.774 (595 MB); .venv 46.209.
- 2026-12-17 Đợt 1: chuyển 15 mục vào `backend/` (cùng ổ, đổi tên). Danh sách tệp, dung lượng và mã băm của data, artifacts, images, uploads, dist, .venv, db_migrations, scripts, tests giống hệt mốc. Git: 2.566 đổi tên (đúng số tệp đã track), không thêm tệp bị bỏ qua. Sửa: `config.py` (`.env` ở `ROOT.parent`), `start.ps1`, `render.yaml`, `docker-compose.yml`, `backend/.dockerignore`, `.gitignore`, CI (`working-directory: backend`, thêm ruff cho Python ngoài backend), `.claude/settings.json`, Vite `outDir` + 4 import JSON trong `frontend/src`, 3 script ghi `frontend/src`, `test_storefront.py`, `docs/uml/build_erd.py`, docstring `make_icons.py`, lệnh trong AGENTS §4, CLAUDE.md, rule testing, 2 skill. Kiểm chứng: routes + OpenAPI giống hệt mốc; pytest 399 passed, 17 skipped; ruff sạch (cả `--config` cho docs/mobile/hooks); typecheck, lint sạch; Vitest 41/151; build ra `backend/app/static/dist` không đổi tệp nào; `init_db` + `alembic check` trên SQLite tạm: không thay đổi; `.env` ở gốc được nạp (PostgreSQL `hyma`, 405 sản phẩm, revision 0035; truy vấn chỉ đọc); `start.ps1 -SkipSeed` trên SQLite tạm cổng 8014 chạy đủ các bước, trang, ảnh, uploads, CSS, `dist`, JS dự phòng, API, 404 HTML đều trả đúng; `docker compose config` nhận context `backend/`. Chưa kiểm: build Docker (Docker Desktop đang tắt), Render (chờ Đợt 4).
- 2026-12-17 Đợt 2 bước 6–9 (commit dfcaf6b, d0a46a9, bc483ad, 29e1276): `app/core/` gồm config, database, migrations, local_time, mailer, xlsx, integrations (7 module, không phải 9: seed, demo_data, render_catalog, render_looks import services nên sang `services/demo/` ở bước 9). Kiểm tra "core không import services" gộp vào test sẵn có `test_lower_layers_never_import_routes` để không đổi số test. `models/` tách 7 tệp (base + 6 nhóm), `schemas/` tách 7 tệp, cả hai re-export từ `__init__`; `alembic check`, `configure_mappers` không đổi. `services/` vào 9 thư mục con: accounts, catalog, commerce, inventory, content, admin, assistant, recommendation, demo (thêm `demo/` so với 8 dự kiến); đổi tên: catalog_import → catalog/importer, commerce → commerce/orders, inventory → inventory/stock, assistant → assistant/rules, demo_data → demo/expansion, `app/order_status.py` → commerce/order_status. OpenAPI chỉ khác 2 mô tả (docstring route nhắc đường dẫn cũ), hợp đồng không đổi. Sau mỗi bước: import 112 module, ruff, route + OpenAPI, pytest 399/17.
- 2026-12-17 Đợt 2 bước 10–11 (làm chung một commit, bằng script sinh mã chứ không sửa tay): `routes/` còn `auth.py`, `pages.py` (27 địa chỉ trang, `/thumb`, trang 404 `lost_page` đăng ký trong `main.py`), `shop/` (catalog, account, recommendations, cart, orders, assistant) và `admin/` (dashboard, products, inventory, sales, customers, marketing, ai, content, statistics, system: một tệp cho mỗi nhóm thanh bên, theo nhóm quyền khai báo đầu tiên; phiếu nhập/xuất, kiểm kê, nhà cung cấp → inventory; `/thresholds` → system; `/report.xlsx` → statistics). `ROUTERS` trong `admin/__init__`, `shop/__init__` giữ đúng thứ tự include cũ. Logic của 141/217 handler có truy vấn DB chuyển sang `services/admin/<nhóm>.py`, `services/shop/<khu>.py`, `services/accounts/auth_flows.py` (route chỉ còn decorator, chữ ký, docstring và một lời gọi), helper dùng chung ở `services/{admin,shop}/common.py`; `serialize_order` → `repositories/orders.py`, `read_image` → `services/catalog/media.py`; 3 helper `_live_sessions`, `_new_email_purpose`, `_assistant_owner` bỏ dấu `_` vì nay được import từ module khác. Test chỉ sửa đường import (test_architecture duyệt `admin.ROUTERS + shop.ROUTERS + auth.router`, điều kiện giữ nguyên; test ảnh đổi trả patch `ROOT` ở `services/shop/orders`; `sizes_out` ở `services/admin/dashboard`). Kiểm chứng: import 148 module, ruff sạch; route + thứ tự khớp, OpenAPI chỉ khác 2 mô tả như trên; khác duy nhất: `POST /api/admin/uploads` (trước nằm ở api.py) nay có thêm `admin_user` cấp router, vốn đã có qua `allow(...)` và FastAPI chỉ gọi một lần, hành vi giữ nguyên. AC4: không còn `db.*`, `sqlalchemy`/`app.models` trong `routes/`; tệp route dài nhất 140 dòng. pytest 399 passed, 17 skipped.
- 2026-12-17 Đợt 2 bước 12: 308 import trong thân hàm ở `app/` còn 6, mỗi chỗ có comment lý do: torch + transformers (`clip_encoder`), sklearn (`collaborative_filtering`, `text_similarity`), 2 vòng import thật (`repositories/orders` ↔ `services/commerce/returns`, `services/accounts/auth` ↔ `permissions`). Dùng script: kiểm tra vòng import trên đồ thị import cấp module trước khi chuyển; 7 chỗ trùng tên gỡ bằng alias (`llm.reply`/`conversation.reply`, `hybrid_also_interested`, `site_content_store`, `describe_methodology`, `search_logs`). Các hàm test thay bằng monkeypatch (`load_embeddings`, `get_encoder`, `image_path`, `image_search`, `shop_analytics`, `check_name`) gọi qua module (`content_recommender.load_embeddings`…) để bản thay của test vẫn có tác dụng; không sửa test. Kiểm chứng: 148 module import được từng cái trong tiến trình riêng; `import app.main` 2,3 s (trước 2,6 s), không nạp torch/transformers/sklearn; ruff sạch; route + OpenAPI như bước 10–11; pytest 399 passed, 17 skipped.
- 2026-12-17 Đợt 2 bước 13: `.claude/rules/architecture.md` (sơ đồ phân lớp mới, quy tắc route chỉ khai báo + gọi service, nơi đặt endpoint quản trị/công khai mới và `ROUTERS`, `core` không import `services`, quy tắc import đầu tệp và gọi qua module cho hàm test thay, `_job_lock`, `place_order`, models theo nhóm, route trang ở `routes/pages.py`) và `docs/architecture/overview.md` (ghi chú đường dẫn tính từ `backend/`, sơ đồ, hàng `core/`, `routes/pages.py`, `routes|services/shop`, `routes|services/admin`, 67 đường dẫn module cũ thay bằng script theo bảng ánh xạ bước 6 và 9). Phần frontend trong hai tệp này để Đợt 3. Còn nhắc đường dẫn cũ, để Đợt 4: README, AGENTS §3, `.claude/rules/security.md`, `code-style.md`, `.claude/reference/`, `docs/architecture/recommender.md`. Không sửa các biên bản có ngày trong `docs/acceptance/` (ghi lại trạng thái lúc đó). Đánh dấu AC1, AC2, AC4–AC7 đạt.
- 2026-12-17 Đợt 3 bước 14–15: chuyển 29 tệp theo mục 10.3 bằng `git mv`; script đọc 403 đường dẫn import tương đối ở 142 tệp (`from`, `import()`, `vi.mock`), tìm đúng tệp đích trước khi chuyển rồi tính lại từ chỗ mới; không đường dẫn nào không tìm ra tệp. Sửa 3 script sinh JSON (`frontend/src/data/`), docstring `services/admin/segments.py`, phần frontend của `.claude/rules/architecture.md` (thêm quy tắc đặt tệp mới) và `docs/architecture/overview.md`. Kiểm chứng: typecheck, oxlint sạch; Vitest 41 tệp, 151 test qua (`--maxWorkers=4`). Chạy mặc định thì thỉnh thoảng một test chờ `findBy`/`waitFor` quá hạn (`voucherPicks`, `homeLooks`, `adminTable`): đã chạy 3 lần trên bản trước khi chuyển (worktree tạm, đã xóa) cũng hỏng ngẫu nhiên như vậy, nên là lỗi có sẵn khi máy tải nặng, không do đợt này. `npm run build` ghi lại `backend/app/static/dist` nhưng nội dung trùng từng byte với bản đã commit (283 tệp, git không thấy thay đổi): không có `dist` mới để commit, và giao diện chạy đúng mã như trước nên kiểm tra trình duyệt dồn vào AC9 ở Đợt 4. ruff sạch; pytest `test_storefront` + `test_admin_backlog_m` (đọc tệp frontend) 24 passed. D8 (tách tệp frontend dài) không làm. AC8 đạt.
- 2026-12-17 Đợt 4 bước 16: tài liệu hiện hành theo cấu trúc mới. README (cài đặt nhanh: chép `.env` ở gốc rồi `cd backend`; câu quy ước đường dẫn tính từ `backend/`; lệnh lint frontend; đoạn "Cấu trúc và lưu trữ"), AGENTS (§2 đường dẫn có `backend/`, §3 bản đồ mới, §9 thư mục bảo vệ `backend/data`, `backend/app/static/images|uploads`, `backend/artifacts`), `.claude/rules/code-style.md` (`paths:` đổi sang `backend/app/**`, `backend/scripts/**`, `backend/tests/**` để rule vẫn tự nạp), `security.md`, `.claude/reference/` (README, glossary), skill feature-implementation, `docs/architecture/recommender.md`, `scope-matrix.md`, `docs/design/ui-guidelines.md`, `docs/guides/*` (lệnh chạy trong `backend/`, 3 link tới `backend/artifacts/`), `docs/uml/README.md` (`backend\.venv`), `backend/scripts/browser_checks/README.md` (chạy trong `backend/`; sửa luôn lỗi gõ có sẵn `tests<TAB>est_browser_e2e.py`). `docs/architecture/build_scope_matrix.py` nay import app và đọc test từ `backend/` (đã thử: đọc được 180 mẫu route và test). Đường dẫn module thay bằng 2 script ánh xạ (bước 6, 9 và Đợt 3); không còn link tương đối gãy trong các tài liệu này. Hook `guard_commands.py` không cần sửa (mẫu không neo vào gốc repo nên vẫn khớp `backend/data`…). Không sửa biên bản `docs/acceptance/` và plan cũ. Bảng 10.4 ghi chương 5 đổi sang `app/core/demo_data.py`, nhưng tệp thật là `app/services/demo/expansion.py` (bước 9): luận văn theo đường dẫn thật.
- 2026-12-17 Đợt 4 bước 17: KT01 (Hình 3.1) sửa trong `build_architecture.py`: hộp routes ghi `auth, pages, shop, admin`; "Truy vấn dữ liệu (repositories)"; bỏ cạnh routes → models "truy vấn" (route không còn truy vấn); "khởi chạy" luồng tác vụ AI chuyển từ routes sang services (`services/admin/ai.py` tạo luồng `run_task`); thêm hộp `core` dưới models (models dùng `Base` ở `core.database`), cạnh SQLAlchemy tới PostgreSQL đi từ `core`. LĐ05 (Hình 3.6): nhãn `services.recommendation.interactions.record`. KT02 không đổi (không có đường dẫn trong nhãn, triển khai giữ nguyên). Xuất bằng bộ xuất của StarUML trong tiến trình riêng (`seq_engine.export_svg`; cửa sổ StarUML của chủ dự án đang mở, không bị đụng) rồi chụp SVG bằng Chrome ở tỉ lệ 3. Đã thử quy trình trên `.mdj` của HEAD: KT01, KT02 trùng từng điểm ảnh với PNG đang dùng. Sau khi sinh lại: KT02, LĐ01, LĐ06–08 trùng từng điểm ảnh; LĐ02–04 chỉ lệch vài trăm điểm ảnh khử răng cưa (không điểm nào lệch > 40/255), có từ trước, giữ ảnh cũ; chỉ thay `architecture/KT01…png` (2643×2142 → 2643×2415, cao thêm vì hàng `core`) và `flowchart/LĐ05…png` (2580 → 2586 px ngang). README của `docs/uml` ghi lại thay đổi.
- 2026-12-17 Đợt 4 bước 18: sửa CT550 (Word đóng; sao lưu `CT550_…_saoluu-truoc-cau-truc-backend-2026-12-17.docx`, MD5 B41FD6A9…). Sửa bằng script XML trên bản sao, rồi Word chỉ cập nhật số trang (3 trường mục lục/danh mục, `UpdatePageNumbers`), lưu, xuất PDF. Mục 4.2: câu quy ước (backend/ + frontend/, đường dẫn `app/…`, `scripts/…`, `tests/…`, `data/…`, `artifacts/…` tính từ `backend/`). Bảng 4.2: thêm hàng `backend/` (thay cho việc thêm tiền tố vào từng ô, vì cột đầu hẹp và đã có câu quy ước) và `app/core/`; sửa mô tả routes, repositories, services, frontend. 4.12.3 và Lệnh A.1: `Copy-Item .env.example .env` rồi `cd backend` lên đầu khối (như README), Lệnh A.2 bỏ dòng Copy-Item; dòng `py -3.13 -m venv .venv` ở 4.12.3 vốn là Times 13 pt nên đổi sang Consolas 9,5 như cả khối; câu sau A.1 thêm ".env ở thư mục gốc, lệnh Python chạy trong backend/"; câu start.ps1 thêm "ở thư mục gốc". Chương 5: `app/services/demo/expansion.py` (tệp thật; bảng 10.4 ghi `app/core/demo_data.py` là sai). Mã phụ lục B.1: cây 35 → 40 dòng theo cấu trúc thật; đoạn sau viết lại (core, routes theo nhóm, services/shop|admin, repositories). Hình 3.1: ảnh KT01 mới, giữ rộng 5.526.000 EMU, cao 4.478.506 → 5.049.296 (đúng tỉ lệ 2643×2415); Hình 3.6: ảnh LĐ05 mới, cao 6.449.147 → 6.434.184. Chú thích Hình 3.2 giữ nguyên. Kết quả: vẫn 113 trang; chỉ trang 6 (mục lục: B.2 100 → 101), 64–65, 87–88, 91, 108–112 đổi chữ; Hình 3.1 vẫn trang 34, Hình 3.6 trang 45; danh mục hình/bảng không đổi; chữ vẫn một màu 0D0D0D, không trùng paraId. MD5 mới BE71C3E1…. Dòng `uvicorn … --port 8010` ở Lệnh A.2 xuống dòng là có sẵn từ trước, không sửa.
- 2026-12-17 Đợt 4 bước 19 và AC9 (phần chạy được không cần chủ dự án): HD-Player tắt (chỉ còn BlueStacksServices); `npm run build:demo` rồi `HYMA_SERVER_URL=http://10.0.2.2:8010 HYMA_APK_NAME=HYMA-BlueStacks-debug.apk npm run build:apk` đều BUILD SUCCESSFUL, git vẫn sạch. `start.ps1` trên PostgreSQL `hyma`: báo cấu hình, `init_db`, seed `already_seeded`, server lên; GET 200 ở `/`, `/san-pham`, `/san-pham/1`, `/gio-hang`, `/quan-tri`, `/tim-bang-anh`, `/danh-rieng-cho-ban`, `/lien-he`, `/static/dist/app.js`, `/api/products` (405 sản phẩm), `/api/categories`, `/api/health`, `/docs`, OpenAPI 206 đường dẫn; địa chỉ lạ trả 404 HTML cho trình duyệt, JSON cho client khác (như b7f0508). Số dòng users, sessions, interactions, rec_events, recommendation_logs, search_logs, orders, assistant_conversations, products và revision 0035 trước và sau giống hệt. Lưu ý: chạy `start.ps1` với `*>` làm PowerShell 5.1 coi log INFO của uvicorn trên stderr là lỗi và dừng; chạy bình thường thì không sao. Trình duyệt (máy tính + điện thoại) chạy trên server cô lập, không mở `hyma`: `RUN_E2E=1 pytest tests/test_browser_e2e.py` 1 đạt (luồng e2e), 2 lỗi có sẵn: `site_checks` mong tiêu đề mục `dataset` là "Dữ liệu" nhưng từ 075f4e0 là "Chất lượng dữ liệu" (mọi mục khác PASS, kể cả bố cục điện thoại và không tràn ngang), `two_role_followup` hết giờ chờ nút "Xem chi tiết" của đơn 2. Chạy lại đúng bài này trên b7f0508 (worktree tạm, đã xóa) cho cùng 2 lỗi, cùng thông báo, nên không do tái cấu trúc; chưa sửa vì FR4. Kiểm tra cuối trên d768afe: `pytest -q` 399 passed, 17 skipped; ruff (backend và ngoài backend) sạch; typecheck, oxlint sạch; Vitest 41 tệp, 151 test (`--maxWorkers=4`). Còn lại AC9 phần Render và bước 20: chờ chủ dự án.
- 2026-12-17 Đợt 4 bước 20–22 (chủ dự án đồng ý "gộp nhánh, push lên và deploy Render luôn"): `feature/home-dress-window` fast-forward b7f0508 → 6f5b1f5 (không xung đột; sau khi chuyển nhánh, dữ liệu, embedding, uploads, `.venv` vẫn ở `backend/`), push; `main` trên GitHub fast-forward 4b0ea9f → 6f5b1f5. Service Render `hyma-demo` không đọc `render.yaml` (không phải Blueprint), vẫn dùng lệnh cũ, nên đã sửa bằng CLI `services update` cho khớp `render.yaml`: build `python -m pip install -r backend/requirements-render.txt && python backend/scripts/prepare_render_catalog.py && (cd frontend && npm ci --no-audit --no-fund && npm run build)`, start `cd backend && python scripts/run_render_demo.py`. Deploy 6f5b1f5 (dep-dchlfmijnfac73baca7g) thành công: `/health` 200 `{"status":"ok","mode":"demo"}`, trang chủ, `/san-pham`, `/san-pham/1`, `/gio-hang`, `/quan-tri`, `/api/products` (404 sản phẩm) đều 200; `app.js` trùng byte với tệp trong commit; Chrome ở 1440 px và 390 px: không lỗi JS, không tràn ngang. Zip nộp tạo lại từ commit cuối (bước 21; bản cũ đổi tên `…_truoc-cau-truc-backend-2026-12-17.zip`). Plan xong.
- 2026-12-17 Review theo `change-review` (b7f0508..6f5b1f5, sau deploy; lẽ ra làm trước): không có mục Nghiêm trọng. Đã kiểm: biến toàn cục (khóa, bộ nhớ đệm, `deque` thư, `_job_lock`) mỗi cái đúng một bản như cũ; luồng nền và `global` giữ nguyên; `main.py` giữ thứ tự middleware → router API → mount `/static` → route trang → xử lý 404; middleware CSRF/security headers giống từng dòng; 10 router quản trị đều có `dependencies=[Depends(admin_user)]`; 5 chỗ nhận ảnh vẫn qua `read_image`. Nên sửa (đã sửa): tài liệu và luận văn ghi "route chỉ khai báo endpoint", nhưng 31/219 route còn giữ vài bước thuộc HTTP (đọc ảnh, `Response` xlsx, threadpool, đổi lỗi; ví dụ `report.xlsx`, `recommendations/{method}`, `image-search`, `/api/auth/sessions`) → bỏ chữ "chỉ" ở `.claude/rules/architecture.md` (ghi rõ ngoại lệ), AGENTS §3, README, overview; luận văn sửa "Chỉ khai báo endpoint" ở Bảng 4.2 và đoạn sau Mã phụ lục B.1 (sao lưu `…_saoluu-truoc-sua-chu-khai-bao-2026-12-17.docx`, vẫn 113 trang, mốc trang không đổi, MD5 mới B0B88A2F…). Gợi ý (chưa làm): chuyển nốt logic của 31 route đó sang `services/`. Lỗi có sẵn: 2 kiểm tra trình duyệt (bước 19). Commit này chỉ sửa tài liệu, không cần deploy lại Render.
