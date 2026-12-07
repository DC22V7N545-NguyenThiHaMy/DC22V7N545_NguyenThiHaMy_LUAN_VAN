# Nghiệm thu hai vai trò HỲ.MA · 07/12/2026

Đối chiếu 15 tiêu chí ở mục 7 của tài liệu yêu cầu hai vai trò. Phạm vi triển khai theo kế hoạch bản gọn G0–G7 và quyết định D1–D7. Mốc trước thay đổi là commit `29dfbbb`. Kết quả dùng SQLite cô lập và PostgreSQL thử nghiệm riêng. Database `hyma` chỉ được đọc để sao lưu và xác minh số liệu. [Kế hoạch được duyệt](../../.claude/plans/2026-12-07-two-roles-compact.md) · [Báo cáo trước triển khai](https://github.com/DC22V7N545-NguyenThiHaMy/DC22V7N545_NguyenThiHaMy_LUAN_VAN/blob/f6565e6bac27bf5b09ed61c9fef31e78bc674d4e/BAO_CAO_KIEM_TRA_2_VAI_TRO.md)

Bản yêu cầu gốc được lưu trong `deadline_LUAN_VAN.zip`, tại `deadline_LUAN_VAN/yeu_cau_codex_2_vai_tro_web_thoi_trang.md`.

**Kết quả trên môi trường thử nghiệm: 12/15 đạt, 3/15 đạt một phần.** Ba phần còn lại liên quan đến điều hướng OAuth, bằng chứng thanh toán và các ca xử lý đồng thời, cùng nguồn của tương tác.

## 15 tiêu chí

| STT | Vai trò / nhóm | Yêu cầu | Trạng thái | File / API và bằng chứng | Vấn đề còn lại và hướng xử lý |
| --- | --- | --- | --- | --- | --- |
| 1 | Xác thực | Chỉ hai vai trò hoạt động | ✅ Đạt | `account_block()`, `start_session()`, `optional_user()`; `tests/test_admin_l5.py`, `tests/test_account_lock.py`. Vai trò cũ hoặc không hợp lệ bị chặn và admin thấy trạng thái chờ xét duyệt. | Giá trị vai trò cũ được giữ để admin xét duyệt từng tài khoản. |
| 2 | Đăng ký | Đăng ký công khai luôn là khách | ✅ Đạt | `POST /api/auth/register`, `tests/test_admin_l5.py`. Payload có `role=admin` và `role=staff` không nâng quyền. | — |
| 3 | Đăng nhập và điều hướng | Điều hướng và đăng xuất đúng theo vai trò | ⚠️ Một phần | `Auth.tsx`, `context.tsx`, `app/routes/auth.py`; Chrome xác nhận form, điều hướng mặc định và đăng xuất. Mock xác nhận tài khoản khóa không được cấp phiên OAuth. | Callback OAuth thành công vẫn về `/tai-khoan`; URL quay lại từ form có thể dẫn tới trang lệch vai trò trước khi route đích chặn. OAuth thật chưa được kiểm tra. Nếu cần, điều hướng OAuth và URL quay lại theo cùng quy tắc của form. |
| 4 | Phân quyền và quyền sở hữu | Khách không vào khu quản trị hoặc đọc/sửa tài nguyên khách khác | ✅ Đạt | `admin_user()`, `Admin.tsx`, `tests/test_api.py`, `tests/test_admin_l5.py`, Chrome. URL quản trị kiểm tra vai trò; API trả 401/403 phù hợp, các route tài nguyên của người khác bị từ chối. | — |
| 5 | Khách mua sắm | Xem, tìm, lọc, yêu thích, giỏ, mua và theo dõi | ✅ Đạt | `app/routes/api.py`, catalog React, `tests/test_api.py`, `tests/test_commerce.py`, Chrome. Luồng COD, giỏ, đơn và hủy được kiểm tra. | Các nhà cung cấp thanh toán thật không thuộc bộ test cô lập. |
| 6 | Quản trị catalog và kho | Quản lý sản phẩm, ảnh, danh mục, size, màu và tồn | ✅ Đạt | `app/routes/admin.py`, `app/services/inventory.py`; `tests/test_admin_manage.py`, `tests/test_stock_and_stats.py`, `tests/test_admin_l6.py`. Nghiệp vụ chuyển sang quản trị. | — |
| 7 | Quản trị đơn | Chuyển trạng thái hợp lệ, trừ/hoàn tồn và chống thao tác lặp | ⚠️ Một phần | `app/order_status.py`, `app/services/commerce.py`, `tests/test_commerce.py`, Chrome COD bấm đặt nhiều lần. Hồi quy gồm trạng thái, tồn và các tình huống thanh toán mô phỏng. | Còn thiếu chứng cứ kiểm tra sao kê bắt buộc cho VietQR và bằng chứng hồi quy đồng thời cho toàn bộ đường hủy/thanh toán. Mở rộng riêng nếu yêu cầu nghiệm thu thanh toán thật. |
| 8 | Quản trị tài khoản và số liệu | Xem khách, khóa/mở, xem tổng quan | ✅ Đạt | `GET /api/admin/users`, `POST /api/admin/users/{id}/lock` và `/unlock`; `Customers.tsx`, `tests/test_account_lock.py`, `tests/test_admin_reports.py`. Khóa thu hồi phiên, chỉ áp dụng khách và có nhật ký. | Tài khoản khóa vẫn có thể nằm trong nhóm email marketing. Quy trình bootstrap admin khi phát hành và kiểm thử chống hai admin đồng thời hạ quyền nằm ngoài công việc được duyệt. |
| 9 | Khu quản trị | Bỏ luồng Nhân viên, ngăn nâng quyền trái phép | ✅ Đạt | `Admin.tsx`, `tests/test_admin_l5.py`, Chrome. URL Vai trò cũ chuyển hướng với admin; API cũ chỉ giữ phản hồi đọc rỗng và từ chối ghi. Chỉ admin hiện hữu có thể gán vai trò. | `staff_roles`, FK và contract đọc cũ được giữ để tương thích. |
| 10 | Migration và lịch sử | Giữ dữ liệu và liên kết sản phẩm/đơn cũ | ✅ Đạt trên bản sao | Revision `0030`, `order_line()`, `tests/test_migrations.py`, `tests/test_returns_points.py`. PostgreSQL khôi phục chạy migration hai lần và so sánh dữ liệu tám bảng. Test sửa và lưu trữ sản phẩm giữ thông tin lúc đặt trong đơn mới và yêu cầu đổi trả. Thư viện media chặn xóa ảnh đang được dòng đơn tham chiếu. | Đơn cũ không có tên/ảnh/màu tại thời điểm mua vẫn đọc catalog với `snapshot: false`. Đợt này giữ nguyên dữ liệu cũ theo D1. |
| 11 | Gợi ý | Dành cho bạn từ Hybrid, Tương tự từ CLIP, có fallback | ✅ Đạt | `Home.tsx`, `ForYou.tsx`, `Detail.tsx`, `hybrid_recommender.py`; React, Chrome, đánh giá trên catalog và vector thực. Khi API cá nhân hóa lỗi, danh sách phổ biến được dán nhãn và không ghi A/B. | — |
| 12 | Hành vi | Đúng định danh, nguồn, loại thao tác nội bộ và khử trùng mua | ⚠️ Một phần | `repositories/interactions.py`, `services/interactions.py`, `tests/test_customer_interactions.py`, `tests/test_returns_points.py`. Admin không tạo `Interaction`/`RecEvent` mới; thống kê và CF bỏ 145 dòng nội bộ; dữ liệu thô có cờ. Checkout ghi một `purchase` mỗi sản phẩm. | Theo D4, nguồn và ID đơn chưa lưu trên `Interaction`. Đặt đơn là mốc tín hiệu, kể cả đơn online chưa trả hoặc hủy/hết hạn sau đó. |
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

Cả hai thao tác đang chờ xác nhận riêng. Ứng dụng tự gọi `upgrade_database()` khi khởi động, nên triển khai phiên bản này với cấu hình trỏ vào `hyma` cũng phải chờ duyệt migration. Bản sao lưu và dữ liệu thử nghiệm nằm ngoài commit mã nguồn.
