# AGENTS.md — HỲ.MA

Hướng dẫn chung cho mọi AI coding agent (Claude Code, Codex, ChatGPT có quyền đọc repo).
Đây là **nguồn sự thật duy nhất** về quy tắc dự án. `CLAUDE.md` import file này; đừng chép lại nội dung sang nơi khác.

## 1. Dự án là gì

HỲ.MA là **đồ án / luận văn**: website thời trang giao diện tiếng Việt kèm hệ gợi ý cá nhân hóa
(Collaborative Filtering + CLIP + Hybrid) và tìm kiếm bằng ảnh. Chạy local trên Windows, một tiến trình.

Mục tiêu nghiệp vụ (theo README): trình diễn luồng mua sắm hoàn chỉnh (catalog → giỏ → đặt hàng **mô phỏng**),
gợi ý có lý do minh bạch, và **đánh giá có kiểm soát** ba phương pháp gợi ý (Precision/Recall/NDCG/Hit Rate/Coverage).
Dữ liệu seed, đơn hàng, thanh toán là mô phỏng và phải luôn được gắn nhãn như vậy.

## 2. Tech stack (đã xác minh từ code)

| Lớp | Công nghệ |
| --- | --- |
| Backend | Python 3.11–3.13 (khuyến nghị 3.13; test đã chạy trên 3.11 và 3.13), FastAPI, Uvicorn, Pydantic v2 + pydantic-settings |
| Database | PostgreSQL 17 (database `hyma`, driver `psycopg`) qua SQLAlchemy 2.0 (`Mapped`/`mapped_column`); SQLite (WAL, foreign keys ON) vẫn được hỗ trợ, là mặc định khi chạy test |
| Auth | Argon2 (argon2-cffi), session token ngẫu nhiên lưu SHA-256 trong DB, cookie `hyma_session` HttpOnly |
| AI | NumPy, SciPy CSR, scikit-learn cosine; item-CF, ALS (`backend/app/ai/als.py`, NumPy thuần), CLIP `openai/clip-vit-base-patch32` (mặc định) hoặc SigLIP/SigLIP 2 qua `CLIP_MODEL`, PyTorch + transformers trên CPU |
| Frontend | React 19 + TypeScript + Vite + react-router trong `frontend/` (thư viện giao diện từ 02/12/2026: lucide-react cho biểu tượng, Recharts cho biểu đồ quản trị, Embla Carousel cho slider sản phẩm trang chủ), build ra `backend/app/static/dist/` (đã commit) và phục vụ qua `backend/app/templates/react.html`; CSS thuần dùng chung ở `backend/app/static/css`. JS thuần cũ (`base.html` + `backend/app/static/js/`) là **phương án dự phòng**: tự dùng khi chưa có build hoặc đặt `FRONTEND=legacy` |
| Test | pytest + FastAPI TestClient; Playwright (tùy chọn, dev) cho QA trình duyệt |
| Migration | Alembic (`backend/alembic.ini`, `backend/db_migrations/`) chạy sau `create_all` + `migrate()` cũ qua `upgrade_database()` |
| Đóng gói / CI | `backend/Dockerfile` + `docker-compose.yml` (CPU-only torch, Python 3.13; chạy thử được ngày 05/12/2026); GitHub Actions `.github/workflows/ci.yml` (xanh trên GitHub từ commit 47827ac, 05/12/2026) |
| Lint | ruff cho Python (`backend/ruff.toml`) và oxlint cho React/TS (`frontend/.oxlintrc.json`): chỉ luật bắt lỗi (import/biến thừa, tên chưa định nghĩa, luật hooks), không có luật style. **Không có formatter** |

## 3. Bản đồ mã nguồn

Gốc repo là thư mục chứa file này (có `.git`). Chi tiết: [docs/architecture/overview.md](docs/architecture/overview.md).

```text
backend/                Toàn bộ phần Python; chạy lệnh Python trong thư mục này. Đường dẫn app/…, scripts/…, data/… trong tài liệu tính từ đây
  app/main.py           FastAPI app, lifespan (`upgrade_database`), middleware CSRF/security headers, gắn các router
  app/core/             config (Settings đọc ../.env, ROOT = backend/), database (engine, SessionLocal, get_db), migrations (`migrate` ALTER cũ + `upgrade_database`), local_time, mailer, xlsx, integrations
  app/models/           SQLAlchemy models, mỗi nhóm một tệp (account, catalog, commerce, inventory, content, recommendation), re-export ở __init__.py
  app/schemas/          Pydantic input models, chia theo cùng các nhóm
  app/repositories/     catalog (serialize_product, active_products), orders, interactions
  app/services/         nghiệp vụ theo nhóm: accounts, catalog, commerce, inventory, content, assistant, recommendation (interactions: trọng số + debounce), demo (seed); shop/ và admin/ chứa logic của từng route
  app/routes/           khai báo endpoint, logic ở services/: auth.py (/api/auth), pages.py (địa chỉ trang, /thumb), shop/ (/api), admin/ (/api/admin, một tệp mỗi nhóm quản trị)
  app/ai/               collaborative_filtering, als, clip_encoder, content_recommender, hybrid_recommender, evaluation, image_search…
  app/static/css        CSS dùng chung cho cả giao diện React và bản cũ
  app/static/js         Giao diện JS thuần CŨ (dự phòng): app.js, experience.js, atelier.js, announcement.js
  app/static/dist       Bản build React (app.js) — sinh bởi `npm run build`, không sửa tay
  app/templates/        react.html (shell React), base.html (bản cũ)
  db_migrations/        Alembic (env.py, versions/); revision mới ở versions/
  scripts/              CLI dữ liệu/AI và QA trình duyệt (xem §5)
  tests/                pytest, DB tạm riêng (conftest.py)
  data/                 hyma.db (SQLite dự phòng), hyma-backup-*.db (bản sao lưu SQLite cũ), hyma.sql, embeddings/*.npz (không commit), raw/products.csv
  artifacts/            ảnh chụp QA + verification.md (có commit)
  .venv/                môi trường Python (không commit)
frontend/               Mã nguồn React/TypeScript: src/pages, src/components, src/hooks, src/api (gọi API), src/lib, src/constants, src/data, src/context.tsx
mobile/                 App Android (Capacitor) bọc giao diện web
docs/                   Kiến trúc, thiết kế, hướng dẫn, sơ đồ UML
.env                    Cấu hình, ở gốc repo (không commit; mẫu: .env.example)
```

## 4. Lệnh build / chạy / test

`start.ps1` chạy từ gốc repo; lệnh Python chạy trong `backend/`, lệnh giao diện trong `frontend/`. PowerShell:

```powershell
.\start.ps1                                           # (gốc repo) tạo backend\.venv nếu thiếu, init + seed DB, chạy :8010
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
.\.venv\Scripts\python.exe -m pytest -q               # ~2,5 phút, DB tạm, an toàn. Baseline 17/12/2026: 399 passed, 17 skipped
$env:RUN_CLIP_TESTS='1'; .\.venv\Scripts\python.exe -m pytest -q   # thêm test CLIP thật (cần cache model)
.\.venv\Scripts\python.exe -m ruff check .            # lint Python (chỉ bắt lỗi)
.\.venv\Scripts\python.exe -m ruff check ..\docs ..\mobile\scripts ..\.claude\hooks --config ruff.toml   # Python ngoài backend/
node --check app/static/js/app.js                     # chỉ cho giao diện JS cũ (dự phòng)
cd ..\frontend
npm ci; npm run typecheck; npm test; npm run build    # giao diện React (build ghi backend/app/static/dist)
npm run lint                                           # lint React/TS (oxlint)
```

Lint chỉ bắt lỗi, không đổi style. Không có formatter: **không chạy `ruff format`, black hay prettier lên repo**, và không dùng `--fix` với luật style — sẽ viết lại toàn bộ style hiện có. Kiểm tra trên trình duyệt có ghi dữ liệu thì dùng `scripts/browser_checks/` (server cô lập, không đụng database `hyma`).

## 5. Script có tác dụng phụ — hỏi trước khi chạy

| Script | Tác dụng |
| --- | --- |
| `seed_data.py`, `expand_demo.py`, `import_dataset.py` | Ghi vào database đang dùng (`DATABASE_URL`) |
| `migrate_sqlite_to_postgres.py` | Chép SQLite vào PostgreSQL trống; chỉ dùng một lần khi chuyển đổi |
| `generate_embeddings.py`, `train_cf.py`, `evaluate_models.py` | Ghi `data/embeddings/`, bảng model_runs/evaluations; CLIP tốn CPU, lần đầu tải model |
| `robustness_check.py` | Chỉ đọc DB; ghi (đè nếu cùng ngày) `artifacts/robustness-<ngày>.json` |
| `prepare_fashion_dataset.py`, `download_images.py` | Tải từ Internet, ghi đè ảnh trong `app/static/images/` |
| `*_qa.py`, `final_snapshots.py` | Cần server đang chạy + Chrome; ghi đè ảnh trong `artifacts/` (có commit) |
| `assign_seasons.py` | Mặc định chỉ đọc, ghi `data/seasons-<ngày>.csv`; `--apply <csv>` ghi cột `products.season` vào database đang dùng |
| `assign_warranty.py` | Mặc định chỉ đọc, ghi `data/warranty-<ngày>.csv` (30 ngày quần áo và phụ kiện, 90 giày và thắt lưng, 180 túi); `--apply <csv>` ghi cột `products.warranty_days` vào database đang dùng; `--orders` (đọc) / `--orders --apply <csv>` điền `order_items.warranty_days` còn trống bằng thời hạn của sản phẩm |
| `simulate_searches.py` | Mặc định chỉ đọc, in số lượt tìm sẽ tạo; `--apply` xóa rồi ghi lại các dòng `search_logs` mô phỏng (giữ lượt tìm thật) vào database đang dùng |
| `init_db.py`, `export_catalog.py`, `preprocess.py` | Ít rủi ro (create_all / xuất CSV) |

## 6. Quy tắc bắt buộc (tóm tắt — chi tiết trong `.claude/rules/`)

Đọc rule liên quan trước khi sửa:
[architecture](.claude/rules/architecture.md) · [code-style](.claude/rules/code-style.md) ·
[security](.claude/rules/security.md) · [testing](.claude/rules/testing.md) · [documentation](.claude/rules/documentation.md)

1. Giữ kiến trúc phân lớp hiện có: routes → services/repositories/ai → models. Không thêm framework hay dependency mới khi chưa được đồng ý.
2. Không đổi contract API (đường dẫn, tên field JSON, status code) hoặc schema DB mà không có plan được duyệt. Đổi schema phải thêm revision Alembic idempotent trong `backend/db_migrations/versions/` (`alembic revision --autogenerate -m "..."`, rồi kiểm tra `alembic check`) vì DB local đã tồn tại.
3. Chuỗi hiển thị cho người dùng (UI, thông báo lỗi HTTPException) bằng **tiếng Việt**; tên biến/hàm/comment bằng tiếng Anh như code hiện có.
4. Luôn lấy user từ session (`current_user`/`admin_user`), không tin ID do client gửi. Giữ nguyên middleware CSRF same-origin.
5. Không giả lập kết quả AI: thiếu embedding thì fallback có ghi `status` rõ ràng hoặc trả 503, như code hiện có.
6. Dữ liệu mô phỏng phải giữ cờ `simulated` / nhãn "mô phỏng".
7. Không tuyên bố "đã test/đã chạy" nếu chưa thực sự chạy; phân biệt lỗi có sẵn với lỗi mới phát sinh.

## 7. Quy trình làm việc

Áp dụng theo độ lớn của việc — không biến bước thừa thành thủ tục:

| Loại việc | Quy trình |
| --- | --- |
| Sửa nhỏ, rõ ràng (≤ 1–2 file, không đổi contract) | Đọc code liên quan → sửa → chạy test/kiểm tra phù hợp → báo cáo |
| Tính năng mới | Phân tích yêu cầu → tra reference → kiểm rule → **plan** trong `.claude/plans/` → chờ duyệt → triển khai → test → review → cập nhật docs → báo cáo |
| Refactor lớn / đổi schema / đổi API | Bắt buộc plan có đánh giá tác động và được người dùng duyệt (`status: approved`) |
| Thao tác nguy hiểm (xóa dữ liệu, ghi DB thật, git force, tải lại dataset) | Hỏi và chờ đồng ý rõ ràng trước |

- Plan: [.claude/plans/README.md](.claude/plans/README.md). Plan `draft` **không** phải quyết định cuối cùng.
- Tra cứu thay vì đoán: [.claude/reference/README.md](.claude/reference/README.md).

## 8. Tiêu chuẩn hoàn thành (Definition of Done)

Một việc chỉ được báo "xong" khi:

- [ ] Thay đổi nằm trong phạm vi yêu cầu/plan, không tự mở rộng.
- [ ] `pytest -q` đã chạy và kết quả được báo đúng (số passed/failed/skipped). Có thay đổi logic → có test mới hoặc giải thích vì sao không.
- [ ] File JS sửa qua `node --check`; file Python import được.
- [ ] Thay đổi UI: nêu rõ đã/chưa kiểm tra trên trình duyệt (desktop + mobile ~390 px).
- [ ] Docs liên quan (README, docs/, reference) đã cập nhật nếu hành vi hoặc kiến trúc thay đổi.
- [ ] Báo cáo cuối liệt kê: file đã sửa, lệnh đã chạy + kết quả, phần chưa kiểm chứng.

## 9. AI không được tự ý

- Xóa/ghi đè database `hyma`, `backend/data/*.db*` (hyma.db và các bản sao lưu), `backend/data/hyma.sql`, `backend/data/embeddings/`, `backend/app/static/images/`, `backend/app/static/uploads/`, `backend/artifacts/`.
- Sửa `.env` hoặc in giá trị bí mật; commit `.env`, DB, embeddings, uploads.
- `git push`, `git push --force`, `git reset --hard`, `git clean`, viết lại lịch sử; commit khi chưa được yêu cầu.
- Deploy lên bất kỳ môi trường nào; thêm thanh toán/vận chuyển thật.
- Tắt kiểm tra bảo mật (CSRF, auth, validate upload) hoặc xóa/skip test để "cho qua".
- Chạy formatter toàn repo, nâng cấp major dependency, đổi model CLIP.

## Ghi chú cho Codex / ChatGPT

- ChatGPT/Codex **không** tự đọc `CLAUDE.md`, `.claude/skills/` hay chạy hooks của Claude Code. Hãy đọc file này, rồi mở các file trong `.claude/rules/` và `.claude/skills/<tên>/SKILL.md` như tài liệu quy trình khi cần (ví dụ phân tích yêu cầu → đọc `.claude/skills/requirements-analysis/SKILL.md`).
- Các rào chắn tự động (chặn lệnh nguy hiểm, kiểm tra cú pháp) chỉ chạy trong Claude Code; ở môi trường khác bạn phải tự tuân thủ §5 và §9.
