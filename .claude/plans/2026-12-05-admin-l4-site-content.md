---
title: Backlog quản trị đợt L, phần 4: nội dung trang chủ, banner, menu, footer (#22), bài viết (#23)
status: done
created: 2026-12-05
owner: chủ dự án ("làm tiếp đợt L trong backlog đi", 05/12/2026)
related: [2026-12-05-admin-backlog.md, 2026-12-05-admin-backlog-m.md]
---

# Đợt L, phần 4: nội dung website

## 1. Business objective
Chủ shop sửa được chữ và ảnh quảng bá trên cửa hàng, và viết bài Cảm hứng (Journal) mà không cần sửa code.

## 2. Problem statement (kiểm tra 05/12/2026)
- Các phần sau đang viết cứng trong React:
  - dải thông báo chạy (`TICKER`, `components/Layout.tsx:29-36`);
  - banner chiến dịch 3 ảnh (`SLIDES`, `components/CampaignHero.tsx:16-40`);
  - link chính sách ở footer (`FOOTER_POLICIES`, `Layout.tsx:410`);
  - mega menu (`Layout.tsx:57-130`).
- Bố cục trang chủ (vòng 3D, cửa sổ danh mục, Shop the Look…) là thiết kế chủ dự án đã chốt, nhiều chỗ ghi "Kept by the owner".
- Bài viết là dict cứng `ARTICLES` (3 bài) trong `app/routes/storefront.py`. `GET /api/journal`, `GET /api/journal/{slug}` đọc dict đó.

## 3. User stories
- Là quản trị viên, tôi sửa các câu trong dải thông báo, đổi ảnh, tiêu đề và nút của banner chiến dịch, và sửa link chính sách ở footer.
- Tôi viết bài Cảm hứng mới gồm tiêu đề, chuyên mục, ảnh bìa, mở bài, các đoạn có tiêu đề, nút dẫn tới sản phẩm. Tôi lưu nháp rồi mới đăng.

## 4. Acceptance criteria
### #22 Trang chủ, banner, menu, footer
- [ ] Phạm vi chỉnh được:
  - dải thông báo: 3–10 câu, mỗi câu có link;
  - banner chiến dịch: 1–5 ảnh. Mỗi ảnh có ảnh, chữ thay thế, kicker, tiêu đề, chữ nhấn, mô tả, 2 nút, tối đa 3 thẻ "Trong ảnh";
  - link chính sách ở footer: 3–8 link.
- [ ] **Không** chỉnh được bố cục trang chủ và mega menu, vì đó là thiết kế đã chốt (xem Decisions). Sidebar ghi rõ "Menu" là chưa làm.
- [ ] Lưu trong bảng `settings` có sẵn, khóa `site_content`. **Không thêm bảng.**
- [ ] Giá trị mặc định là đúng nội dung đang viết cứng, đặt trong **một** file JSON dùng chung `app/services/site_content_default.json`:
  - backend đọc file đó;
  - frontend import nó làm giá trị tạm khi chưa tải xong, giống cách `segment_cases.json` dùng chung;
  - trang không nháy và không có hai bản nội dung.
- [ ] Endpoint:
  - `GET /api/site-content` (công khai);
  - `GET/PUT /admin/site-content`: validate độ dài; link nội bộ chỉ nhận đường dẫn bắt đầu bằng `/`, không nhận `//` hay `javascript:`; ảnh chỉ trong `/static/images|uploads`;
  - `POST /admin/site-content/reset` (về mặc định);
  - nhật ký `area` = `content`.
- [ ] Trang `/quan-tri/noi-dung`:
  - 3 tab Dải thông báo / Banner / Footer;
  - thêm, xóa, đổi thứ tự bằng nút lên/xuống;
  - chọn ảnh banner bằng tải lên (`/api/admin/uploads`) hoặc từ ảnh sẵn có;
  - xem trước banner ở cỡ desktop.
- [ ] `services/media.py` tính ảnh banner là "đang dùng".

### #23 Bài viết
- [ ] Bảng mới `articles`:
  - `id`, `slug` (unique), `title`, `category`, `image`, `minutes`, `intro`;
  - `sections` (JSON: danh sách `{heading, text}`, chữ thuần), `cta`, `href`;
  - `status` (`draft` / `published`), `published_at`, `created_by_name`, `updated_at`.
- [ ] Ba bài hiện có được đưa vào bảng **một lần** khi bảng trống, bằng hàm `ensure_articles` gọi lúc khởi động (giống `ensure_demo_vouchers`). Nội dung giữ nguyên chữ.
- [ ] `GET /api/journal` và `GET /api/journal/{slug}` giữ **đúng field cũ**, chỉ trả bài `published`, mới nhất trước. Bài nháp thì 404 với khách.
- [ ] Endpoint quản trị:
  - `GET/POST /admin/articles`, `PUT/DELETE /admin/articles/{id}`, `POST /admin/articles/{id}/publish|unpublish`;
  - slug tự tạo từ tiêu đề (bỏ dấu) và sửa được;
  - nhật ký `area` = `content`.
- [ ] Trình soạn thảo:
  - ô tiêu đề, chuyên mục (chọn từ chuyên mục có sẵn hoặc gõ mới), ảnh bìa, mở bài;
  - các đoạn (tiêu đề và nội dung, thêm, xóa, đổi thứ tự), nút dẫn;
  - **chữ thuần, không HTML** (React tự escape, không dùng `dangerouslySetInnerHTML`);
  - xem trước giống trang bài viết.
- [ ] Trang `/quan-tri/bai-viet` (danh sách, lọc nháp/đã đăng, lọc chuyên mục). Sidebar gỡ "Sắp có" ở "Danh sách bài viết" và "Danh mục bài viết" (danh mục là bảng đếm bài theo chuyên mục, đổi tên chuyên mục cho mọi bài).

## 5. Functional requirements
- FR1: `services/site_content.py` (mới): `read`, `save`, `reset`, `validate_link`, `validate_image`.
- FR2: `services/articles.py` (mới): `ensure_articles`, `serialize_article` (field giống `ARTICLES` cũ), slug.
- FR3: `storefront.py` đọc từ bảng; dict `ARTICLES` chuyển thành dữ liệu khởi tạo trong `services/articles.py`.

## 6. Non-functional requirements
- **Bảo mật:**
  - không nhận HTML;
  - link chặn `javascript:` và link ra ngoài (trừ khi chủ dự án muốn cho link ngoài, xem Decisions);
  - ảnh chỉ trong thư mục cho phép.
- **Giao diện cửa hàng không đổi** khi chưa sửa gì. So ảnh chụp trang chủ trước và sau trên server cô lập.
- AA hai giao diện, chữ ≥ 11px, 390 / 1440.

## 7. Architecture impact
- models: bảng `articles`. Alembic: 1 revision. #22 dùng `settings`, không đổi schema.
- routes:
  - `api.py` hoặc `storefront.py`: `GET /api/site-content`, journal đọc DB;
  - `admin.py`: thêm khoảng 9 endpoint.
- `app/main.py` lifespan gọi `ensure_articles`.
- Frontend: `Layout.tsx` (ticker, footer), `CampaignHero.tsx` đọc `useSiteContent()` (giống `useStoreInfo`); `Journal.tsx` không đổi contract.

## 8. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Mới | `GET /api/site-content`, `GET/PUT /admin/site-content`, `POST /admin/site-content/reset` | Có |
| Sửa | `GET /api/journal[/{slug}]`: đọc DB, cùng field | Có |
| Mới | `/admin/articles…` | Có |
| Bảng | `articles`; khóa `settings['site_content']` | Revision idempotent |

## 9. Affected files
- Backend: models, 1 revision, schemas, `services/{site_content,articles,media}.py`, `site_content_default.json`, `routes/{storefront,admin,api}.py`, `main.py`.
- Frontend: `siteContent.ts` (mới), `components/{Layout,CampaignHero}.tsx`, `pages/admin/Content.tsx` (mới), `Admin.tsx`, `adminUi.tsx`, `types.ts`.
- Test: `tests/test_admin_l4.py`, vitest kiểm giá trị mặc định khớp JSON. Docs.

## 10. Implementation steps
1. #22:
   - chuyển hằng số sang JSON mặc định; cửa hàng đọc JSON và hiển thị y như cũ (chụp so sánh);
   - endpoint và test;
   - trang quản trị.
2. #23: model, revision, `ensure_articles`; journal đọc DB (test cũ của journal phải qua); endpoint quản trị và test; trình soạn thảo.
3. Sidebar, docs, Playwright trên 8012: sửa ticker và banner, khách thấy; viết bài nháp rồi đăng, khách thấy; e2e.
4. `alembic upgrade head` trên DB thật chỉ khi chủ dự án đồng ý.

## 11. Testing strategy
- Nội dung:
  - chưa lưu thì trả mặc định;
  - lưu xong `GET /api/site-content` đổi;
  - link `javascript:` hoặc `//x` thì 422;
  - ảnh ngoài thư mục thì 422;
  - reset về mặc định;
  - khách gọi endpoint quản trị thì 403.
- Bài viết:
  - 3 bài cũ có sẵn với đúng nội dung;
  - bài nháp không hiện và trả 404 với khách;
  - đăng xong thì hiện;
  - slug trùng thì thêm hậu tố;
  - `<script>` lưu như chữ và hiện đã escape.

## 12. Risks
| Rủi ro | Giảm thiểu |
| --- | --- |
| Đổi trang chủ đã chốt | Chỉ chỉnh chữ và ảnh của 3 khối, không chỉnh bố cục; chụp so sánh |
| Hai nguồn nội dung mặc định lệch nhau | Một file JSON dùng chung |
| Nội dung độc hại | Chữ thuần, escape, chặn link lạ |

## 13. Definition of Done
- [ ] Acceptance criteria đạt; pytest, vitest, typecheck, lint, ruff sạch; build; trình duyệt 2 cỡ; e2e; docs.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm trong đợt L | Chủ dự án |
| 05/12/2026 | Duyệt plan, làm lần lượt L1 → L2 → L4 → L3 → L5 | Chủ dự án |
| — | Không chỉnh bố cục trang chủ và mega menu, chỉ chữ và ảnh của dải thông báo, banner, footer | Đề xuất (giữ thiết kế đã chốt) |
| — | Chỉ cho link nội bộ trong nội dung | Đề xuất |

## Progress log
- 2026-12-05: tạo plan (draft).
- 2026-12-05: xong.
  - Revision 0020 (`articles`). Chưa chạy trên DB thật `hyma`: revision 0016–0020 tự chạy khi server thật khởi động lại (`upgrade_database` trong lifespan), rồi `ensure_articles` thêm 3 bài đầu.
  - Backend: `services/site_content.py` + `site_content_default.json`, `services/articles.py` (3 bài đầu nguyên văn, slug, kiểm ảnh), model `Article`, schema `SiteContentIn`, `ArticleIn`, `ArticleCategoryIn` (`InternalHref`: chỉ đường dẫn nội bộ), endpoint cuối `routes/admin.py`, `GET /api/site-content` trong `api.py`, journal trong `storefront.py` đọc DB (bỏ dict `ARTICLES`), `media.py` (ảnh banner và ảnh bìa bài viết là đang dùng).
  - Khác plan / làm rõ:
    - thêm `PUT /admin/article-categories` để đổi tên chuyên mục (chuyên mục là chữ của từng bài, không có bảng riêng);
    - khung xem trước banner trong quản trị chỉ gần giống banner thật, vì CSS banner chỉ áp dụng trên cửa hàng (`body.studio`);
    - khung cắt ảnh banner gắn với đường dẫn ảnh (`FRAMES` trong `CampaignHero.tsx`);
    - sidebar "Trang chủ" mở tab Dải thông báo; "Menu" vẫn "Sắp có".
  - Frontend: `siteContent.ts`, `pages/admin/Content.tsx` (mới); `Layout.tsx`, `CampaignHero.tsx`, `JournalCard.tsx`, `Journal.tsx`, `Admin.tsx`, `adminUi.tsx`, `Dashboard.tsx` (khu vực nhật ký `content`).
  - Kiểm chứng:
    - pytest 247 passed, 5 skipped (thêm `tests/test_admin_l4.py`, 7 test);
    - vitest 73/73 (thêm `siteContent.test.ts`); typecheck, oxlint, ruff sạch; build;
    - Playwright trên server cô lập 34/34 (desktop 1440 sáng, điện thoại 390 tối; không lỗi JS, không tràn ngang). Không tải ảnh lên trong trình duyệt vì server cô lập dùng chung thư mục uploads thật.
