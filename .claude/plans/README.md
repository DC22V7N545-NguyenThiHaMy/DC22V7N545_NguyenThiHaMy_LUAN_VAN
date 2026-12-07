# Plans

Kế hoạch triển khai trước khi code. Đây là **quy ước của dự án**; Claude Code không tự đọc thư mục này
(khác với plan mode built-in) — skill `feature-planning`/`feature-implementation` chủ động đọc/ghi.

## Khi nào cần plan

| Cần | Không cần |
| --- | --- |
| Feature mới nhiều file; đổi schema DB; đổi contract API; refactor lớn; đổi thuật toán gợi ý/đánh giá | Sửa lỗi nhỏ rõ nguyên nhân, đổi chữ, CSS cục bộ, thêm test |

## Quy ước

- Tên file: `YYYY-MM-DD-<slug>.md`, ví dụ `2026-10-25-wishlist-sharing.md`.
- Tạo từ [templates/feature-plan.md](templates/feature-plan.md).
- Frontmatter `status`:

| status | Ý nghĩa | Ai đổi |
| --- | --- | --- |
| `draft` | Đề xuất, **chưa phải quyết định** | AI tạo |
| `approved` | Người dùng đã đồng ý; được phép triển khai | Chỉ đổi sau khi người dùng xác nhận rõ ràng |
| `in-progress` | Đang triển khai | AI |
| `done` | Đã triển khai + test + docs | AI, kèm kết quả test |
| `rejected` / `superseded` | Không làm / bị thay bởi plan khác (ghi link) | Người dùng hoặc AI theo chỉ đạo |

- Quyết định đã chốt ghi ở mục "Decisions" trong plan, kèm ngày. AI phải tôn trọng mục này khi triển khai.
- Không xóa plan cũ; đổi status.

## Plans hiện có

| Plan | Status |
| --- | --- |
| [2026-12-06-assistant-conversation.md](2026-12-06-assistant-conversation.md) | done |
| [2026-10-25-auth-redesign.md](2026-10-25-auth-redesign.md) | done |
| [2026-10-26-modernization.md](2026-10-26-modernization.md) | done |
| [2026-11-02-postgresql-migration.md](2026-11-02-postgresql-migration.md) | done (pytest PG chờ đổi chủ schema `hyma_test`) |
| [2026-11-02-user-avatar.md](2026-11-02-user-avatar.md) | done |
| [2026-11-11-diversity-and-image-filters.md](2026-11-11-diversity-and-image-filters.md) | done |
| [2026-11-20-product-season.md](2026-11-20-product-season.md) | done |
| [2026-12-01-admin-delete-and-users.md](2026-12-01-admin-delete-and-users.md) | done |
| [2026-12-01-stock-receipts-and-sales-stats.md](2026-12-01-stock-receipts-and-sales-stats.md) | done |
| [2026-12-01-unslop-polish.md](2026-12-01-unslop-polish.md) | done |
| [2026-12-02-report-days-in-vietnam-time.md](2026-12-02-report-days-in-vietnam-time.md) | done |
| [2026-12-02-shop-assistant-chatbot.md](2026-12-02-shop-assistant-chatbot.md) | done |
| [2026-12-02-frontend-libraries.md](2026-12-02-frontend-libraries.md) | done |
| [2026-12-03-admin-dashboard-charts.md](2026-12-03-admin-dashboard-charts.md) | done |
| [2026-12-03-account-small-apis.md](2026-12-03-account-small-apis.md) | done (05/12/2026) |
| [2026-12-03-account-addresses-returns-points.md](2026-12-03-account-addresses-returns-points.md) | done (A, B, C, 05/12/2026) |
| [2026-12-05-admin-backlog.md](2026-12-05-admin-backlog.md) | done (#16 ẩn) |
| [2026-12-05-admin-backlog-m.md](2026-12-05-admin-backlog-m.md) | done |
| [2026-12-05-admin-l1-stock-reviews.md](2026-12-05-admin-l1-stock-reviews.md) | done |
| [2026-12-05-admin-l2-categories-collections.md](2026-12-05-admin-l2-categories-collections.md) | done |
| [2026-12-05-admin-l3-sales-campaigns.md](2026-12-05-admin-l3-sales-campaigns.md) | done |
| [2026-12-05-admin-l4-site-content.md](2026-12-05-admin-l4-site-content.md) | done |
| [2026-12-05-admin-l5-roles.md](2026-12-05-admin-l5-roles.md) | done |
| [2026-12-05-admin-settings-reconciliation.md](2026-12-05-admin-settings-reconciliation.md) | done |
| [2026-12-05-admin-l6-suppliers-menu-pages.md](2026-12-05-admin-l6-suppliers-menu-pages.md) | done |
| [2026-12-05-change-email.md](2026-12-05-change-email.md) | done |
| [2026-12-05-session-list.md](2026-12-05-session-list.md) | done |
| [2026-12-05-assistant-claude-api.md](2026-12-05-assistant-claude-api.md) | done (chưa thử với khóa thật) |
| [2026-12-05-multi-process.md](2026-12-05-multi-process.md) | draft (chỉ đánh giá) |
| [2026-12-07-two-roles-compact.md](2026-12-07-two-roles-compact.md) | approved (D1–D7 đã chốt, đã kiểm thử cô lập, chờ duyệt ghi vào `hyma`) |
| [2026-12-07-two-roles-acceptance-follow-up.md](2026-12-07-two-roles-acceptance-follow-up.md) | approved (Q1–Q3, P0–P4 đã kiểm thử cô lập, chờ duyệt ghi vào `hyma`) |
