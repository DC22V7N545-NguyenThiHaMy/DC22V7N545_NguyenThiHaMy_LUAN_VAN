# Kết quả kiểm tra HTTP chỉ đọc trên `hyma` revision `0031`

Ngày 07/12/2026, giờ Việt Nam (UTC+7).

**Kết quả đạt.** Tổng cộng 36 yêu cầu GET trả đúng dự kiến, gồm 35 phản hồi HTTP 200 và 1 phản hồi HTTP 401 cho API quản trị khi chưa đăng nhập. Uvicorn đã dừng. Revision, dữ liệu của 49 bảng và giá trị của 43 sequence khớp trước và sau kiểm tra. Không phát hiện lỗi HTTP, lỗi Uvicorn hoặc thao tác bị chặn do cố ghi dữ liệu.

## Đích kiểm tra và phạm vi thực thi

- Đích PostgreSQL đã xác minh bằng SQL lúc 14:52:55 là `127.0.0.1:5432/hyma`, phiên bản 17.11, schema `public`, revision `0031`.
- Uvicorn PID `12888` lắng nghe riêng trên `127.0.0.1:8010` lúc 14:53:01. Chạy một worker, tắt reload. Các tham số Uvicorn và thiết lập libpq dùng trong phiên thử:

  ```text
  uvicorn app.main:app --host 127.0.0.1 --port 8010 --lifespan off --workers 1 --timeout-graceful-shutdown 10 --no-proxy-headers
  PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=3000
  ```

- Tại kết nối thật của Uvicorn, PostgreSQL trả `default_transaction_read_only=on` và `transaction_read_only=on`, đúng schema `public` và revision `0031`. Bộ kiểm tra còn chặn câu lệnh ngoài `SELECT` và `SHOW` ở SQLAlchemy. Không có sự kiện bị chặn. [Cấu hình kết nối của ứng dụng](../../app/database.py)
- `--lifespan off` bỏ qua startup và các tác vụ nền. Lượt thử chỉ gửi GET bằng HTTP client không cookie, không chạy JavaScript. Phạm vi là phản hồi HTTP, HTML khởi tạo React và tài nguyên tĩnh. Khởi động thông thường, đăng nhập và thao tác ghi của hai vai trò vẫn chờ phê duyệt riêng. [Startup và các tuyến HTML](../../app/main.py)
- Đã gửi yêu cầu dừng có kiểm soát cho đúng tiến trình Uvicorn. Tiến trình kết thúc với mã `0` lúc 14:53:04. Kiểm tra TCP xác nhận cổng `8010` không còn listener. Kiểm tra database sau đó xác nhận không còn client khác kết nối `hyma`.

## Kết quả HTTP

| Phương thức và URL | Mã HTTP | Content-Type | Bằng chứng |
|---|---:|---|---|
| `GET http://127.0.0.1:8010/` | 200 | `text/html` | HTML tiếng Việt, có React root và URL bundle chung |
| `GET http://127.0.0.1:8010/san-pham` | 200 | `text/html` | HTML tiếng Việt, có React root và URL bundle chung |
| `GET http://127.0.0.1:8010/static/dist/app.js?v=1796623658` | 200 | `application/javascript` | SHA-256 của bundle HTTP khớp tệp trên đĩa |
| `GET http://127.0.0.1:8010/static/css/fonts.css?v=1796623658` | 200 | `text/css` | SHA-256 của nội dung HTTP khớp tệp trên đĩa |
| `GET http://127.0.0.1:8010/static/css/editorial/theme.css?v=1796623658` | 200 | `text/css` | SHA-256 của nội dung HTTP khớp tệp trên đĩa |
| `GET http://127.0.0.1:8010/static/images/brand/hyma-wordmark-icon.svg?v=7` | 200 | `image/svg+xml` | SHA-256 của nội dung HTTP khớp tệp trên đĩa |
| `GET http://127.0.0.1:8010/api/health` | 200 | `application/json` | JSON có `status: ok` |
| `GET http://127.0.0.1:8010/api/products?limit=1` | 200 | `application/json` | Trả đúng 1 sản phẩm, tổng danh mục 404, trang 1 |
| `GET http://127.0.0.1:8010/static/uploads/sp1-1.jpg` | 200 | `image/jpeg` | SHA-256 của nội dung HTTP khớp tệp trên đĩa |
| `GET http://127.0.0.1:8010/api/admin/products` | 401 | `application/json` | Từ chối yêu cầu chưa đăng nhập |

Bundle chính có SHA-256 `138d4b84a4bc08ce2cfc691e62e7025ea727be69bcfab8d4a689f38adfdc0b9d`. Toàn bộ 26 chunk được bản build tham chiếu trả HTTP 200, đúng MIME JavaScript và khớp byte với tệp trên đĩa.

## Đối chiếu dữ liệu sau khi dừng

Ảnh chụp dữ liệu trước và sau dùng giao dịch `REPEATABLE READ READ ONLY`. Kiểm tra sau cùng lúc 14:53:08 xác nhận `alembic_version = 0031`. Số dòng và hash toàn hàng khớp ở cả 49 bảng schema `public`, gồm cả `sessions`, `carts`, các bảng theo dõi gợi ý và `vietqr_reconciliations`. Cả 43 sequence giữ nguyên `last_value` và `is_called`.

| Bảng lịch sử | Số dòng trước | Số dòng sau | MD5 trùng ở hai thời điểm |
|---|---:|---:|---|
| `users` | 3.055 | 3.055 | `00656b687783dcf5399dadcf6cd61c72` |
| `orders` | 57 | 57 | `e8e7ca55b07faf07b96790081a239e1d` |
| `order_items` | 75 | 75 | `50b5f8fb1fca0e08da572a9323f55cad` |
| `order_events` | 73 | 73 | `8c0e9da52d765e474d6b64244c8a8a20` |
| `interactions` | 85.214 | 85.214 | `5d286fed4fc2e5bccdef4e8f10100f97` |
| `rec_events` | 1.597 | 1.597 | `008a669bfc2a1eef2fb7685c136fbd85` |
| `model_runs` | 44 | 44 | `7b1fbd58972f51bc201a6396fca110f5` |
| `model_evaluations` | 134 | 134 | `fcebabcd520764ed2922e22b87923b13` |

Các giá trị MD5 trong bảng được tính từ JSONB theo thứ tự ID và cùng múi giờ phiên UTC. Với `interactions`, phép đối chiếu mốc migration bỏ ba cột mới khỏi JSONB để dùng cùng cách tính với baseline cũ. Riêng đối chiếu toàn hàng trước và sau HTTP bao gồm cả ba cột này. Cả 85.214 tương tác cũ vẫn có `source`, `order_id` và `purchase_order_code` là NULL. [Baseline từ đợt kiểm chứng sao lưu](kiem-chung-sao-luu-hyma-0030-2026-12-07.md)

- **ModelRun #44** Vẫn ở trạng thái `completed`. SHA-256 của `result` trước và sau đều là `b98a164f91150b694bc77248a7b5a4c5d359449b233ccbb1bafa94d14fc385cc`. Tổng số ModelRun giữ nguyên 44.
- **Lỗi phát hiện** Không có. HTTP 401 là kết quả mong đợi của phép thử khách chưa đăng nhập. Không có lỗi kết nối, mã HTTP ngoài dự kiến, tài nguyên được kiểm tra bị thiếu hoặc sai hash.

## Danh sách chunk React đã kiểm tra

| Phương thức và URL | Mã HTTP | Byte | SHA-256 của phản hồi và tệp trên đĩa |
|---|---:|---:|---|
| `GET http://127.0.0.1:8010/static/dist/chunk-B1EkJoTk.js` | 200 | 10.809 | `80957e7b2be617ae48025c46ff4694bb5b3d1474e6ffcc013ea0eac0e76a4eef` |
| `GET http://127.0.0.1:8010/static/dist/chunk-BQ2FiMJa.js` | 200 | 27.837 | `e666a4f29a5f77704775e495e7592b4760fdf97494d813b3a8d5239182ba3b38` |
| `GET http://127.0.0.1:8010/static/dist/chunk-BeSa2Cfc.js` | 200 | 12.457 | `094dde7102fe639739489a6289a53b3e08f18d469d38e6333aa540e1dd1d5000` |
| `GET http://127.0.0.1:8010/static/dist/chunk-BquGPLev.js` | 200 | 22.108 | `19319b5023af38d2fa132c9afe019d70f2d65144676232e867230972171e788c` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Bvxpx7p9.js` | 200 | 4.978 | `95d5b5ead60c5e53eb5a1b2beb979cd1ac3f9356e3b2afbf04d377b0d7717928` |
| `GET http://127.0.0.1:8010/static/dist/chunk-C3MI03NY.js` | 200 | 3.673 | `ea139a93d982537bee27c03f334d6e0b5d0091c0d4b73dff950a0fe084904479` |
| `GET http://127.0.0.1:8010/static/dist/chunk-C8P5xpfi.js` | 200 | 3.009 | `e41b0b5d11c6b8319aad335cddbf47725ec033784f956d2a4adbdb8c27d7796e` |
| `GET http://127.0.0.1:8010/static/dist/chunk-CLJYaZfp.js` | 200 | 629 | `b4c9eaa3a58ae2c6aa76dc180a1a40ffe9d8d3500e84bdf168c978cd28d70287` |
| `GET http://127.0.0.1:8010/static/dist/chunk-COWgHm1_.js` | 200 | 86.406 | `8d2dd1eab2c4b493eaf42fb36461578f3112999de0c4b0dac37b533176b71401` |
| `GET http://127.0.0.1:8010/static/dist/chunk-CUiQZF6X.js` | 200 | 9.171 | `15aac501228b546eb8845bafad35b318358b4fcb97f62fb39035181886e74d95` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Caaz8j3q.js` | 200 | 517.558 | `823e3620ab1fb5c6119dcdb1958494bcff8dd5b74bf445bbba4773a730d6fd8c` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Chb_K77e.js` | 200 | 747 | `f27338243baed198095e651177783bafb00aab57fa9c9eaf595f9855d196d1fc` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Crc-4oWC.js` | 200 | 12.367 | `648597e6dd0ba5bbdddbb0067ccdc04f6a101e45120b254cedd433321f5cc452` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Crgj93F4.js` | 200 | 21.464 | `26b4da11cbc4f891087bc674c798a22a0d389a1165e99633e2f7d52ed2cde316` |
| `GET http://127.0.0.1:8010/static/dist/chunk-D-A3EY2w.js` | 200 | 8.309 | `863e6d1e8b175eff3ed2de24f27f4c2b10a2bac944092c6a7ca1de2776ccdab6` |
| `GET http://127.0.0.1:8010/static/dist/chunk-D6oRvwku.js` | 200 | 14.335 | `adf1169c5f4841707e29fe550086455e4df7a6bb8ad1818d27670ce516112fe1` |
| `GET http://127.0.0.1:8010/static/dist/chunk-D9NrcifJ.js` | 200 | 7.889 | `3bb98cf92ceefd8445099f3286ee2133fdb1311bff2a621670bbb7f433a477d4` |
| `GET http://127.0.0.1:8010/static/dist/chunk-DBpSKKe7.js` | 200 | 6.524 | `5dfc3fa8a5b88a02107e60400f558adbd82687474118f18b0421603b5192a9ed` |
| `GET http://127.0.0.1:8010/static/dist/chunk-DHGuSvTe.js` | 200 | 7.848 | `eeb0dfbc526b1b7716da93dfe9e0dc1a0161afd3a166efbeb6c85d8be6701eef` |
| `GET http://127.0.0.1:8010/static/dist/chunk-DQb8sqmt.js` | 200 | 17.885 | `7ce9e80f0f474c3659080e0df655843459b6af56ae5862b0ef3ac37c91cf2cc3` |
| `GET http://127.0.0.1:8010/static/dist/chunk-DfxRlxnL.js` | 200 | 877.495 | `5a70b94ec46a0ff36cfb262fbe5cc756d1bb2aaf390ec3d540714b316cff08ab` |
| `GET http://127.0.0.1:8010/static/dist/chunk-Dzguk7b4.js` | 200 | 7.956 | `027932217af110c8f02539abaa75adba896b7ebd598580ee76d40cabcc28a370` |
| `GET http://127.0.0.1:8010/static/dist/chunk-WBCgvUYS.js` | 200 | 11.151 | `f9d374c14b10c44298ac432054e9813f157a9889ffa37dad37f403aaf6a0fb71` |
| `GET http://127.0.0.1:8010/static/dist/chunk-_EMMf-M2.js` | 200 | 1.977 | `920b3793a29333221eaa11da3920bf3683a93714234bd8edc82e515f9c0bc463` |
| `GET http://127.0.0.1:8010/static/dist/chunk-xDaCbzK2.js` | 200 | 48.671 | `53cad8751cce001760759698536dcd7b783b8657de4cd0f039e7ae7a87327e73` |
| `GET http://127.0.0.1:8010/static/dist/chunk-BITbcjDN.js` | 200 | 6.316 | `5804241ec67ba9e31db13b7d1cc5f5ca8e1fe83db2b0f564ff26b91ed099b982` |
