# Diễn tập bảo vệ luận văn HỲ.MA

Ngày 07/12/2026, giờ Việt Nam (UTC+7). **Bản demo sẵn sàng cho buổi bảo vệ theo kịch bản mô phỏng.** Hai lượt diễn tập Chrome đạt trên hai bản SQLite kiểm tra riêng. Bản SQLite dùng trình diễn vẫn ở trạng thái ban đầu. Đã chuẩn bị bộ tệp và nội dung commit để duyệt.

## 1. Bộ mã chờ chốt

Nhánh `feature/nera-ai-commerce-3d`, HEAD `5faa96249c2079456075cfe510b9dcbd8fd35fb9`. Đã đối chiếu đúng **6 tệp sửa và 3 báo cáo** theo mục 7 báo cáo nghiệm thu. Fingerprint của 9 tệp khớp mốc trước, SHA-256 `bf85b254ba2b4e7c7c6b08e446e0d03e6d93e6bd55f33cd6048109c274966d81`. `git diff --check` đạt, index trống, 27 tệp React khớp hash đã nghiệm thu. Rà các dòng mới và báo cáo theo mẫu bí mật. Không phát sinh diff ngoài phạm vi đã chốt để trình duyệt. [Nghiệm thu tổng hợp](bao-cao-nghiem-thu-tong-hop-hyma-2026-12-07.md#7-danh-sách-tệp-chuyển-duyệt) · [Đánh giá trạng thái](danh-gia-trang-thai-hyma-2026-12-07.md#1-đối-chiếu-repository)

Danh sách đề nghị đưa vào commit sau khi duyệt

- `app/services/methodology.py`
- `docs/architecture/overview.md`
- `docs/uml/README.md`
- `tests/test_admin_reports.py`
- `tests/test_change_email.py`
- `tests/test_session_list.py`
- `docs/acceptance/bao-cao-nghiem-thu-tong-hop-hyma-2026-12-07.md`
- `docs/acceptance/chuan-bi-kiem-thu-goi-y-chi-doc-hyma-0031-2026-12-07.md`
- `docs/acceptance/kiem-thu-startup-thong-thuong-hyma-0031-2026-12-07.md`

```text
Fix XLSX export and document HỲ.MA acceptance

Keep workbook cursors open when the Alembic marker is absent.
Compare stored recommender settings and align account test fixtures.
Document revision 0031 and record the acceptance evidence.
```

Báo cáo đánh giá trạng thái và báo cáo diễn tập là hai báo cáo địa phương nằm ngoài danh sách 9 tệp trên. Trong lượt này, tệp báo cáo diễn tập là thay đổi duy nhất trong repository. Chưa stage, commit, push hoặc merge.

## 2. Bản trình diễn cô lập

- Thư mục bàn giao `D:/deadline_LUAN_VAN/hyma-luan-van-demo-2026-12-07-bc7035f`, dựng lại lúc 19h19 cùng ngày sau khi 9 tệp trên được commit; `project/` chứa mã của commit bc7035f. Bản đầu `hyma-luan-van-demo-2026-12-07-9esh3p` (mã từ HEAD cộng 9 tệp chờ chốt) đã được xóa ngày 08/12/2026 khi dọn thư mục. Không mang theo `.env` thật, bản dump, tài khoản, đơn, tương tác hay bảng nghiên cứu trong DB chính.
- `pg_restore --file=-` chỉ đọc bốn bảng catalog và metadata vector từ bản dump đã kiểm chứng. Không restore vào PostgreSQL. Chọn 24 sản phẩm và ảnh công khai được tham chiếu, ghép đúng metadata và fingerprint. Sao từng NPZ nguyên byte và kiểm tra vector ảnh, chữ, kết hợp đều hữu hạn, 512 chiều và chuẩn L2 xấp xỉ 1. Hash manifest 24 NPZ `3f173f9572807883ae80d8ab2dff278326fa4eec459a77d79a622d78b404f441`. Hash 406 NPZ nguồn `ee00283136ed839bae40473c133566da2429be4e1a76ab38788ee8256b7fde6e` khớp trước và sau.
- Fixture có hai tài khoản đăng nhập được và thêm 16 người dùng mô phỏng phục vụ CF, cùng 167 tương tác mô phỏng. SQLite dùng trình diễn có **0 đơn, 0 phiên và 0 ModelRun**. Tệp baseline dùng để tạo một database kiểm tra mới cho mỗi lần chạy. SHA-256 của `state/demo.sqlite` được xác minh không đổi trong diễn tập là `bdfe7148b2f706c3033ec580c3f1cbd44857bf35596ecc9f08def18bdff57334`.
- Launcher chỉ dùng SQLite trong thư mục `state/`, bind `127.0.0.1` và chạy `lifespan=off`. Đặt `PAYMENT_TIMEOUT_MINUTES=0`, `CLIP_WARMUP=false`, bỏ cấu hình OAuth, SMTP và payOS trong tiến trình riêng, chặn outbound và DNS ngoài loopback ở ứng dụng, chặn tài nguyên ngoài trong các phiên Chrome kiểm thử. VietQR dùng dữ liệu mẫu và ảnh minh họa cục bộ không có mã thanh toán. Hai lượt diễn tập ghi nhận 0 request ngoài trình duyệt cần chặn.
- Không kết nối `hyma` trong lượt này. Không chạy migration, seed hay đánh giá đối với dữ liệu chính. Không tạo ModelRun trong demo hoặc sao chép ModelRun #44 vào fixture. Số liệu #44 dùng khi trình bày lấy từ [báo cáo nghiệm thu](bao-cao-nghiem-thu-tong-hop-hyma-2026-12-07.md#2-cf--clip-trên-hyma).

## 3. Kết quả kiểm tra

| Chức năng | Kết quả thực tế |
|---|---|
| Hai vai trò | Đăng nhập trên hai browser context khác nhau. Khách về `/danh-rieng-cho-ban`, admin về `/quan-tri`. API quản trị trả 401 khi chưa đăng nhập, 403 với khách và 200 với admin. |
| COD mô phỏng | Khách chọn size và đặt hàng qua UI. Có một đơn COD tổng 1.090.000 đ, giỏ trống sau đặt, tồn biến thể giảm từ 12 xuống 11. Admin chuyển đủ các bước đến `Đã giao` và trạng thái COD thành `Đã thanh toán`. |
| VietQR mô phỏng | Đơn mẫu 2.090.000 đ. Khách báo chuyển khoản. Đơn bị chặn chuyển sang chuẩn bị khi chưa đối soát, và hệ thống từ chối số tiền sai với HTTP 409. Admin xác nhận thủ công thành công, chứng cứ vẫn hiện sau tải lại. API của khách giữ trạng thái thanh toán và giới hạn chi tiết chứng cứ theo quyền. |
| Xuất Excel | Admin tải workbook 43 sheet. ZIP hợp lệ, có số hiệu cả hai đơn mẫu. Khách gọi export nhận 403. Đã kiểm cả workbook đầy đủ trên SQLite fixture không có marker Alembic. |
| Gợi ý | Trang cá nhân hóa hiển thị sản phẩm. Hybrid trả 8 kết quả, `personalized`, `clip_ready=true`, α hiệu dụng 0,75. Sản phẩm tương tự trả 6 kết quả với `status=clip`. Kiểm tra số lượng, ID hợp lệ, loại trừ sản phẩm mốc và thứ tự điểm. |
| Tách biệt dữ liệu | CSDL kiểm tra có đúng hai đơn, hai tín hiệu mua có provenance và một chứng cứ VietQR. `PRAGMA integrity_check` đạt, 0 ModelRun, không ghi vào DB demo sẵn sàng trình diễn. Hai cổng kiểm tra 59352 và 53471 đã đóng. |

Lượt thứ nhất dùng runner kiểm thử trực tiếp. Lượt thứ hai chạy từ chính launcher bàn giao với `-Verify`. Chrome desktop ghi nhận 0 lỗi JavaScript ở cả hai lượt. Kết quả hai lượt này (22a72303ec, ae6df89008) nằm trong bản đầu và đã bị xóa cùng thư mục đó ngày 08/12/2026. Bản giữ lại có hai lượt `-Verify` hoàn tất, đều 0 lỗi JavaScript: [Kết quả có CLIP](../../../hyma-luan-van-demo-2026-12-07-bc7035f/evidence/f1c0447ae5/results.json) · [Kết quả không CLIP](../../../hyma-luan-van-demo-2026-12-07-bc7035f/evidence/62c992abe5/results.json) · [Excel mẫu](../../../hyma-luan-van-demo-2026-12-07-bc7035f/evidence/f1c0447ae5/bao-cao-dien-tap.xlsx)

## 4. Cách chạy tại buổi bảo vệ

1. Mở PowerShell trong thư mục bản demo. Chạy `.\start-demo.ps1` và mở `http://127.0.0.1:8022`. Dùng Ctrl+C để dừng. Hai tài khoản mô phỏng được lưu trong tệp cục bộ, ngoài Git. [Launcher](../../../hyma-luan-van-demo-2026-12-07-bc7035f/start-demo.ps1) · [Tài khoản mẫu](../../../hyma-luan-van-demo-2026-12-07-bc7035f/state/accounts.json)
2. Đăng nhập khách để trình bày “Dành riêng cho bạn”, sau đó mở sản phẩm ID 1 và khối sản phẩm tương tự. Đặt một đơn COD mẫu. Đăng nhập admin bằng cửa sổ trình duyệt riêng để xác nhận và hoàn tất đơn.
3. Tạo đơn VietQR mẫu, dùng mã đơn được UI hiển thị làm nội dung chuyển khoản, nhập số tiền đúng của đơn và mã tham chiếu giả trong form đối soát. Minh họa việc từ chối số tiền sai trước khi xác nhận. Ảnh trong bản demo có nhãn “KHONG CHUYEN KHOAN”.
4. Tải báo cáo Excel từ khu vực quản trị. Chuẩn bị sẵn workbook mẫu và số liệu ModelRun #44 như phương án trình chiếu. Lệnh `.\start-demo.ps1 -Verify` luôn dùng SQLite kiểm tra mới, giúp diễn tập lại mà không thay trạng thái trình diễn. [Thông tin fixture](../../../hyma-luan-van-demo-2026-12-07-bc7035f/state/fixture.json)

## 5. Lỗi phát sinh, mức độ ảnh hưởng và phê duyệt

- Lần dựng đầu bỏ toàn bộ ảnh trong `uploads`, nên không tìm được đủ cặp ảnh và vector có fingerprint khớp. Đã sửa trình chuẩn bị để sao đúng 24 ảnh catalog công khai có tham chiếu và kiểm tra hash trước và sau sao chép. Các ảnh ngoài danh sách này không được lấy từ `uploads`.
- Sau khi dựng lại, hai lượt diễn tập đạt. Chế độ trình diễn tập trung vào Chrome desktop, checkout mô phỏng, đối soát thủ công và vector sẵn có. Chất lượng mạng ngoài, nạp encoder và nhà cung cấp thật nằm ngoài phạm vi lượt này. [Rủi ro theo phạm vi vận hành](danh-gia-trang-thai-hyma-2026-12-07.md#4-lỗi-và-rủi-ro-còn-tồn-tại)
- Để chốt Git, cần duyệt **danh sách 9 tệp và nội dung commit ở mục 1**. Bất kỳ startup nào trên DB chính, bật tác vụ nền, tích hợp OAuth/SMTP/payOS thật, backup/restore để vận hành, push hoặc merge đều cần phê duyệt riêng.

**Đánh giá** — Môi trường và dữ liệu đã sẵn sàng cho kịch bản bảo vệ mô phỏng. Cả hai tiến trình kiểm tra đã dừng; launcher bàn giao dùng để mở bản trình diễn khi cần.
