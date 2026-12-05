---
title: Backlog quản trị đợt L, phần 2: danh mục cha/con (#17), bộ sưu tập (#18)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt L trong backlog đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md]
---

# Đợt L, phần 2: danh mục cha/con và bộ sưu tập

## 1. Business objective
- **Danh mục cha/con:** gom danh mục thành cây hai tầng, ví dụ "Áo" gồm Áo thun, Áo sơ mi, Áo khoác. Lọc theo danh mục cha thì ra cả hàng của các danh mục con.
- **Bộ sưu tập:** chủ shop tự tạo bộ sưu tập (lookbook) gồm tên, ảnh bìa, mô tả và danh sách sản phẩm có thứ tự. Mỗi bộ có trang riêng ở cửa hàng.

## 2. Problem statement (kiểm tra 05/12/2026)
- `categories` chỉ có `id`, `name` (unique), `description`, không có cột cha.
- Menu cửa hàng (`components/Layout.tsx`) và bộ lọc nhóm dùng `category_group(name)` (`repositories/catalog.py`), đoán loại đồ theo **tên** danh mục. Cách này không đổi khi có cột cha.
- `app/ai/outfit.py` và `image_search.py` dùng `category_id` và `category_group`. Chỉ thêm cột cha thì không ảnh hưởng.
- Mega menu "Bộ sưu tập" hiện chỉ có link lọc (mới, bán chạy, mùa), chưa có bộ sưu tập thật. Route `/bo-suu-tap` chưa có.

## 3. User stories
- Là quản trị viên, tôi đặt "Áo thun" làm con của "Áo", để khách bấm "Áo" thấy mọi loại áo.
- Tôi tạo bộ sưu tập "Thu Đông 2026", chọn ảnh bìa, thêm 12 thiết kế, kéo sắp thứ tự, rồi bật hiển thị.
- Là khách, tôi mở bộ sưu tập từ menu và xem các thiết kế theo thứ tự chủ shop chọn.

## 4. Acceptance criteria
### #17 Danh mục cha/con
- [ ] Thêm cột `categories.parent_id` (nullable, FK `categories.id`, `ON DELETE SET NULL`).
  - Chỉ hai tầng: danh mục cha không được có cha. Không cho tự làm cha của chính mình (422).
  - Danh mục đã có con thì không được gán làm con (409).
- [ ] `TaxonomyIn` nhận thêm `parent_id` (chỉ cho `category`). `GET /api/categories` thêm `parent_id`, và `count` của danh mục cha gồm cả các con.
- [ ] `GET /api/products?category=<id cha>` lọc theo cha và mọi con. Lọc theo id con giữ như cũ.
- [ ] Xóa danh mục cha còn con thì trả 409. Quy tắc xóa danh mục đang có sản phẩm giữ như cũ.
- [ ] Nhập CSV: cột `parent` tùy chọn, là tên danh mục cha. Nếu chưa có thì tạo cha trước. Nếu tên không hợp lệ thì dòng đó báo lỗi rõ.
- [ ] Trang quản trị Danh mục hiện dạng cây: cha đậm, con thụt vào, có ô chọn danh mục cha khi sửa. Sidebar gỡ "Sắp có" ở "Danh mục cha, Danh mục con".
- [ ] Cửa hàng: trang `/san-pham` có bộ lọc danh mục theo cây (cha, rồi con). Mega menu **giữ nguyên bố cục** do chủ dự án chốt, chỉ dùng id cha nếu có.

### #18 Bộ sưu tập
- [ ] Bảng mới `collections`: `id`, `slug` (unique), `name`, `description`, `cover_image` (chỉ `/static/images|uploads`), `active`, `position`, `created_at`.
- [ ] Bảng mới `collection_products`: `collection_id`, `product_id`, `position`, unique cặp (collection, product).
- [ ] Endpoint quản trị:
  - `GET/POST /admin/collections`;
  - `PUT/DELETE /admin/collections/{id}`;
  - `PUT /admin/collections/{id}/products {product_ids:[…]}`: ghi cả danh sách theo thứ tự, tối đa 60 sản phẩm;
  - có nhật ký (`area` = `collection`).
- [ ] Endpoint công khai:
  - `GET /api/collections`: chỉ bộ đang bật, có ít nhất 1 sản phẩm đang bán;
  - `GET /api/collections/{slug}`: sản phẩm đang bán theo thứ tự, qua `serialize_product`. Không có hoặc đang tắt thì 404.
- [ ] Trang `/bo-suu-tap` và `/bo-suu-tap/:slug`: thêm route ở cả `app/main.py` và `frontend/src/App.tsx`. Trang chi tiết có ảnh bìa, mô tả, lưới sản phẩm.
- [ ] Mega menu "Bộ sưu tập" thêm cột liệt kê tối đa 4 bộ đang bật. Bố cục cũ giữ nguyên.
- [ ] Trang quản trị `/quan-tri/bo-suu-tap`:
  - danh sách, form tạo/sửa, chọn ảnh bìa (tải lên qua `/api/admin/uploads` có sẵn);
  - tìm và thêm sản phẩm, sắp thứ tự bằng nút lên/xuống (không thêm thư viện kéo thả).
- [ ] Không seed bộ sưu tập nào vào DB thật. Test tự tạo dữ liệu.

## 5. Functional requirements
- FR1: `repositories/catalog.py` thêm `category_ids_with_children(db, id)`, dùng chung cho `products()` và `count`.
- FR2: `app/services/collections.py` (mới): tạo slug từ tên (bỏ dấu, giống `services/search.py`), kiểm tra ảnh bìa, ghi lại danh sách sản phẩm.
- FR3: ảnh bìa dùng chung regex đường dẫn của `ProductIn.thumbnail`.
- FR4: Thư viện media (`services/media.py`) tính cả `collections.cover_image` khi xét "đang dùng".

## 6. Non-functional requirements
- PostgreSQL và SQLite: lọc theo cha bằng `IN (…)`, không dùng CTE đệ quy (chỉ hai tầng).
- Hiệu năng: `GET /api/collections/{slug}` một truy vấn cho sản phẩm.
- Giao diện: AA hai giao diện, chữ ≥ 11px, 390 / 1440.

## 7. Architecture impact
- models: cột `categories.parent_id`, bảng `collections`, `collection_products`. Alembic: 2 revision idempotent.
- routes:
  - `admin.py`: taxonomy và collections;
  - `api.py`: categories, products, collections mới;
  - `main.py`: route SPA `/bo-suu-tap`, `/bo-suu-tap/{slug}`.
- services: `collections.py` (mới), `catalog_import.py`, `media.py`.
- Không đổi `app/ai/` và không đổi CLIP.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Sửa | `POST/PUT /admin/taxonomy/category`: thêm `parent_id` tùy chọn | Có |
| Sửa | `GET /api/categories`: thêm `parent_id`; `count` của cha gồm con | Có (thêm field) |
| Sửa | `GET /api/products?category=`: id cha gồm cả con | Hành vi mở rộng |
| Mới | `GET/POST/PUT/DELETE /admin/collections…` | Có |
| Mới | `GET /api/collections`, `GET /api/collections/{slug}` | Có |
| Bảng/cột | `categories.parent_id`, `collections`, `collection_products` | Revision idempotent |

## 9. Affected files
- Backend: `app/models/__init__.py`, `db_migrations/versions/` (2), `app/schemas/__init__.py`, `app/repositories/catalog.py`, `app/services/{collections,catalog_import,media}.py`, `app/routes/{admin,api}.py`, `app/main.py`.
- Frontend:
  - `App.tsx`, `pages/Collections.tsx` (mới), `pages/Catalog.tsx` (bộ lọc cây), `components/Layout.tsx` (cột mega menu);
  - `pages/admin/` gồm Danh mục và `Collections.tsx` (mới), `Admin.tsx`, `adminUi.tsx`;
  - `types.ts`.
- Test: `tests/test_admin_l2.py`, vitest cho cây danh mục. Docs: README, overview, ui-guidelines, backlog.

## 10. Implementation steps
1. Cột `parent_id` và revision, rồi backend, CSV và test, rồi trang Danh mục và bộ lọc cửa hàng.
2. Bảng bộ sưu tập và revision, rồi service, endpoint và test, rồi trang quản trị, trang cửa hàng, mega menu.
3. Sidebar, docs, Playwright trên 8012 (khách và quản trị), e2e.
4. `alembic upgrade head` trên DB thật chỉ khi chủ dự án đồng ý.

## 11. Testing strategy
- Danh mục:
  - cây hai tầng; từ chối ba tầng hoặc vòng;
  - lọc theo cha ra hàng của con;
  - `count` đúng;
  - xóa cha còn con thì 409;
  - CSV có cột `parent`.
- Bộ sưu tập:
  - slug unique, tên trùng thì thêm hậu tố;
  - thứ tự được giữ;
  - sản phẩm ngừng bán bị ẩn khỏi trang khách;
  - bộ đang tắt thì 404;
  - ảnh bìa ngoài `images/uploads` thì 422;
  - khách gọi endpoint quản trị thì 403.
- Media: ảnh bìa bộ sưu tập được tính "đang dùng".

## 12. Risks
| Rủi ro | Giảm thiểu |
| --- | --- |
| Gán cha sai làm lọc ra quá nhiều | Cây hiện rõ trong quản trị; chỉ hai tầng |
| Mega menu do chủ dự án chốt bị vỡ | Chỉ thêm một cột, giữ bố cục; kiểm 1440/390 |
| Thêm route trang mới trùng link cũ | `/bo-suu-tap` chưa dùng (đã kiểm `App.tsx`) |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build; trình duyệt 2 cỡ; e2e; docs.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm trong đợt L | Chủ dự án |
| 05/12/2026 | Duyệt plan, làm lần lượt L1 → L2 → L4 → L3 → L5 | Chủ dự án |
| — | Hai tầng danh mục là đủ | Đề xuất |
| — | Sắp thứ tự bằng nút lên/xuống, không thêm thư viện kéo thả | Đề xuất (AGENTS §6.1) |

## Progress log
- 2026-12-05: tạo plan (draft).
- 2026-12-05: xong.
  - Revision 0018 (`categories.parent_id`, SQL thô để khóa ngoại đi cùng cột trên cả SQLite) và 0019 (`collections`, `collection_products`). Chưa chạy trên DB thật `hyma`: đợi chủ dự án đồng ý.
  - Backend: `repositories/catalog.py` (`category_ids_with_children`, `parent_problem`), `services/collections.py` (mới), taxonomy và endpoint bộ sưu tập cuối `routes/admin.py`, `api.py` (categories, products, collections), `main.py` (route SPA), `catalog_import.py` (cột `parent`), `media.py` (ảnh bìa đang dùng), `admin_ops.purge_product` (bỏ khỏi bộ sưu tập).
  - Khác plan / làm rõ:
    - endpoint taxonomy giữ đường dẫn cũ `/admin/taxonomy/categories` (plan ghi `category`);
    - đổi tên bộ sưu tập giữ nguyên slug để link cũ còn chạy;
    - nhập CSV không di chuyển danh mục đã có (chỉ ghi chú), chỉ đặt cha cho danh mục mới;
    - mega menu "Sản phẩm" không đổi (vẫn xếp theo loại đồ); chỉ menu "Bộ sưu tập" thêm cột;
    - sidebar: "Collections" / "Lookbook" đổi thành "Tất cả bộ sưu tập" / "Đang hiển thị" (chuỗi giao diện tiếng Việt).
  - Frontend: `format.categoryTree`, `pages/admin/Collections.tsx`, `pages/Collections.tsx` (mới); Danh mục, ô lọc catalog, menu, sidebar.
  - Kiểm chứng:
    - pytest 241 passed, 5 skipped (thêm `tests/test_admin_l2.py`, 7 test, gồm test revision trên DB cũ);
    - vitest 70/70 (thêm `categoryTree.test.ts`); typecheck, oxlint, ruff sạch; build;
    - Playwright trên server cô lập 28/28 (desktop 1440 sáng, điện thoại 390 tối; không lỗi JS, không tràn ngang). Không thử tải ảnh bìa trong trình duyệt vì server cô lập dùng chung thư mục uploads thật; phần này có test pytest.
