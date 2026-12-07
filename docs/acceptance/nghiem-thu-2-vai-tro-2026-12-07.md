# Nghiệm thu hai vai trò HỲ.MA · 07/12/2026

Đối chiếu 15 tiêu chí ở mục 7 của tài liệu yêu cầu hai vai trò. Phạm vi triển khai theo kế hoạch bản gọn G0–G7 và quyết định D1–D7. Mốc trước thay đổi là commit `29dfbbb`. Kết quả dùng SQLite cô lập và PostgreSQL thử nghiệm riêng. Database `hyma` chỉ được đọc để sao lưu và xác minh số liệu. [Kế hoạch được duyệt](../../.claude/plans/2026-12-07-two-roles-compact.md) · [Báo cáo trước triển khai](https://github.com/DC22V7N545-NguyenThiHaMy/DC22V7N545_NguyenThiHaMy_LUAN_VAN/blob/f6565e6bac27bf5b09ed61c9fef31e78bc674d4e/BAO_CAO_KIEM_TRA_2_VAI_TRO.md)

Bản yêu cầu gốc được lưu trong `deadline_LUAN_VAN.zip`, tại `deadline_LUAN_VAN/yeu_cau_codex_2_vai_tro_web_thoi_trang.md`.

Mốc G0–G7 đạt **12/15**. Sau P0–P4, **15/15 tiêu chí đạt trên môi trường thử nghiệm**, với Google/Facebook mock và giao dịch VietQR mô phỏng trong quy trình đối soát thủ công. OAuth trực tiếp với hai nhà cung cấp còn chưa xác minh. [Kế hoạch bổ sung Q1–Q3](../../.claude/plans/2026-12-07-two-roles-acceptance-follow-up.md)

## 15 tiêu chí

| STT | Vai trò / nhóm | Yêu cầu | Trạng thái | File / API và bằng chứng | Vấn đề còn lại và hướng xử lý |
| --- | --- | --- | --- | --- | --- |
| 1 | Xác thực | Chỉ hai vai trò hoạt động | ✅ Đạt | `account_block()`, `start_session()`, `optional_user()`; `tests/test_admin_l5.py`, `tests/test_account_lock.py`. Vai trò cũ hoặc không hợp lệ bị chặn và admin thấy trạng thái chờ xét duyệt. | Giá trị vai trò cũ được giữ để admin xét duyệt từng tài khoản. |
| 2 | Đăng ký | Đăng ký công khai luôn là khách | ✅ Đạt | `POST /api/auth/register`, `tests/test_admin_l5.py`. Payload có `role=admin` và `role=staff` không nâng quyền. | — |
| 3 | Đăng nhập và điều hướng | Điều hướng và đăng xuất đúng theo vai trò | ✅ Đạt với OAuth mock | `/api/auth/redirect-target`, `app/routes/auth.py`, `tests/test_auth.py`, `tests/test_account_lock.py`. Các luồng dùng chung đích theo vai trò. Kiểm tra URL nội bộ, thu hồi phiên, Google/Facebook mock cho hai vai trò và từ chối tự liên kết admin qua email. | Chưa xác minh trực tiếp Google/Facebook. Đợt này chưa có cấu hình và callback chuyên dùng cho môi trường thử được cấp để chạy luồng thật. |
| 4 | Phân quyền và quyền sở hữu | Khách không vào khu quản trị hoặc đọc/sửa tài nguyên khách khác | ✅ Đạt | `admin_user()`, `Admin.tsx`, `tests/test_api.py`, `tests/test_admin_l5.py`, Chrome. URL quản trị kiểm tra vai trò; API trả 401/403 phù hợp, các route tài nguyên của người khác bị từ chối. | — |
| 5 | Khách mua sắm | Xem, tìm, lọc, yêu thích, giỏ, mua và theo dõi | ✅ Đạt | `app/routes/api.py`, catalog React, `tests/test_api.py`, `tests/test_commerce.py`, Chrome. Luồng COD, giỏ, đơn và hủy được kiểm tra. | Các nhà cung cấp thanh toán thật không thuộc bộ test cô lập. |
| 6 | Quản trị catalog và kho | Quản lý sản phẩm, ảnh, danh mục, size, màu và tồn | ✅ Đạt | `app/routes/admin.py`, `app/services/inventory.py`; `tests/test_admin_manage.py`, `tests/test_stock_and_stats.py`, `tests/test_admin_l6.py`. Nghiệp vụ chuyển sang quản trị. | — |
| 7 | Quản trị đơn | Chuyển trạng thái hợp lệ, trừ/hoàn tồn và chống thao tác lặp | ✅ Đạt trên DB thử | `PATCH /api/admin/orders/{id}/payment`, `vietqr_reconciliations`, `tests/test_commerce.py`, `tests/test_order_concurrency.py`. Thông tin sao kê bắt buộc; một mã tham chiếu chỉ dùng cho một đơn tại cùng tài khoản nhận. Chứng cứ và trạng thái được ghi cùng transaction. Hai kết nối PostgreSQL kiểm tra checkout, tồn, hoàn voucher, VietQR, payOS và điểm khi giao đơn. | Xác nhận VietQR do quản trị đối chiếu thủ công. Dữ liệu kiểm thử là mô phỏng. |
| 8 | Quản trị tài khoản và số liệu | Xem khách, khóa/mở, xem tổng quan | ✅ Đạt | `GET /api/admin/users`, `POST /api/admin/users/{id}/lock` và `/unlock`; `Customers.tsx`, `tests/test_account_lock.py`, `tests/test_admin_reports.py`. Khóa thu hồi phiên, chỉ áp dụng khách và có nhật ký. | Tài khoản khóa vẫn có thể nằm trong nhóm email marketing. Quy trình bootstrap admin khi phát hành và kiểm thử chống hai admin đồng thời hạ quyền nằm ngoài công việc được duyệt. |
| 9 | Khu quản trị | Bỏ luồng Nhân viên, ngăn nâng quyền trái phép | ✅ Đạt | `Admin.tsx`, `tests/test_admin_l5.py`, Chrome. URL Vai trò cũ chuyển hướng với admin; API cũ chỉ giữ phản hồi đọc rỗng và từ chối ghi. Chỉ admin hiện hữu có thể gán vai trò. | `staff_roles`, FK và contract đọc cũ được giữ để tương thích. |
| 10 | Migration và lịch sử | Giữ dữ liệu và liên kết sản phẩm/đơn cũ | ✅ Đạt trên bản sao | Revision `0030`, `order_line()`, `tests/test_migrations.py`, `tests/test_returns_points.py`. PostgreSQL khôi phục chạy migration hai lần và so sánh dữ liệu tám bảng. Test sửa và lưu trữ sản phẩm giữ thông tin lúc đặt trong đơn mới và yêu cầu đổi trả. Thư viện media chặn xóa ảnh đang được dòng đơn tham chiếu. | Đơn cũ không có tên/ảnh/màu tại thời điểm mua vẫn đọc catalog với `snapshot: false`. Đợt này giữ nguyên dữ liệu cũ theo D1. |
| 11 | Gợi ý | Dành cho bạn từ Hybrid, Tương tự từ CLIP, có fallback | ✅ Đạt | `Home.tsx`, `ForYou.tsx`, `Detail.tsx`, `hybrid_recommender.py`; React, Chrome, đánh giá trên catalog và vector thực. Khi API cá nhân hóa lỗi, danh sách phổ biến được dán nhãn và không ghi A/B. | — |
| 12 | Hành vi | Đúng định danh, nguồn, loại thao tác nội bộ và khử trùng mua | ✅ Đạt trên DB thử | `repositories/interactions.py`, `services/interactions.py`, `tests/test_customer_interactions.py`, `tests/test_returns_points.py`. Backend gán nguồn. Checkout có tối đa một tín hiệu mua cho mỗi đơn/sản phẩm. Xóa hợp lệ đơn hủy giữ mã đơn và tín hiệu. Xuất CSV/XLSX có nguồn, mã đơn và cờ nội bộ. | Dữ liệu cũ giữ NULL cho metadata mới. Tín hiệu vẫn được tính từ khi đặt đơn, bao gồm đơn online chưa trả hoặc hủy/hết hạn sau đó theo D4/Q3. |
| 13 | CLIP | Đổi ảnh/mô tả làm mới hoặc đánh dấu embedding | ✅ Đạt | `clip_encoder.py`, `content_recommender.py`, `/api/admin/ai/generate-embeddings`; test fingerprint metadata/ảnh và đánh giá đọc vector CLIP đã được sinh. | Tác vụ quản trị tạo vector lại khi stale. Chỉ ảnh chính tham gia cấu hình hiện tại. |
| 14 | Giao diện | Responsive và có trạng thái tải, trống, lỗi | ✅ Đạt | Chrome desktop 1440 px và 390 px kiểm tra lịch sử đơn, khóa/mở, bộ lọc, đăng nhập bị khóa và thử lại gợi ý. `site_checks.py` kiểm tra storefront trên màn hình hẹp và các trang quản trị trên desktop. React kiểm tra các trạng thái dự phòng. | Chrome dùng viewport mô phỏng. Thiết bị vật lý và các trình duyệt khác chưa được kiểm tra. |
| 15 | Kiểm thử | Chạy test khả dụng và ghi giới hạn | ✅ Đạt | Bảng kiểm thử bên dưới. | OAuth/SMTP/cổng thanh toán thật chỉ dùng mock hoặc tắt trong bộ test. |

## Đánh giá CF + CLIP (G3)

Các phép đo dùng K=10, CLIP ViT-B/32, 404 thiết kế, cấu hình cửa hàng giữ nguyên với RP3β và Hybrid α=0,75. Run #44 có 3.053 người dùng đủ điều kiện, từ 85.153 tương tác. Bản sao ngày 07/12 có 85.214 tương tác với 3.053 người đủ điều kiện trước lọc. Sau lọc 145 tương tác quản trị còn 85.069 tương tác, gồm 85.004 dòng mô phỏng và 65 dòng không mô phỏng của khách. Số người đủ điều kiện là 3.052. So sánh trước/sau trong cùng bản sao tách được ảnh hưởng bộ lọc khỏi chênh lệch giữa lần chụp dữ liệu ngày 06/12 và 07/12.

| Mô hình | Lượt chạy | Precision@10 (%) | Recall@10 (%) | NDCG@10 (%) | Hit Rate@10 (%) | Coverage (%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| CF cosine | #44 | 2,3551 | 23,5506 | 13,3988 | 23,5506 | 99,2574 |
| CF cosine | Trước lọc | 2,3551 | 23,5506 | 13,4059 | 23,5506 | 99,5050 |
| CF cosine | Sau lọc / #45 bản sao | 2,3460 | 23,4600 | 13,3739 | 23,4600 | 99,2574 |
| CLIP | #44 | 1,2709 | 12,7088 | 6,2499 | 12,7088 | 99,0099 |
| CLIP | Trước lọc | 1,2709 | 12,7088 | 6,2499 | 12,7088 | 99,0099 |
| CLIP | Sau lọc / #45 bản sao | 1,2713 | 12,7130 | 6,2519 | 12,7130 | 99,0099 |
| Hybrid RP3β + CLIP | #44 | 2,8529 | 28,5293 | 17,4812 | 28,5293 | 64,3564 |
| Hybrid RP3β + CLIP | Trước lọc | 2,8497 | 28,4966 | 17,4706 | 28,4966 | 64,3564 |
| Hybrid RP3β + CLIP | Sau lọc / #45 bản sao | 2,8473 | 28,4731 | 17,4797 | 28,4731 | 64,3564 |

Mỗi người dùng có một sản phẩm kiểm thử nên Recall@10 bằng Hit Rate@10. NDCG@10 Hybrid sau lọc giảm 0,0015 điểm phần trăm so với #44 và tăng 0,0091 điểm phần trăm so với trước lọc trên cùng bản sao. Giá trị Hybrid vẫn là 0,175 khi làm tròn ba chữ số thập phân. Tác vụ quản trị trên bản sao tạo ModelRun #45 với 7 bản ghi đánh giá, giữ nguyên #44. Việc chọn số liệu đưa vào luận văn chờ quyết định D5.

Qua năm seed, Hybrid NDCG@10 đạt 0,166 ± 0,007, so với RP3β 0,161 ± 0,008 và CF cosine 0,127 ± 0,007. Hybrid tốt hơn RP3β ở 5/5 seed theo kiểm định của script. Thử nghiệm này dùng phần lớn hành vi mô phỏng. [Trước lọc](../../artifacts/evaluation-2026-12-07-truoc-loc.json) · [Sau lọc](../../artifacts/evaluation-2026-12-07-loai-noi-bo.json) · [ModelRun #45 bản sao](../../artifacts/evaluation-2026-12-07-run-45-ban-sao.json) · [Kiểm tra năm seed](../../artifacts/robustness-2026-12-07.json)

## Kiểm thử và bảo toàn dữ liệu

| Gói | Kiểm tra | Kết quả |
| --- | --- | --- |
| G0 | Commit mốc và bộ test ban đầu | `29dfbbb`. Python SQLite 336 đạt / 5 bỏ qua. React 99 đạt. Chrome 1 bài đạt và 1 bài lỗi, cấu trúc đạt 35/37. |
| G1 | React riêng và Chrome | 3 ca kiểm tra khối dự phòng/lỗi gợi ý. Hai bài Chrome đạt sau khi sửa checklist. |
| G2 | Chính sách dữ liệu đầu vào và xuất dữ liệu | Test xác nhận lọc admin ở CF, đánh giá và báo cáo, giữ dữ liệu thô có cờ và giữ khóa cache khi chỉ thêm tương tác admin. Xác nhận số lượng 145 dòng trên bản sao. |
| G3 | Hai đánh giá offline, tác vụ quản trị và năm seed | Hoàn tất. Artefact mới được lưu riêng. ModelRun #45 chỉ tồn tại trên bản sao. |
| G4–G5 | Khóa tài khoản, vai trò cũ, snapshot, migration | Test Python khóa/mở, vai trò cũ và dòng đơn đã đạt trên SQLite và PostgreSQL. React khóa/mở/lọc đã đạt. Diễn tập PostgreSQL `0029 → 0030`, chạy lần hai không thay đổi dữ liệu. |
| G6 | Khử trùng tín hiệu mua | Kiểm thử qua API xác nhận mua hai size cùng sản phẩm và một sản phẩm khác tạo đúng hai tín hiệu. |
| G7 | Hồi quy PostgreSQL | 346 đạt, 3 bỏ qua. Ca bảo vệ ảnh lịch sử bổ sung chạy lại trên mã cuối và đạt. `alembic check` không phát hiện khác biệt schema. |
| G7 | Hồi quy SQLite và CLIP thật | 344 ca thường đạt. Hai bài Chrome và hai ca chỉ dành cho PostgreSQL được tách khỏi lượt SQLite. Ca CLIP thật đạt khi chạy riêng bằng bản ghép cấu hình và trọng số ViT-B/32 từ cache. Lượt đầu của ca CLIP gặp lỗi offline vì cấu hình và trọng số ở hai revision cache khác nhau. |
| G7 | React, typecheck, lint, build, kiểm tra JS cũ | 104 đạt trên 27 tệp. TypeScript, Oxlint và Vite đạt. Build đã cập nhật `app/static/dist`. Một chunk 874,52 kB vượt ngưỡng cảnh báo 600 kB. `node --check app/static/js/app.js` đạt. |
| G7 | Chrome và Ruff | Ba bài Chrome đạt trên bundle cuối, gồm 37/37 kiểm tra cấu trúc thực thi, luồng mua/quản trị và bài bổ sung ở hai viewport. Script có nhánh bỏ qua cảnh móc treo và lookbook khi dữ liệu mẫu thiếu ảnh tương ứng. Ruff đạt. |

Sao lưu `data/hyma-backup-truoc-2-vai-tro-2026-12-07.dump` bằng phiên chỉ đọc và khôi phục thành công trong cụm riêng. Số dòng lúc sao lưu và khôi phục khớp nhau. Sau đánh giá #45, chạy `0030` hai lần trên bản sao, so số dòng và băm nội dung tám bảng tại cả hai mốc. Cả sáu cột mới đều NULL trên bản ghi cũ.

| Bảng | Lúc sao lưu / lúc khôi phục | Trước và sau 0030 trên bản sao |
| --- | ---: | ---: |
| `users` | 3.055 | 3.055 |
| `orders` | 57 | 57 |
| `order_items` | 75 | 75 |
| `order_events` | 73 | 73 |
| `interactions` | 85.214 | 85.214 |
| `rec_events` | 1.597 | 1.597 |
| `model_runs` | 44 | 45 |
| `model_evaluations` | 134 | 141 |

## Thao tác cần xác nhận riêng trên `hyma`

1. **Migration 0030.** Từ thư mục dự án, sau khi xác minh đích của cấu hình kết nối là chính xác, chạy `.\.venv\Scripts\python.exe -m alembic upgrade 0030`. Lệnh thêm `users.locked_at`, `users.locked_reason`, `order_items.product_name`, `product_size`, `product_color`, `product_thumbnail` và cập nhật `alembic_version`. Trước khi chạy, tạo bản `pg_dump` mới ở thời điểm triển khai, xác minh khôi phục vào DB riêng và đối chiếu số dòng. PostgreSQL có thể rollback transaction migration khi lỗi. Nếu cần phục hồi từ backup, thử khôi phục riêng và kiểm tra dữ liệu phát sinh sau bản sao trước khi duyệt thao tác khôi phục lên DB thật.
2. **Đánh giá lưu kết quả.** Sau khi triển khai schema/mã đã duyệt, gửi `POST /api/admin/ai/evaluate?k=10` từ phiên quản trị. Tác vụ tạo một hàng `model_runs`, bảy hàng `model_evaluations` khi thành công và cập nhật mục `audit_log` trong bảng `settings`. Sao lưu ở thời điểm ngay trước tác vụ và thử phục hồi trên DB riêng. Nếu cần điều tra lỗi, lưu run lỗi làm bằng chứng và thử lại trên bản sao. Phục hồi trên DB thật cần xác nhận riêng và phải kiểm tra dữ liệu phát sinh kể từ bản sao.

Cả hai thao tác đang chờ xác nhận riêng. Ứng dụng tự gọi `upgrade_database()` khi khởi động, nên triển khai phiên bản này với cấu hình trỏ vào `hyma` cũng phải chờ duyệt từng migration. Bản sao lưu và dữ liệu thử nghiệm nằm ngoài commit mã nguồn.

## Trình tự triển khai lên `hyma` sau P0–P4

Đợt bổ sung dùng bản sao lưu sẵn có. Mọi lần chạy ứng dụng, migration và đánh giá của đợt này đều trỏ tới database riêng.

| Bước yêu cầu phê duyệt riêng | Lệnh hoặc thao tác | Tác động và rủi ro | Sao lưu và khôi phục |
| --- | --- | --- | --- |
| 1. Nâng đến `0030` | `.\.venv\Scripts\python.exe -m alembic upgrade 0030` | Thêm hai cột khóa tài khoản, bốn cột dòng đơn, cập nhật `alembic_version`. Việc đổi schema cần khóa trên bảng tương ứng. | Kiểm tra read-only đích kết nối và revision. Tạm dừng tiến trình có thể ghi. Tạo dump mới và diễn tập khôi phục vào database riêng. Khi lỗi PostgreSQL có thể rollback transaction. |
| 2. Nâng đến `0031` sau khi xác minh `0030` | `.\.venv\Scripts\python.exe -m alembic upgrade 0031` | Thêm bảng chứng cứ VietQR, ba cột nullable cùng ràng buộc trên `interactions`, cập nhật `alembic_version`. Dự kiến thời gian khóa/kiểm tra ràng buộc trên bảng tương tác. | Tạo dump mới tại mốc `0030`, khôi phục thử rồi so số dòng và băm dữ liệu. Lỗi DDL rollback bằng transaction. Nếu cần phục hồi toàn bộ, kiểm tra dữ liệu mới hơn bản sao và duyệt riêng thao tác phục hồi. |
| 3. Khởi động bản đã kiểm thử và kiểm tra sau triển khai | Khởi động theo cấu hình đã duyệt sau khi xác minh head là `0031`. Kiểm tra quyền, đọc đơn cũ và raw export. | Startup có thể ghi dữ liệu qua `upgrade_database()`, seed hoặc tác vụ nền. Kiểm tra tạo đơn/nhập chứng cứ cũng có ghi thật. | Chốt các tiến trình nền và thao tác ghi cụ thể trước khi khởi động, lên lịch sao lưu theo mốc triển khai. Khi phát hiện lỗi nghiêm trọng, dừng tiến trình mới và kiểm tra cách phục hồi trên bản sao trước khi chạy lại. |
| 4. Nếu cần tạo ModelRun mới | `POST /api/admin/ai/evaluate?k=10`, sau xác nhận riêng | Tạo ModelRun và các dòng ModelEvaluation mới, cập nhật mục audit. Run #44 và artefact cũ giữ nguyên. | Sao lưu ở mốc trước tác vụ. Đối chiếu hash run #44 và lưu kết quả với tên mới. |

## Đối chiếu CF + CLIP trước và sau `0031`

Dùng cùng bản PostgreSQL khôi phục từ dump ngày 07/12, chạy đánh giá đọc ở `0030`, nâng lên `0031`, chạy lại lệnh nâng lần hai và chạy `alembic check`. Hai lượt dùng cùng 404 sản phẩm và 404 vector CLIP. Hash vector, hash tập chia, 80.494 tương tác huấn luyện và 3.052 người dùng kiểm thử khớp. Hash nội dung tám bảng cũ và kết quả run #44 giữ nguyên. Ba cột mới ở toàn bộ tương tác cũ là NULL, bảng chứng cứ VietQR còn trống. Đánh giá không ghi ModelRun. [Kết quả so sánh trước/sau](../../artifacts/evaluation-2026-12-07-revision-0031-comparison.json)

| Mô hình | Precision@10 | Recall@10 | NDCG@10 | Hit Rate@10 | Coverage |
| --- | ---: | ---: | ---: | ---: | ---: |
| CF cosine | 0,023460 | 0,234600 | 0,133739 | 0,234600 | 0,992574 |
| CLIP | 0,012713 | 0,127130 | 0,062519 | 0,127130 | 0,990099 |
| Hybrid RP3β + CLIP | 0,028473 | 0,284731 | 0,174797 | 0,284731 | 0,643564 |

Các giá trị trong bảng giống nhau trước và sau revision. Chênh lệch tuyệt đối lớn nhất bằng 0 ở cả năm chỉ số của bảy phương pháp được đánh giá. Thời gian suy luận không nằm trong phép so sánh bằng nhau.

## Kiểm thử P0–P4 và giới hạn

| Phạm vi | Kết quả đã chạy |
| --- | --- |
| P0 và migration | Xác minh Alembic head xuất phát `0030`. Khôi phục dump ở `0029`, nâng đến `0030`, rồi nâng `0031` và chạy lại. Trên một PostgreSQL thử riêng khác, `alembic check` sau hồi quy không phát hiện khác biệt. |
| P1 xác thực | 26 ca pytest theo phạm vi xác thực và vai trò. Bao gồm Google/Facebook mock, ID admin đã liên kết, trùng email không cấp quyền, URL sai vai trò, state sai, hủy OAuth, khóa/chờ duyệt và đăng xuất. |
| P2 và P3 | Các lượt tập trung đạt 30 ca SQLite và 37 ca PostgreSQL về thanh toán/migration. Các lượt nguồn hành vi và báo cáo đạt 17 ca SQLite và 12 ca PostgreSQL. Checkout thêm nguồn, không ghi metadata vào dữ liệu lịch sử. |
| Tương thích VietQR | TestClient trên SQLite riêng xác nhận đơn cũ vẫn hiển thị đã thanh toán với chứng cứ trống. API từ chối xóa đơn hủy đã có chứng cứ và giữ cả hai bản ghi. |
| P4 SQLite và CLIP thật | SQLite 349 đạt, 17 bỏ qua vì yêu cầu PostgreSQL, Chrome hoặc CLIP. Ca CLIP tạo vector ảnh/văn bản thật chạy riêng từ cache và đạt. Lượt SQLite đầu thiếu bundle và tệp nguồn frontend trong bản sao test. Chạy lại cùng mã backend với đủ tệp đã đạt. |
| P4 PostgreSQL | 362 đạt, 4 bỏ qua. Gồm 11 ca đồng thời có hai backend PostgreSQL riêng đã xác minh PID. |
| P4 frontend | 104 ca React đạt trên 27 tệp. TypeScript, Oxlint, build Vite, `node --check app/static/js/app.js` và Ruff đạt. Vite cảnh báo một chunk 877,49 kB. |
| P4 Chrome | Cả ba bài đạt trên bundle cuối. Gồm cấu trúc trang, luồng mua sắm/quản trị và bài bổ sung ở 1440 px, 390 px. Bài bổ sung kiểm tra OAuth mock từ URL trực tiếp, form đối soát sai và đúng, chứng cứ sau reload và quyền đọc của khách. |
| Ngoại vi | Google/Facebook thật và dòng tiền thật không được dùng. Trình duyệt chạy mock ở cùng máy, dữ liệu đối soát là mô phỏng. |
