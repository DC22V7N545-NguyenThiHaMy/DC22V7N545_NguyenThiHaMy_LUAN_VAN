# Rule: Kiến trúc

Áp dụng cho mọi thay đổi trong `backend/` (`app/`, `scripts/`, `tests/`; đường dẫn Python dưới đây tính từ `backend/`). Bản đồ chi tiết: [docs/architecture/overview.md](../../docs/architecture/overview.md).

## Phân lớp (đã xác minh trong code)

```text
routes/ (auth.py, pages.py, shop/<khu>.py, admin/<nhóm>.py)     HTTP: decorator, schema, quyền, gọi service
   ↓ gọi
services/ (accounts, catalog, commerce, inventory, content, admin, shop, assistant, recommendation, demo)
repositories/ (catalog, orders, interactions)   ai/ (CF, CLIP, hybrid, evaluation)
   ↓ dùng
models/ (SQLAlchemy, mỗi nhóm một tệp)   schemas/ (Pydantic)
   ↓
core/ (config, database, migrations, local_time, mailer, xlsx, integrations)
```

- Route chỉ khai báo: decorator, chữ ký (schema trong `app/schemas`, quyền bằng `Depends(current_user | admin_user | optional_user)` hoặc `allow(...)`), docstring, rồi gọi một hàm trong `services/`. Được giữ ở route phần thuộc HTTP: đọc `UploadFile` qua `read_image`, trả `Response`/tệp/redirect, `run_in_threadpool`, đổi lỗi thành `HTTPException`; 31/219 route (17/12/2026, ví dụ `report.xlsx`, `recommendations/{method}`, `image-search`, `/api/auth/sessions`) còn vài bước như vậy, chưa chuyển. Không truy vấn DB trong `routes/` (không `db.*`, không import `sqlalchemy` ngoài `Session`, không import `app.models`); mỗi tệp route ≤ 600 dòng.
- Endpoint quản trị mới: thêm vào `routes/admin/<nhóm>.py` theo nhóm quyền đầu tiên khai báo trong `allow(...)` (mỗi nhóm của thanh bên một tệp), logic ở `services/admin/<nhóm>.py`. Endpoint công khai: `routes/shop/<khu>.py` + `services/shop/<khu>.py`. Router mới phải được thêm vào `ROUTERS` của `routes/admin/__init__.py` hoặc `routes/shop/__init__.py` (thứ tự include quyết định route nào khớp trước).
- Logic dùng lại ở ≥ 2 nơi → đưa vào `services/`, `repositories/` hoặc `ai/`, không copy giữa các route.
- `services`, `repositories`, `ai`, `models`, `schemas`, `core` không import từ `app/routes/*` (kể cả import trong hàm); `core` không import `services`; `tests/test_architecture.py` kiểm tra điều này. `models` không import `services`. Không tạo vòng import.
- Import đặt ở đầu tệp. Import trong hàm chỉ cho thư viện nặng (torch, transformers, sklearn) hoặc để tránh vòng import, mỗi chỗ có comment lý do. Hàm mà test thay bằng `monkeypatch` thì gọi qua module (`content_recommender.load_embeddings(...)`, `photo_search.image_search`) để bản thay có tác dụng.
- Serialize sản phẩm luôn qua `repositories.catalog.serialize_product`; lấy catalog đang bán qua `active_products`.
- Ghi tương tác luôn qua `services.recommendation.interactions.record` (giữ trọng số `WEIGHTS` và debounce 30 phút).
- Tác vụ AI nặng (embedding, CF, evaluation) chạy qua `ModelRun` + background thread + `_job_lock` trong `services/admin/ai.py`; không chạy CLIP cho cả catalog trong request thường.
- Encoder CLIP nạp lười một lần (`get_encoder()`); import torch/transformers bên trong hàm để app khởi động không cần torch.

## Database

- PostgreSQL là database chính; code vẫn phải chạy được trên SQLite vì test mặc định dùng nó. Không viết SQL chỉ một bên hiểu (ví dụ `MAX(a, b)`, `PRAGMA`). Truy vấn cần thứ tự ổn định phải có `order_by`: PostgreSQL không đảm bảo thứ tự nếu thiếu.
- Thêm bảng/cột: khai báo trong tệp nhóm của `app/models/` (`account`, `catalog`, `commerce`, `inventory`, `content`, `recommendation`) và re-export ở `app/models/__init__.py`, **và** thêm revision Alembic idempotent trong `db_migrations/versions/` (DB local đã tồn tại; `create_all` không thêm cột). `migrate()` trong `app/core/migrations.py` chỉ giữ các ALTER cũ, không thêm vào đó nữa. DB mới chỉ được `stamp head`, nên revision phải bỏ qua nếu cột/bảng đã có.
- Không xóa/đổi tên cột đang dùng nếu không có plan được duyệt.
- Thay đổi tồn kho/đơn hàng phải nằm trong cùng transaction, có điều kiện (xem `place_order` trong `services/shop/orders.py`).

## Frontend

- Giao diện chính là React 19 + TypeScript + Vite trong `frontend/` (build → `backend/app/static/dist/`, template `react.html`). Route trang mới phải thêm cả ở `app/routes/pages.py` (thêm decorator `@router.get` trên hàm `page`) và trong `frontend/src/App.tsx`. Sửa `frontend/src` thì chạy `npm run build` và commit `backend/app/static/dist`.
- Gốc `frontend/src/` chỉ giữ `main.tsx`, `App.tsx`, `context.tsx`, `types.ts`. Tệp mới vào đúng thư mục: gọi API → `api/`, tiện ích thuần → `lib/` (`lib/admin/` cho quản trị), hằng số nghiệp vụ → `constants/`, JSON sinh bởi script → `data/`, thành phần dùng chung → `components/` (`components/admin/`), hook → `hooks/`; `pages/` chỉ chứa trang.
- Trạng thái dùng chung (user, giỏ, yêu thích, modal, toast) ở `frontend/src/context.tsx`; gọi API qua `frontend/src/api/api.ts`; dữ liệu trang qua `useAsync`. Markup/class/`data-*` giữ nguyên như bản cũ vì CSS và script QA dựa vào chúng.
- Giao diện JS thuần cũ trong `app/static/js/` chỉ còn là dự phòng (`FRONTEND=legacy` hoặc chưa có build). Không phát triển tính năng mới ở đó, trừ sửa lỗi để dự phòng không hỏng.
- Không thêm CDN script. Font và ảnh phục vụ cục bộ; CSS dùng chung ở `app/static/css`.

## Dependencies & contracts

- Không thêm package vào `requirements.txt` khi chưa được đồng ý; ưu tiên thư viện đã có (numpy, scipy, sklearn, pandas, Pillow).
- Contract công khai = đường dẫn `/api/...`, tên field JSON, status code, cookie `hyma_session`. Đổi phải có plan + cập nhật `frontend/src` (và `app.js` dự phòng) và test.
