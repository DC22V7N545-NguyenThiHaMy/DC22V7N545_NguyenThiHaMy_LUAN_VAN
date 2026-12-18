# HỲ.MA — Khác biệt từ chính bạn

Website thời trang **giao diện tiếng Việt**, FastAPI + React/TypeScript (Vite) + PostgreSQL. Phong cách thiết kế Modern Minimalist Luxury (kem, trắng, đen than, be; bo tròn, gradient từ màu thương hiệu, nhiều khoảng trắng; có giao diện tối), ảnh thời trang thật, lưới sản phẩm theo mẫu tham khảo, responsive máy tính và điện thoại. Chạy trực tiếp Windows (Docker là tùy chọn), không cần GPU; Node.js chỉ cần khi sửa giao diện (bản build đã có sẵn).

## Chạy trên Windows

Yêu cầu **Python 3.11 trở lên** (khuyến nghị **3.13**; nếu máy có nhiều phiên bản, dùng `py -3.13`). `start.ps1` tự chọn bản mới nhất có sẵn.

```powershell
cd D:\DC22V7N545_NguyenThiHaMy_LUAN_VAN   # thư mục chứa dự án (đổi theo nơi giải nén)
Copy-Item .env.example .env               # .env nằm ở gốc dự án
cd backend                                # mã Python nằm trong backend/
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts/init_db.py
.\.venv\Scripts\python.exe scripts/seed_data.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Với môi trường đã cài sẵn, chỉ cần:

```powershell
.\start.ps1
```

Mã Python (FastAPI) nằm trong `backend/`, giao diện React trong `frontend/`, `.env` ở gốc dự án. Các lệnh `.\.venv\Scripts\python.exe …` và `python scripts/…` trong tài liệu này chạy trong `backend/`; đường dẫn `app/…`, `scripts/…`, `tests/…`, `data/…`, `artifacts/…` tính từ `backend/`. `start.ps1` chạy từ gốc dự án.

Website: <http://localhost:8010>. API: <http://localhost:8010/docs>. Trang quản trị: <http://localhost:8010/quan-tri>.

Trong trang quản trị, huy hiệu đỏ ở mục **Bán hàng → Đơn hàng** hiển thị số đơn khách đặt thành công qua trang thanh toán và còn chờ xử lý.

| Vai trò | Email | Mật khẩu mẫu |
| --- | --- | --- |
| Khách hàng | myy@hyma.vn | Hyma@12345 |
| Quản trị | admin@hyma.vn | Hyma@12345 |

Tài khoản mẫu chỉ phục vụ phát triển local. Đổi mật khẩu/xóa tài khoản mẫu trước khi triển khai thực tế. Tài khoản tự đăng ký luôn có quyền khách hàng; API quản trị kiểm tra quyền ở máy chủ.


## App Android (tùy chọn)

App Android HỲ.MA có năm tab mua sắm, lưới sản phẩm tối ưu cho màn hình nhỏ và các nút mua hàng ở cạnh dưới. Capacitor 9 tải giao diện từ FastAPI và dùng cùng phiên đăng nhập, giỏ hàng và API gợi ý với website. Chạy server bằng `.\start.ps1 -Lan` và chạy `npm run build:apk` trong `mobile/` để tạo APK Wi-Fi. Chạy `npm run build:demo` để tạo APK đã cấu hình địa chỉ HTTPS của Render. Xem yêu cầu JDK 21 và Android SDK trong [hướng dẫn Android](docs/guides/android-app.md).

## Bản demo HTTPS trên Render Free

HỲ.MA có bản demo tại [hyma-demo.onrender.com](https://hyma-demo.onrender.com), dùng dữ liệu mẫu riêng. Render giữ địa chỉ HTTPS của dịch vụ khi laptop tắt hoặc khi dịch vụ khởi động lại. Sau 15 phút ít hoạt động, gói Free tạm dừng và tự mở lại khi có người truy cập. Dữ liệu tạo trong demo có thể mất khi Render khởi động lại. [Render Free](https://render.com/docs/free)

`render.yaml` mô tả cấu hình Free. Đợt triển khai đầu (08/12/2026) dùng commit công khai `7e3bf03` cùng bản vá mã nguồn lưu riêng trong dịch vụ Render. Từ 09/12/2026 dịch vụ build thẳng nhánh `feature/home-dress-window` bằng lệnh build trong `render.yaml`, không còn bản vá. Tự deploy đang tắt nên mỗi lần cập nhật phải push rồi chạy `render deploys create <service> --commit <sha> --wait`. Build Android dành cho demo dùng URL trên. Xem các callback OAuth và cách build trong [hướng dẫn Android](docs/guides/android-app.md#google-và-facebook-trên-android).

## Docker, CI và migration (tùy chọn)

- **Docker** (cần Docker Desktop; đã chạy thử 05/12/2026 với Docker 29.10 / Compose 5.8: build, khởi động trên volume trống và trên volume đã có dữ liệu, kiểm tra API và trình duyệt): `POSTGRES_PASSWORD=... docker compose up --build` rồi mở <http://localhost:8010>. Image dùng PyTorch bản CPU; `data/` và ảnh upload nằm trong volume. Embedding CLIP chưa có sẵn trong image, hãy tạo ở trang quản trị **Gợi ý & mô hình AI**.
- **CI**: `.github/workflows/ci.yml` chạy lint (ruff, oxlint), `pytest` trên SQLite và PostgreSQL, kiểm tra migration khớp model (`alembic check`), build giao diện, kiểm thử trình duyệt đầu-cuối và `node --check` cho JS khi push. Ngày 05/12/2026 đã chạy đủ các bước này trên máy (PostgreSQL 17 trong container, Python 3.13 trong image Docker); GitHub Actions xanh từ commit 47827ac (05/12/2026), lần đầu sau hai lần đỏ ở bước pytest trên Python 3.13. Muốn tự chạy phần PostgreSQL: `docker run -d --name hyma-ci-pg -e POSTGRES_USER=hyma -e POSTGRES_PASSWORD=ci-only -e POSTGRES_DB=hyma_test -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data postgres:17`, rồi đặt `TEST_DATABASE_URL=postgresql+psycopg://hyma:ci-only@127.0.0.1:55432/hyma_test`.
- **Cơ sở dữ liệu**: PostgreSQL 17, xem và truy vấn bằng pgAdmin 4. Tạo role `hyma` và database `hyma` (UTF-8, ICU `vi-VN`), rồi đặt trong `.env`: `DATABASE_URL=postgresql+psycopg://hyma:MAT_KHAU@127.0.0.1:5432/hyma`. Chuyển từ file SQLite cũ một lần: tắt server, chạy `.\.venv\Scripts\python.exe scripts/migrate_sqlite_to_postgres.py` trước khi chạy `start.ps1` (script mở SQLite chỉ đọc, từ chối database đích đã có dữ liệu, đối chiếu rồi mới commit). Vẫn chạy được không cần máy chủ bằng `DATABASE_URL=sqlite:///./data/hyma.db`.
- **Migration**: schema do `app/core/migrations.py::upgrade_database()` quản lý (tạo bảng, ALTER cũ, rồi Alembic). Khi sửa model, tạo revision: `.\.venv\Scripts\python.exe -m alembic revision --autogenerate -m "mô tả"`, xem lại file trong `db_migrations/versions/` (phải idempotent), rồi chạy lại server hoặc `scripts/init_db.py`. DB cũ chưa có bảng `alembic_version` được nhận tự động; sao lưu `data/hyma.db` trước khi nâng cấp.
- Phát triển: `pip install -r requirements-dev.txt` (kèm `httpx2` cho TestClient của Starlette).

## Giao diện React, ALS và SigLIP (tùy chọn)

- **Giao diện React** (`frontend/`: React 19, TypeScript, Vite, react-router; lucide-react cho biểu tượng, Recharts cho biểu đồ trang quản trị, Embla Carousel cho slider sản phẩm trang chủ). Bản build nằm sẵn trong `app/static/dist`, nên chạy dự án không cần Node.js. Khi sửa giao diện: `cd frontend; npm ci; npm run dev` (Vite proxy tới server :8010), rồi `npm run typecheck; npm run lint; npm test; npm run build` và commit `app/static/dist`. Đặt `FRONTEND=legacy` trong `.env` để quay lại giao diện JavaScript thuần cũ (`app/static/js`); server cũng tự dùng bản cũ khi chưa có `app/static/dist`. Markup, class và `data-*` giữ nguyên nên cùng CSS và cùng script QA (`scripts/*_qa.py`) chạy được trên cả hai bản.
- **Chữ, tương phản, giao diện tối, ảnh** (cập nhật 26/10/2026): cỡ chữ tối thiểu 11px; chữ đạt tương phản WCAG AA (axe-core: 698 → 1 vi phạm trên 19 trang, 1 ở giao diện tối; điểm còn lại là chữ trang trí "V."); giao diện tối theo hệ điều hành hoặc nút trên header; chuyển trang có View Transitions (tự tắt khi bật giảm chuyển động); ảnh dùng AVIF/WebP nhiều kích thước (`scripts/optimize_images.py`, giảm khoảng 80–90% dung lượng ảnh mỗi trang). Ảnh JPG gốc vẫn được giữ cho CLIP và bản dự phòng.
- **ALS** (`app/ai/als.py`): phân rã ma trận cho phản hồi ngầm (ALS của Hu và cộng sự, regularization không nhân theo số tương tác; NumPy thuần) trên cùng ma trận tương tác với CF. Có tại `GET /api/recommendations/als` và là phương pháp thứ tư trong **Đánh giá mô hình** của trang quản trị; không đưa vào ba chế độ của trang "Dành riêng cho bạn". Mặc định nhỏ (4 nhân tố, regularization 10) vì dữ liệu mẫu chỉ có khoảng 50 người dùng. Đo ngày 26/10/2026 trên 51 người dùng test mô phỏng (K=10, NDCG): CF 0,207 · ALS 0,192 · Hybrid 0,168 · CLIP 0,014. Tham số ALS được chọn bằng lưới nhỏ trên chính tập này nên số của ALS hơi lạc quan.
- **SigLIP / SigLIP 2** thay CLIP: đặt `CLIP_MODEL=google/siglip2-base-patch16-224` trong `.env` (lần đầu tải về cache Hugging Face, khoảng 1,5 GB), rồi vào **Gợi ý & mô hình AI → Tạo / cập nhật CLIP** (257 sản phẩm mất khoảng 3 phút trên CPU). Vector 768 chiều lưu ở `data/embeddings/<tên-mô-hình>/`; đổi mô hình làm mọi embedding cũ không còn hợp lệ cho tới khi tạo lại, và số liệu đánh giá đổi theo. Đo ngày 26/10/2026 trên bản sao dữ liệu (cùng 51 người dùng, K=10, NDCG): chỉ-CLIP 0,014 → 0,019, Hybrid 0,168 → 0,174, chênh lệch nhỏ. Mặc định vẫn là CLIP ViT-B/32 để khớp báo cáo luận văn.

## Nâng cấp giao diện & dữ liệu

Banner trang chủ và trang **Dành riêng cho bạn** được thiết kế riêng theo phong cách tạp chí: ảnh xếp lớp, typography lớn, huy hiệu vòng quay, điều hướng bộ sưu tập bằng thumbnail, bảng cảm hứng cá nhân và thẻ gu lấy từ sở thích thật. Các phần này nằm trong `atelier.js` / `atelier.css`, dùng API gợi ý hiện có. Có chuyển động nhẹ theo con trỏ trên máy tính; hỗ trợ bàn phím và giảm chuyển động. Kiểm tra riêng bằng `python scripts/atelier_qa.py` (cần Chrome, Playwright và máy chủ đang chạy).

- Trang chủ (bố cục từ 06/12/2026): banner chiến dịch, dải Sale, mua theo danh mục, Hàng mới về / Bán chạy nhất / Thịnh hành (ba tab), Mua trọn bộ phối, Dành cho bạn (gợi ý Hybrid; khách chưa đủ lịch sử thấy danh sách phổ biến ghi rõ chưa cá nhân hóa), ảnh Thiết kế nổi bật, Góc phong cách, phim và Những câu chuyện, dải cam kết, chân trang có đăng ký nhận tin.
- Hiệu ứng xuất hiện theo vùng nhìn, chuyển trang, đổi tab không tải lại cả trang, chuyển ảnh banner, hover ảnh/nút, phản hồi yêu thích, mở modal và accordion. Tự ngừng trình chiếu khi trang bị ẩn hoặc người dùng đang tương tác. `prefers-reduced-motion` tắt các chuyển động không cần thiết.
- Tìm kiếm gợi ý có debounce; lọc phong cách/ưu đãi và chip bỏ từng điều kiện; bộ lọc dạng ngăn kéo trên điện thoại; phân trang rút gọn khi nhiều trang.
- **Mùa của sản phẩm** (20/11/2026, revision Alembic 0009): cột `products.season` nhận Xuân, Hạ, Thu, Đông hoặc Quanh năm. Trang Sản phẩm có bộ lọc «Mùa» (`GET /api/products?season=Hạ`); khối “Bốn mùa của tủ đồ” ở trang chủ mở đúng bộ lọc đó và hiện số thiết kế đang bán của từng mùa (`seasons` trong `GET /api/storefront`); đồ quanh năm không tính vào thẻ nào. Mùa được gán theo quy tắc trên tên và chất liệu (`app/services/catalog/seasons.py`, không phải AI) và quản trị viên sửa được trong biểu mẫu sản phẩm. Mùa không đi vào CLIP, TF-IDF hay CF, nên embedding và số liệu đánh giá không đổi.
- Trang chi tiết có phóng to ảnh, bảng kích thước trong modal, chọn số lượng gắn với tồn kho, thông tin chất liệu/chăm sóc/giao hàng dạng accordion, đánh giá mẫu có nhãn và nút thêm giỏ cố định trên điện thoại. Từ 03/12/2026: gợi ý size theo vòng ngực và vòng eo (bảng size S–XL, số đo chỉ lưu trên trình duyệt), hướng dẫn giặt / phơi / ủi theo chất liệu (tham khảo, `frontend/src/lib/fit.ts`) và khối "Bạn đã xem gần đây" (tài khoản: `/api/history`; khách: lịch sử trên trình duyệt).
- Giỏ hàng có ô chọn từng sản phẩm và «Chọn tất cả». Nút «Xóa đã chọn» xóa các món đang được tích. Tạm tính, phí giao hàng và đơn đặt chỉ tính các món đã chọn. Các món còn lại vẫn nằm trong giỏ sau khi đặt hàng. Giỏ hàng có tiến độ miễn phí vận chuyển, chỉ dẫn các bước đặt hàng và tóm tắt cố định trên desktop. Cỡ chữ và khoảng cách được điều chỉnh trên cả các trang tài khoản và quản trị.
- Mở rộng dữ liệu bằng `python scripts/expand_demo.py`; `seed_data.py` tự gọi bước này. Có thể tái tải 240 ảnh và manifest qua `python scripts/prepare_fashion_dataset.py` (cần mạng). Script này dùng ảnh độ phân giải cao đúng source ID, không dùng lặp ảnh.
- Đã sinh CLIP thật cho cả 257 sản phẩm; sau khi thêm sản phẩm mới, chạy lại tạo embedding trước khi so sánh đầy đủ các mô hình.

```powershell
# Kiểm tra các tương tác mới: slider, quiz, chip lọc, tìm gợi ý, zoom, số lượng,
# cẩm nang, bố cục mobile, hỗ trợ giảm chuyển động và ảnh chụp mới
.\.venv\Scripts\python.exe scripts/upgrade_qa.py
```

## Chức năng đã triển khai

- Trang chủ, menu, tìm kiếm, trang catalog có lọc giới tính, danh mục, thương hiệu, giá, màu, size; sắp xếp và phân trang; có thêm "Giảm nhiều nhất" (mức tiết kiệm so với giá gốc, gồm cả chương trình giảm giá đang chạy, 05/12/2026). Ô tìm gõ không dấu đọc từ thời trang có dấu trước: "dam" ra đầm, không lẫn quần "xanh đậm"; "xanh dam" ra màu xanh đậm. Danh mục có hai tầng cha/con: lọc theo danh mục cha ra cả sản phẩm của các danh mục con (05/12/2026).
- **Bộ sưu tập** (`/bo-suu-tap`, 05/12/2026): chủ shop tự tạo bộ sưu tập gồm tên, ảnh bìa, mô tả và danh sách thiết kế theo thứ tự chọn sẵn; mỗi bộ có trang riêng, menu "Bộ sưu tập" liệt kê tối đa 4 bộ đang bật. Không có bộ sưu tập mẫu nào trong dữ liệu.
- **Flash Sale và chương trình giảm giá** (05/12/2026): giảm theo % cho một nhóm thiết kế trong một khoảng giờ; giá giảm tự tính khi đọc và tự trở lại khi hết giờ (giá gốc gạch ngang, nhãn "Flash Sale", giờ kết thúc ở trang chi tiết, dải đếm ngược dưới banner trang chủ). Giỏ, mã giảm giá và đơn hàng tính trên giá đã giảm; hai chương trình trùng nhau lấy mức lớn hơn. Lọc "ưu đãi" gồm cả sản phẩm đang trong chương trình; sắp xếp theo giá và lọc khoảng giá vẫn theo giá gốc.
- Dải thông báo chạy, banner trang chủ (ảnh và chữ từng ảnh) và link chính sách ở footer do chủ shop sửa trong quản trị; bài **Cảm hứng** (`/cam-hung`) đọc từ cơ sở dữ liệu, chỉ hiện bài đã đăng (05/12/2026). Bố cục trang chủ và mega menu giữ nguyên.
- Chi tiết thiết kế, xem nhanh, chọn size, đánh giá, danh sách yêu thích, lịch sử tương tác và hồ sơ sở thích.
- Ảnh đại diện: thêm, đổi hoặc xóa từ trang tài khoản, kéo và thu phóng trong khung tròn trước khi lưu. Máy chủ lưu lại thành JPEG vuông 512×512 dưới tên ngẫu nhiên, bỏ metadata của ảnh gốc.
- Đăng ký với tên, tên đăng nhập, email, số điện thoại, mật khẩu và nhập lại mật khẩu; xác nhận email bằng mã 6 số (hết hạn 10 phút, gửi lại tối thiểu sau 2 phút). Đăng nhập bằng email hoặc tên đăng nhập; quên mật khẩu nhận mã qua email; đăng nhập/đăng ký bằng Google hoặc Facebook (OAuth 2.0). Mật khẩu Argon2; phiên đăng nhập ngẫu nhiên lưu hash trong SQLite, cookie HttpOnly/SameSite. Không dùng mật khẩu hoặc user ID do client khai báo để thay quyền truy cập.
- Cấu hình SMTP và Google trong `.env` (xem `.env.example`). Chưa cấu hình SMTP thì mã xác nhận được ghi trong cửa sổ chạy server (chế độ dev). Tài khoản có sẵn trước bản này được coi là đã xác nhận email.
- Giỏ hàng lưu trong database, cập nhật số lượng, xóa, tính vận chuyển, đặt hàng **mô phỏng**, lịch sử đơn. Giảm tồn kho có điều kiện trong cùng transaction; hủy đơn có hoàn tồn kho và kiểm soát chuyển trạng thái.
- Gợi ý CF, CLIP và Hybrid từ API; gợi ý cá nhân hóa tại trang chủ khi đăng nhập; cold-start từ mức độ phổ biến và sở thích đăng ký.
- **Trợ lý mua sắm**. Thử “Tìm đầm đi tiệc dưới 1 triệu, size M”, “Có màu đen không?”, “Mẫu thứ hai còn M không?” rồi “Lấy mẫu đó”. Trợ lý giữ các điều kiện giữa các lượt, kiểm tra giá đang bán và size còn hàng, rồi mở màn hình chọn size để khách xác nhận thêm giỏ. Trợ lý cũng trả lời về chính sách, gợi ý Hybrid và đọc đơn hàng của khách theo phiên đăng nhập. Khách đã đăng nhập bấm nút ảnh trong ô nhập để **gửi ảnh**: ảnh đi qua tìm bằng ảnh CLIP (không gửi cho mô hình ngôn ngữ) và trợ lý trả về tối đa 6 mẫu giống ảnh; ảnh không được lưu lại trong lịch sử trò chuyện.
  - Backend giữ bộ lọc và danh sách mẫu trong 30 phút kể từ lượt hoạt động cuối. Nút **Bắt đầu lại** xóa ngữ cảnh. Nội dung chat hiện trong tab trình duyệt và nội dung đơn hàng chỉ hiện trong phiên giao diện đang mở.
  - **NVIDIA API** (tùy chọn). `NVIDIA_API_KEY` bật diễn đạt lại lời chào và hướng dẫn công khai. `NVIDIA_MODEL` mặc định là `nvidia/ising-calibration-1.5-31b`. Các câu trả lời gồm giá, tồn kho và đơn hàng do HỲ.MA dựng từ dữ liệu hiện tại.
  - Các tích hợp dùng API một lượt có thể dùng `GEMINI_API_KEY` khi thiếu khóa NVIDIA. Gemini nhận câu hỏi và dữ liệu cần để thực hiện tra cứu. Xem cấu hình ở Quản trị › Cài đặt › Tích hợp.
- Tìm bằng ảnh tải lên qua CLIP thật. Kiểm tra định dạng, dung lượng 5 MB và độ phân giải 25 MP. Không lưu ảnh tìm kiếm.
- Lọc kết quả tìm bằng ảnh theo đối tượng, danh mục, phong cách, màu và mức giá (trường form tùy chọn `gender`, `category`, `color`, `style`, `max_price`). Bộ lọc thu hẹp ứng viên **trước** khi so cosine, nên 12 kết quả là 12 món giống nhất trong nhóm đã chọn. Đổi bộ lọc thì trang tìm lại ngay với ảnh đang chọn (11/11/2026).
- Quản trị sản phẩm (tải ảnh thật, thêm/sửa/ngừng bán, bán lại, xóa vĩnh viễn sản phẩm chưa có dữ liệu, **phiếu nhập hàng** ghi số lượng theo size, giá nhập, giá bán, ngày nhập, người nhập, người nhận hàng và nhà cung cấp), **Nhà cung cấp** (danh sách, mỗi nhà cung cấp đã giao bao nhiêu phiếu, sản phẩm, tiền nhập; lọc phiếu nhập theo nhà cung cấp; đã có phiếu thì chỉ ngừng hợp tác, không xóa; không có dữ liệu mô phỏng), cảnh báo **size hết hàng** (thẻ “Cần xử lý” và khung riêng ở Tổng quan, tab “Có size hết hàng” ở Sản phẩm, size hết gạch ngang màu đỏ), trang **Thống kê** theo khoảng ngày tự chọn (doanh thu, số lượng bán, lãi gộp ước tính, bán chạy, sắp hết theo ngưỡng tự đặt, tab báo cáo **Đơn hàng** và **Khách hàng** cùng khoảng ngày; giá nhập của phiếu “Tồn đầu kỳ” là ước tính mô phỏng), trang **Giao dịch** (tiền từng đơn: đã thu, chờ thanh toán, thu khi giao, đơn hủy đã thu), **Biến thể sản phẩm** (tồn kho từng size, lọc hết hàng / còn ít), **Nhật ký hoạt động** (thay đổi của quản trị viên, lọc theo khu vực), **Lịch sử biến động kho** (nhập, bán, hoàn kho khi hủy, xuất kho, kiểm kê theo khoảng ngày), **Xuất kho** (hàng lỗi, hàng mẫu, quà tặng; không xuất quá số còn) và **Kiểm kê** (đếm thực tế từng size, tồn được đặt bằng số đếm), **Tất cả đánh giá** (duyệt trước khi đăng — mặc định tắt, ẩn, xóa cả đánh giá mô phỏng; khách báo cáo vi phạm, quản trị viên quyết định giữ hay ẩn), **Phân nhóm khách hàng** (chưa mua, mới mua, thân thiết, VIP từ 5.000.000đ, lâu không quay lại sau 90 ngày), **Thông báo** gửi trong ứng dụng tới một nhóm khách (không gửi email), **Thư viện media** (ảnh tải lên, nơi đang dùng, chỉ xóa được ảnh chưa dùng) và cài đặt **Cửa hàng** (địa chỉ, hotline, email ở chân trang và trang Liên hệ) cùng **SEO** (tiêu đề, mô tả trong HTML), CRUD danh mục/thương hiệu (danh mục dạng cây cha/con), **Bộ sưu tập** (tạo, chọn ảnh bìa, thêm sản phẩm và sắp thứ tự bằng nút lên/xuống, bật/tắt hiển thị), **Nội dung website** (dải thông báo, banner 1–5 ảnh có xem trước, link chính sách ở footer, **menu** đầu trang: 2–7 link đơn và hai thẻ ảnh của bảng “Sản phẩm”; chỉ link nội bộ; đưa về mặc định), **Trang tĩnh** (sửa chữ 4 trang chính sách và hướng dẫn, khôi phục bản gốc; tạo trang mới như “Điều khoản sử dụng”, lưu nháp rồi đăng; trợ lý mua sắm trả lời theo bản đã sửa), **Bài viết** (soạn, xem trước, lưu nháp, đăng / gỡ, xóa, đổi tên chuyên mục; chữ thuần, không HTML), **Flash Sale / Chương trình giảm giá** (chọn sản phẩm, xem trước giá sau giảm, tắt được bất cứ lúc nào; chương trình đã bắt đầu không xóa được), **Email marketing** (soạn email kèm mã giảm giá, xem trước, chọn người đăng ký bản tin hoặc một nhóm khách; **gửi chỉ là mô phỏng, không có email thật nào được gửi**; tab Hiệu quả đếm đơn thật đã dùng mã của chiến dịch), tạo/sửa/xóa người dùng (đặt lại mật khẩu, phân quyền), **quản trị tài khoản** với hai vai trò Khách hàng và Quản trị viên, đơn hàng (xóa được đơn đã hủy), mã giảm giá (tạo/sửa/xóa), tương tác, dataset và cấu hình AI. Khách mô phỏng, đơn chưa hủy và sản phẩm đã có tương tác không xóa được để giữ nguyên dữ liệu đánh giá.
- Tạo embedding, xây lại CF, chạy đánh giá ở background thread; trả ID tác vụ để giao diện thăm dò trạng thái và xem lỗi. Tác vụ bị ngắt khi khởi động lại được đánh dấu thất bại.
- Dashboard và biểu đồ lấy số liệu từ cơ sở dữ liệu; chỉ hiển thị đánh giá khi đã chạy thực tế.

### Tính năng AI mở rộng

- **Tìm bằng câu mô tả** (`/san-pham?q=…&ai=1`, nút **AI hiểu ý**): câu tiếng Việt (có hoặc không dấu) được dịch theo bảng thuật ngữ thời trang (`app/ai/semantic_search.py`, ghép cụm dài nhất trước) thành câu lệnh tiếng Anh cho CLIP, rồi xếp hạng bằng `0,65 × cos(văn bản, ảnh) + 0,35 × cos(văn bản, mô tả)`. Màu, loại đồ, đối tượng và phong cách nhận ra được cộng điểm ưu tiên. Trang hiển thị HỲ.MA đã hiểu câu như thế nào. Chưa có embedding thì lọc theo thuộc tính.
- **Hoàn thiện set đồ** (trang chi tiết, `app/ai/outfit.py`): mỗi danh mục gọi các ô bổ trợ (áo → quần/chân váy, áo khoác, giày, phụ kiện). Danh mục được xếp vào nhóm theo tên (`category_group` trong `app/repositories/catalog.py`: áo, quần, chân váy, váy liền, áo khoác, set, giày, phụ kiện), nên danh mục mới tạo trong trang quản trị (Áo thun, Quần jeans, Váy ngắn…) tự tham gia phối đồ, tìm kiếm AI và giá treo đồ. Ứng viên cùng đối tượng, còn hàng, chấm `0,55 × tương đồng thẩm mỹ CLIP + 0,30 × hài hòa màu + 0,15 × cùng phong cách`. Mỗi ô có 3 lựa chọn thay thế ("Đổi món") và lý do phối.
- **Giải thích từng gợi ý**: “Vì bạn đã thêm vào giỏ *X*”. Món lịch sử đóng góp nhiều nhất được tìm bằng chính số hạng của mô hình (CF: trọng số × similarity, CLIP: trọng số × cosine, ALS: cosine vector ẩn). Hybrid hiển thị thêm tỉ lệ Hành vi / Hình ảnh trong điểm cuối.
- **Đánh giá online và A/B test** (quản trị → **Đánh giá online (A/B)**): ghi lượt hiển thị (≥ 50% thẻ trên màn hình) và lượt nhấp của từng vị trí gợi ý vào bảng `rec_events`. Tính CTR và chuyển đổi (thêm giỏ hoặc mua trong 24 giờ sau khi nhấp). Thí nghiệm A/B chia người dùng cố định theo băm SHA-256, so sánh hai phương pháp bằng kiểm định z hai tỉ lệ. Khách chưa đăng nhập được nhận diện bằng một ID ngẫu nhiên lưu trong trình duyệt.
- Khi khởi động, server nạp CLIP và dựng sẵn mô hình gợi ý ở luồng nền (`CLIP_WARMUP=true`), để lần tìm kiếm đầu tiên và trang chủ đầu tiên sau khi chạy lại không phải chờ (trước 09/12/2026 lần xem gợi ý đầu mất khoảng 6 giây).
- **Tốc độ gợi ý**: mô hình đã fit (CF/ALS/EASE/RP3β, Markov) được giữ trong bộ nhớ và chỉ fit lại khi bảng tương tác hoặc danh mục thay đổi (nhận biết bằng một truy vấn đếm/tổng). Metadata embedding được đọc bằng một truy vấn thay vì một truy vấn cho mỗi sản phẩm. Hybrid qua HTTP giảm từ khoảng 400 ms xuống khoảng 100 ms trên dữ liệu demo.
- **Giới hạn tần suất cho AI**: tìm bằng ảnh và tìm bằng câu mô tả tối đa `AI_RATE_LIMIT_PER_MINUTE` lần/phút mỗi IP (mặc định 30), vượt quá trả HTTP 429.
- **Gợi ý theo phiên và độ mới**: món tương tác thứ n tính từ món gần nhất được nhân γⁿ (mặc định γ = 0,7, chọn trên dữ liệu Amazon thật) trong CF, EASE, RP3β và hồ sơ CLIP. Trang chủ có dải **Vì bạn vừa xem** (`/api/recommendations/session`), dựa trên tối đa 10 món vừa xem lưu trong trình duyệt, nên khách chưa đăng nhập cũng có gợi ý.
- **Quản lý mô hình** (quản trị → Gợi ý & mô hình AI): chọn mô hình hành vi cho Hybrid (CF, ALS, EASE, RP3β), chỉnh siêu tham số và γ, cộng thêm hai thành phần vào Hybrid: chuỗi mua kế tiếp (Markov bậc 1, `ai/sequence.py`) và độ giống mô tả TF-IDF (`ai/text_similarity.py`). Có hai nút chọn sẵn: **Cấu hình gốc** (mặc định của mã nguồn, CF + CLIP, đúng công thức trong luận văn) và **Tối ưu cho dữ liệu thật (Amazon)** (RP3β + 0,2 Markov + 0,2 TF-IDF, NDCG@10 0,108 trên Amazon Fashion). Nút thứ ba **Tối ưu cho cửa hàng (RP3β + CLIP)** áp dụng preset `shop`, chọn trên tập kiểm định của dữ liệu cửa hàng (chọn lại ngày 28/11/2026; trước đó là ALS + CLIP); database `hyma` dùng preset này cùng α = 0,75 (xem [Cập nhật 28/11/2026](#cập-nhật-28112026-catalog-404-thiết-kế-1500-khách-mô-phỏng)). Nhóm **Nhánh CLIP** của form chỉnh tỉ trọng ảnh (`image_weight`, mặc định 0,6, phần còn lại là văn bản) và quy tắc α hiệu dụng (`cold_ramp`, mặc định bật). Markov và TF-IDF nằm trong nhóm **Phần mở rộng (ngoài CF + CLIP)**. Phần đánh giá so sánh đủ 6 mô hình theo cấu hình đang dùng.

### Thương mại điện tử

- **Mã giảm giá**: giảm theo %, giảm số tiền, hoặc miễn phí vận chuyển; hỗ trợ đơn tối thiểu, mức giảm tối đa và số lượt. Lượt dùng được đếm bằng câu lệnh UPDATE có điều kiện, nên hai người không cùng lấy được lượt cuối. Có 3 mã minh họa: `HYMA10`, `CHAOBAN`, `FREESHIP`. Quản trị → **Mã giảm giá**. Ở trang thanh toán (từ 11/12/2026), dưới ô nhập mã có danh sách **"Mã của bạn"** lấy từ ví voucher (`GET /api/vouchers`): bấm một mã để áp dụng, bấm lại để bỏ. Mã đơn này chưa dùng được vẫn hiện nhưng bị khóa và có lý do: thiếu bao nhiêu tiền để đủ đơn tối thiểu, hoặc mã miễn phí vận chuyển khi đơn đã được miễn phí. Máy chủ vẫn kiểm tra lại mã khi áp dụng (`/api/cart/voucher`). Hiện 4 mã đầu, còn lại mở bằng "Xem thêm".
- **Phí vận chuyển theo khu vực**: chọn 1 trong 34 tỉnh/thành (từ 01/07/2025) khi đặt hàng. Kho giả định ở TP.HCM: nội thành 20.000đ (1–2 ngày), miền Nam 30.000đ, miền Trung & Tây Nguyên 35.000đ, miền Bắc 40.000đ. Miễn phí cho đơn từ 999.000đ.
- **Thanh toán, không cần đăng ký doanh nghiệp**: COD, **VietQR** và **payOS**.
  - **VietQR** (`app/services/commerce/vietqr.py`): mã QR có sẵn số tiền và nội dung `HYMA<mã đơn>`. Khách có thể báo đã chuyển khoản. Quản trị đối soát thủ công bằng mã tham chiếu sao kê, số tiền, nội dung và thời điểm giao dịch. Hệ thống lưu người xác nhận và ngăn dùng lại mã tham chiếu cho đơn khác tại cùng tài khoản nhận. Đơn chưa xác nhận dừng trước bước chuẩn bị hàng. Cấu hình bằng `VIETQR_BANK`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`.
  - **payOS** (`app/services/commerce/payos.py`, của Casso, cá nhân đăng ký được tại https://my.payos.vn): tạo link thanh toán ký HMAC-SHA256. Đơn được xác nhận tự động qua webhook có chữ ký. Trang trả về không có chữ ký, nên hệ thống hỏi lại trạng thái từ API payOS trước khi tin. Khi payOS xác nhận đã trả, khách về trang xác nhận của đơn (`/thanh-toan?don=<id>`); các trường hợp khác về trang Đơn hàng để thanh toán lại. Cấu hình bằng các khóa `PAYOS_*`.
  - Chưa cấu hình thì lựa chọn tương ứng hiển thị là chưa sẵn sàng.
  - **Hạn thanh toán**: đơn VietQR/payOS giữ hàng trong `PAYMENT_TIMEOUT_MINUTES` phút (mặc định 30). Trang Đơn hàng hiện "Thanh toán trước HH:MM"; link payOS đóng đúng hạn đó (`expiredAt`). Sau hạn cộng thêm 5 phút ân hạn, đơn chưa thanh toán tự hủy: hoàn kho, trả lượt voucher, báo cho khách. Việc dọn chạy mỗi phút ở luồng nền và mỗi lần mở danh sách đơn.
    - Đơn payOS được hỏi lại payOS trước khi hủy: nếu đã trả tiền mà webhook bị lỡ thì chuyển sang "Đã thanh toán"; nếu không gọi được payOS thì để lại cho lượt sau.
    - Đơn khách đã báo "Tôi đã chuyển khoản" không tự hủy, chờ cửa hàng xác nhận.
  - Một đơn payOS không bao giờ có hai link cùng trả được: hủy đơn (khách, cửa hàng hoặc quá hạn) thì đóng link payOS. "Thanh toán lại" hỏi payOS trước: link cũ đã trả thì ghi nhận đơn đã thanh toán, chưa trả thì đóng link cũ rồi mới tạo link mới.
- **Theo dõi đơn hàng**: sau khi đặt, trang xác nhận đơn (`/thanh-toan?don=<id>`, đọc từ máy chủ) hiện mã đơn, phương thức và trạng thái thanh toán, địa chỉ giao, các dòng tiền và nút "Theo dõi đơn hàng" mở đúng đơn trong trang Đơn hàng; chỉ ghi "Đã thanh toán" khi máy chủ đã kiểm tra giao dịch. Email xác nhận khi đặt hàng (liệt kê món, phí ship, giảm giá, tổng). Mỗi lần đổi trạng thái hoặc thanh toán được ghi vào dòng thời gian (`order_events`) và báo cho khách (trong ứng dụng và qua email; tài khoản mô phỏng không nhận email). Khách **tự hủy đơn** khi đơn chưa giao và chưa thanh toán trực tuyến: kho và lượt voucher được trả lại. Đơn COD được tính là đã thanh toán khi chuyển sang “Đã giao”.
- **Thông báo** (chuông trên thanh đầu trang, trang `/thong-bao`): báo khi đơn đổi trạng thái, khi thiết kế yêu thích giảm giá hoặc có hàng trở lại, và tin cửa hàng do quản trị viên gửi. Số chưa đọc trên chuông tự cập nhật mỗi phút khi tab đang mở, ngay khi quay lại tab và khi bấm "đã đọc" (05/12/2026); không có thông báo đẩy của trình duyệt. Từ 05/12/2026 quản trị → Hệ thống → Cài đặt → Thông báo có 6 công tắc (email kèm thông báo đơn hàng, báo giảm giá, báo có hàng trở lại, email cho hai loại đó, báo kết quả duyệt đánh giá, email tin liên hệ cho quản trị viên), mặc định bật; thông báo đơn hàng trong ứng dụng luôn gửi. Mục Tích hợp bên cạnh chỉ đọc: dịch vụ ngoài nào đã cấu hình, cần khóa nào trong `.env`, địa chỉ callback phải khai báo; không bao giờ hiện giá trị bí mật.
- **Đối soát** (05/12/2026, quản trị → Bán hàng → Thanh toán → Đối soát): theo khoảng ngày đặt đơn, mỗi cách thanh toán có tiền phải thu, đã ghi nhận (COD tính khi đơn "Đã giao") và chưa ghi nhận; tab Cần xử lý liệt kê đơn đã trả tiền mà bị hủy (cần hoàn), đơn ghi đã thanh toán nhưng thiếu mốc thanh toán, đơn khách báo đã chuyển khoản, đơn trực tuyến đã giao mà chưa thu; thêm tab chứng từ và hoàn tiền. **Chỉ so dữ liệu trong hệ thống, tiền là mô phỏng**, không gọi payOS hay ngân hàng.
- **Sổ địa chỉ** (05/12/2026, trang Tài khoản → Sổ địa chỉ): lưu tối đa 10 địa chỉ nhận hàng, đúng một địa chỉ mặc định; thêm, sửa, xóa, đặt mặc định. Địa chỉ trong các đơn trước được gợi ý để lưu nhanh. Trang thanh toán điền sẵn địa chỉ mặc định, có ô chọn địa chỉ đã lưu và ô "Lưu địa chỉ này vào sổ" khi nhập địa chỉ mới. Đơn hàng vẫn chép địa chỉ lúc đặt, nên sửa hay xóa trong sổ không đổi đơn cũ.
- **Đổi trả & hoàn tiền** (05/12/2026, `/doi-tra`): trong 30 ngày từ lúc đơn được giao, khách chọn đổi size hoặc trả hàng hoàn tiền ngay trên đơn ở trang Đơn hàng của tôi, chọn sản phẩm và số lượng, lý do, ghi chú, có thể kèm một ảnh. Cửa hàng xử lý ở quản trị → Bán hàng → Đổi trả & hoàn tiền: duyệt hoặc từ chối (cần lý do), đã nhận hàng trả (sản phẩm cộng lại vào kho), rồi hoàn tiền hoặc gửi hàng đổi (trừ kho size mới). Số tiền hoàn = giá đã trả trừ phần giảm của mã, không gồm phí vận chuyển. **Hoàn tiền và vận chuyển trả hàng là mô phỏng**, kể cả đơn payOS: không có tiền thật được chuyển. Mỗi bước ghi vào dòng thời gian đơn và báo cho khách.
- **Điểm thưởng và hạng thành viên** (`/diem-thuong`): đơn đã giao cộng 1 điểm cho mỗi 10.000đ. Điểm tích lũy từ đơn sau điều chỉnh hoàn tiền dùng để tính hạng Thành viên, Bạc (100), Vàng (250), Kim cương (500). Tại Thanh toán, khách chọn điểm dùng với tỷ lệ **1 điểm = 100đ** tiền hàng sau voucher. Hủy đơn hoàn lại điểm đã dùng. Trả hàng hoàn tiền ghi riêng phần tiền hàng đã trả và phần điểm được hoàn. Quản trị → Khách hàng → Thành viên xem lịch sử hoặc cộng/trừ điểm kèm lý do.
- **Tra số lượng bán theo sản phẩm**: Quản trị → Thống kê → Sản phẩm & tồn kho. Chọn từ ngày, đến ngày rồi tìm theo tên hoặc mã và chọn sản phẩm. Báo cáo cộng số lượng mọi size theo ngày đặt tại Việt Nam, loại đơn hủy và hiện 0 cho sản phẩm chưa bán trong kỳ.
- Trong **Quản trị → Thống kê → Sản phẩm & tồn kho**, xem tổng số mẫu, số chiếc tồn, mẫu sắp hết hoặc hết hàng, chính sách theo mẫu và số chiếc đã bán còn hạn, sắp hết hạn hoặc hết hạn bảo hành. Quản trị viên đặt số ngày bảo hành trong form sản phẩm. Hệ thống lưu số ngày khi khách đặt đơn và tính hạn từ lúc giao thành công. Đơn cũ thiếu dữ liệu hiển thị “Chưa có dữ liệu”.
- Khách xem hạn và gửi yêu cầu tại **Chi tiết đơn hàng**. Trong **Quản trị → Bán hàng → Quản lý bảo hành**, tra theo khách, sản phẩm hoặc mã đơn, xem các đơn còn từ 1 đến 7 ngày, tiếp nhận, hoàn tất hoặc từ chối yêu cầu. Nút **Xuất Excel** dùng trạng thái bảo hành và sản phẩm đang lọc.
- **Trang Tài khoản: số điện thoại, voucher, đánh giá, thiết bị khác** (05/12/2026):
  - Hồ sơ có ô số điện thoại (để trống là xóa). Trang thanh toán điền sẵn số này khi khách nhập địa chỉ mới; sửa ở bước thanh toán không đổi hồ sơ.
  - **Voucher của tôi** (`/tai-khoan#voucher`): ba nhóm Dùng được, Đã dùng (kèm đơn đã dùng), Hết hạn; mỗi mã có điều kiện, hạn dùng, số lượt còn lại và nút "Sao chép mã". Mã cửa hàng đang tắt không hiện.
  - **Đánh giá của tôi** (`/tai-khoan#danh-gia`): món trong đơn đã giao mà khách chưa đánh giá, có nút "Viết đánh giá" mở form ngay tại trang; lịch sử đánh giá kèm số sao, ảnh và trạng thái duyệt.
  - **Đăng xuất mọi thiết bị khác** (mục Bảo mật): hỏi xác nhận, giữ thiết bị đang dùng, không cần đổi mật khẩu.
  - **Thiết bị đang đăng nhập** (05/12/2026, cùng mục Bảo mật): danh sách các phiên còn hạn với tên thiết bị đọc từ trình duyệt (ví dụ "Safari trên iPhone"), lúc đăng nhập và lần dùng gần nhất; thiết bị đang dùng đứng đầu. Mỗi thiết bị khác có nút Đăng xuất riêng. HỲ.MA không lưu địa chỉ IP; phiên tạo trước ngày này hiện là "Thiết bị chưa rõ".
  - **Đổi email đăng nhập** (05/12/2026, nút "Đổi email" dưới ô Email của hồ sơ): nhập email mới và mật khẩu hiện tại, HỲ.MA gửi mã 6 số tới email mới; email chỉ đổi khi nhập đúng mã. Sau đó các thiết bị khác bị đăng xuất và email cũ nhận thư báo (email mới được che bớt). Email đã có tài khoản khác dùng chỉ bị báo ở bước nhập mã, để người ngoài không dò được email nào đã đăng ký. Tài khoản Google/Facebook chưa có mật khẩu cần đặt mật khẩu qua "Quên mật khẩu" trước.
- **Đánh giá sản phẩm** hiển thị điểm trung bình, phân bố số sao và bộ lọc đánh giá có ảnh. Tài khoản có đơn **Đã giao** chứa đúng sản phẩm mới có thể viết, sửa hoặc thêm ảnh đánh giá. Điểm sao và số đánh giá công khai áp dụng cùng điều kiện. Đánh giá mẫu hợp lệ vẫn có nhãn mô phỏng.
- Chạy `python scripts/seed_demo_reviews.py` để xem trước tối đa 120 nhận xét mô phỏng, mỗi mẫu một nhận xét từ tài khoản có đơn demo đã giao chứa sản phẩm. Thêm `--apply` để đăng các nhận xét này trên cơ sở dữ liệu local.
- **Đã bán** cộng số chiếc theo các biến thể của sản phẩm trong đơn chưa hủy và ghi rõ phần mô phỏng. Trên cơ sở dữ liệu demo local, `python scripts/seed_demo_sales.py` kiểm tra tổng hiện tại ở chế độ chỉ đọc. Thêm `--apply` để bổ sung phần còn thiếu đến 1.956 bằng các đơn mô phỏng.
- **So sánh** tối đa 3 thiết kế (`/so-sanh`): giá, chất liệu, màu, size còn hàng, đánh giá; giá thấp nhất và đánh giá cao nhất được làm nổi bật.
- **Luồng đơn hàng** đi từ Chờ xác nhận qua Đã xác nhận, Đang chuẩn bị, Đang giao và Hoàn thành. Có thể hủy ở hai bước đầu hoặc ghi nhận giao hàng thất bại khi đang giao. Từ 18/12/2026, bước Hoàn thành thuộc về khách: khách bấm **Đã nhận được hàng** ở mục Đơn hàng, quản trị viên không đánh dấu được; nếu khách chưa xác nhận, đơn tự hoàn thành sau 7 ngày ở Đang giao (lượt quét nền mỗi phút). Trạng thái thanh toán thuộc đơn và trạng thái đổi trả thuộc từng yêu cầu đổi trả.
- **Tổng quan quản trị** (`/api/admin/overview`): chọn 7, 30, 90 ngày hoặc **Tùy chọn** một khoảng ngày (tối đa 366 ngày). Sáu chỉ số kinh doanh (mỗi thẻ ghi số kỳ trước, có đường xu hướng theo ngày và bấm vào để mở trang chi tiết), đường doanh thu thuần 6 tháng, vòng trạng thái đơn, cột doanh thu theo danh mục và xếp hạng sản phẩm bán chạy. Mở **Phân tích chi tiết** để xem doanh thu, tương tác theo ngày, hiệu quả gợi ý, từ khóa, sản phẩm xem nhiều và đơn gần đây.
- **Nhật ký từ khóa tìm kiếm** (bảng `search_logs`, revision 0015): trang `/san-pham` ghi từ khóa ẩn danh (không kèm tài khoản), mỗi từ khóa một lần khi kết quả đã hiện; lặp lại trong 30 phút và trình duyệt tự động không được tính. `scripts/simulate_searches.py` tạo lượt tìm **mô phỏng** cho khách mô phỏng (mặc định chỉ in, `--apply` mới ghi và chỉ thay các dòng mô phỏng).
- **Thống kê và xuất dữ liệu** (dashboard quản trị, chọn 7/30/90/365 ngày):
  - Phễu xem → yêu thích → giỏ → mua.
  - Doanh thu theo ngày, giá trị đơn trung bình, tỉ lệ hủy, phí vận chuyển, voucher và phương thức thanh toán.
  - Top 10 sản phẩm bán chạy.
  - Doanh thu đến sau khi nhấp gợi ý (trong 24 giờ).
  - **Xuất Excel (.xlsx)**. Nút **Xuất toàn bộ Excel** ở Tổng quan tải báo cáo theo quyền của tài khoản, gồm thống kê theo kỳ và các bảng chi tiết như Danh mục, Thương hiệu, Kho, Đơn hàng, Khách hàng, Marketing và AI. Nút **Xuất Excel** ở từng mục tạo một trang tính cho mục đang mở. Ví dụ, Danh mục con chỉ xuất các danh mục con đang được lọc. Các bảng đơn hàng, sản phẩm, tương tác, đánh giá mô hình và sự kiện gợi ý vẫn có file CSV ở Tổng quan.
- Migration 0004, 0005 và 0006 thêm các bảng và cột trên. Các migration chỉ thêm, không sửa dữ liệu cũ: mỗi đơn cũ được thêm một mốc đầu tiên trên dòng thời gian, `shipping_fee` được tính lại từ số tiền đã lưu, và `payment_ref` (mã link payOS gần nhất, dùng khi kiểm tra đơn sắp hết hạn) để trống cho đơn cũ.

## Hai vai trò và dữ liệu gợi ý (07/12/2026)

- Đăng nhập bằng mật khẩu, xác nhận email, đặt lại mật khẩu và OAuth dùng cùng quy tắc chọn đích. Khách mặc định về Dành riêng cho bạn, quản trị về Quản trị. Các trang nội bộ hợp lệ được giữ theo quyền. Quản trị đăng nhập Google/Facebook bằng danh tính đã liên kết.

- Quản trị viên quản lý sản phẩm, danh mục, tồn kho và đơn hàng. Trang Khách hàng hỗ trợ khóa/mở tài khoản có nhật ký. Khóa thu hồi toàn bộ phiên. Tài khoản mang vai trò cũ chờ quản trị chọn vai trò, vẫn giữ giá trị và liên kết cũ tới khi có lựa chọn rõ ràng.
- Revision 0030 bổ sung trường khóa tài khoản và tên, ảnh, size, màu sản phẩm tại lúc đặt. Đơn cũ tiếp tục hiển thị từ catalog với `snapshot: false`. Đơn mới dùng dữ liệu lúc đặt trong lịch sử khách, quản trị và đổi trả.
- Tương tác của quản trị viên được loại khỏi huấn luyện, đánh giá và báo cáo hành vi. Các dòng lịch sử vẫn đọc được trong bản xuất thô với cờ nội bộ. Bản sao lưu ngày 07/12 có **85.214** tương tác, gồm **85.004** dòng mô phỏng, **145** dòng không mô phỏng của quản trị và **65** dòng không mô phỏng của khách.
- Tín hiệu `purchase` là **đặt đơn thành công (ý định mua mạnh)**. Mỗi đơn ghi tối đa một tín hiệu cho mỗi sản phẩm, dù mua nhiều size. Tương tác mới ghi nguồn từ máy chủ. Tín hiệu checkout lưu liên kết đơn và mã đặt hàng. Hủy hay hết hạn giữ lại tín hiệu. Khi một đơn hủy được xóa hợp lệ, mã đơn vẫn còn trên tín hiệu. Revision 0031 để trống các trường này cho dữ liệu cũ.
- Đánh giá trước/sau lọc và kết quả năm seed được lưu riêng. Báo cáo ghi rõ môi trường kiểm thử, so sánh với run #44 và các thao tác trên `hyma` cần duyệt. [Nghiệm thu hai vai trò](docs/acceptance/nghiem-thu-2-vai-tro-2026-12-07.md)

## Quản trị theo góp ý và file 5 nhóm chức năng (09/12/2026)

- **Một quản trị viên**: cửa hàng không có nhân viên. Form Khách hàng không còn lựa chọn "Quản trị viên"; API trả 409 khi tạo tài khoản quản trị mới hoặc nâng một khách lên quản trị.
- **Sản phẩm bán chậm** (Thống kê → Sản phẩm → Bán chậm): mẫu đang bán còn hàng, bán ít nhất trong kỳ, gồm cả mẫu chưa bán chiếc nào; có lần bán gần nhất, ngày lên kệ, vốn tồn và nút Xuất Excel.
- **Hai ngưỡng tồn kho có tên riêng**, chỉnh ở Cài đặt → Ngưỡng & mục tiêu: "Tổng tồn thấp" (cả thiết kế còn ≤ 5 chiếc, trang Sản phẩm, Tổng quan, Thống kê) và "Size sắp hết" (một size còn 1–2 chiếc, trang Kho, Biến thể, chuông thông báo). Cùng chỗ đó đặt mục tiêu doanh thu tháng.
- **Danh sách sản phẩm**: mã HYMA-xxxxx dưới tên, số đã bán và lượt xem 30 ngày, size dưới số tồn, ô đổi Đang bán / Ngừng bán ngay trong bảng, lọc theo khoảng giá (Xuất Excel theo đúng bộ lọc), chọn nhiều dòng để ngừng bán hoặc mở bán lại một lần.
- **Kho**: biểu đồ nhập và bán theo tháng (12 tháng, không tính phiếu tồn đầu kỳ mô phỏng), bảng "Cần chú ý" có nút Nhập hàng mở sẵn phiếu nhập. Phiếu nhập có ô **Người nhận hàng** (revision 0035).
- **Thống kê → Doanh thu**: top 5 khách theo doanh thu (không tính tài khoản quản trị), 5 đơn gần đây, tóm tắt cửa hàng, doanh thu 6 tháng so với đường mục tiêu.
- **Đơn hàng**: thẻ số liệu theo kỳ, nút Tuần / Tháng / Năm, cách thanh toán dưới số tiền, menu ⋮ để xác nhận hoặc hủy ngay trong danh sách. **Khách hàng**: 6 thẻ số liệu, cột Tổng chi và Mua gần nhất.
- Kế hoạch: [.claude/plans/2026-12-09-admin-reference-ui.md](.claude/plans/2026-12-09-admin-reference-ui.md), [.claude/plans/2026-12-09-slow-sellers.md](.claude/plans/2026-12-09-slow-sellers.md), [.claude/plans/2026-12-09-receipt-received-by.md](.claude/plans/2026-12-09-receipt-received-by.md).

## CLIP thật và chuẩn bị mô hình

```powershell
.\.venv\Scripts\python.exe scripts/generate_embeddings.py
.\.venv\Scripts\python.exe scripts/train_cf.py
.\.venv\Scripts\python.exe scripts/evaluate_models.py 5
```

Hoặc đăng nhập quản trị → **Gợi ý & mô hình AI** → tạo đặc trưng → xây dựng CF → **Đánh giá mô hình**.

CLIP `openai/clip-vit-base-patch32` chạy PyTorch trên CPU. Lần đầu cần mạng để tải trọng số từ Hugging Face (hàng trăm MB, lưu trong cache của máy). Lần sau tái sử dụng cache. Encoder nạp lười một lần mỗi tiến trình và tái sử dụng. Sinh embedding trước, không chạy CLIP cho cả catalog trong mỗi lượt xem trang.

Ảnh hợp lệ được encode thành 512 chiều; văn bản dùng metadata tiếng Anh có sẵn vì CLIP này được tối ưu cho tiếng Anh. Kết hợp `normalize(0.6 × ảnh + 0.4 × văn bản)`. Thiếu ảnh dùng vector văn bản thật và ghi `image_available=False`. Fingerprint bao gồm model, metadata và nội dung ảnh; không dùng embedding ngẫu nhiên, không dùng kết quả cũ sau khi sản phẩm đổi. Vector ảnh, văn bản và kết hợp lưu `.npz`; database lưu metadata và đường dẫn.

**Đa dạng hóa (MMR, 11/11/2026).** Tham số `mmr_lambda` trong *Gợi ý & mô hình AI → Nâng cao* sắp lại top-K đã lọc: mỗi món kế tiếp có điểm `λ · độ liên quan − (1 − λ) · độ giống CLIP lớn nhất với các món đã chọn` (`app/ai/diversity.py`, 40 ứng viên đầu). Mặc định λ = 1 (tắt), nên mọi số liệu đã công bố không đổi. *Đánh giá mô hình* có bảng đánh đổi cho λ ∈ {1; 0,9; 0,8; 0,7; 0,5}. Trên bản sao database `hyma` ngày 11/11/2026 (649 người dùng test, ALS + CLIP, K = 10): λ = 1 NDCG 0,1626 / đa dạng 0,348; λ = 0,8 NDCG 0,1647 / đa dạng 0,354; λ = 0,5 NDCG 0,1604 / đa dạng 0,374. Chênh lệch NDCG rất nhỏ, chưa kiểm định ý nghĩa.

Khi chưa có embedding, trang mua sắm vẫn chạy; API ghi rõ fallback phổ biến hoặc cùng danh mục. Tìm bằng ảnh báo HTTP 503 thay vì giả lập CLIP.

## Nguyên lý gợi ý

```mermaid
flowchart LR
    A[Xem / thích / giỏ / mua] --> B[PostgreSQL: tương tác có trọng số]
    B --> C[Ma trận thưa user–item]
    C --> D[Cosine item–item CF]
    E[Ảnh và văn bản sản phẩm] --> F[CLIP 512 chiều]
    F --> G[Cache NumPy]
    B --> H[Hồ sơ CLIP có trọng số]
    G --> H
    D --> I[Chuẩn hóa điểm và kết hợp]
    H --> I
    I --> J[Lọc hàng ngừng bán / hết hàng / đã mua]
    J --> K[Gợi ý và lý do có tín hiệu thật]
```

CF sử dụng SciPy CSR và cosine similarity giữa vector tương tác của từng item; bỏ đường chéo, tính tổng similarity có trọng số theo profile. Trọng số xem=1, yêu thích=3, giỏ=4, mua=5. API view debounce 30 phút; lúc xây profile/CF khống chế một hành vi user–item mỗi ngày để giảm spam.

`Hybrid = α × scale(CF) + (1 − α) × scale(CLIP)`, với `scale(x) = max(x, 0) / max(x)`. α mặc định 0,5, điều chỉnh trên admin. α hiệu dụng giảm khi dưới 5 sản phẩm tương tác; thành phần không có tín hiệu được bỏ. Sản phẩm đã mua bị loại khỏi gợi ý, nhưng vẫn tìm được trong catalog. Không đủ tín hiệu thì trả fallback được ghi rõ trong API.

CF được tính từ lịch sử tương tác hiện tại nên tương tác mới có tác dụng ngay. Lệnh xây lại CF cũng lưu snapshot ma trận similarity cho báo cáo. Với catalog lớn, nên chuyển sang model cache có version và job queue riêng thay vì xây ma trận nhỏ mỗi request như bản local này.

## Đánh giá có kiểm soát

Mỗi người có ít nhất 3 sản phẩm khác nhau: giữ sản phẩm tương tác cuối làm test. Loại **mọi tương tác với sản phẩm test của chính người đó** và mọi sự kiện từ thời điểm cutoff trở đi khỏi train. Chỉ dùng train để xây CF và profile CLIP. Không dùng lịch sử test để xếp hạng.

Ba phương pháp dùng cùng tập ứng viên: toàn catalog đang hoạt động, trừ sản phẩm đã thấy trong train. Mọi item ngoài target là negative candidate; không negative sampling. Tính Precision@K, Recall@K, NDCG@K, Hit Rate, Catalog Coverage và thời gian chấm điểm/xếp hạng. Latency không gồm tải model, I/O, tạo embedding.

Cần tối thiểu 3 người đánh giá hợp lệ và embedding cho mọi sản phẩm để chạy so sánh. Với một target mỗi người, Recall bằng Hit Rate. Catalog nhỏ và K lớn có thể tạo Recall cao; không xem đó là bằng chứng chất lượng trên dữ liệu thương mại.

### Dữ liệu hành vi theo phiên (09/11/2026)

> Mục này giữ làm lịch sử: báo cáo luận văn VER3 trích dẫn các số liệu dưới đây (tác vụ #17). Số liệu hiện hành, sau khi dựng lại catalog và tăng lên 1.500 khách mô phỏng, nằm ở mục [Cập nhật 28/11/2026](#cập-nhật-28112026-catalog-404-thiết-kế-1500-khách-mô-phỏng).

Dữ liệu seed cũ chỉ có 51 người dùng đánh giá được. Tương tác được bốc ngẫu nhiên, độc lập, theo một nhãn duy nhất là phong cách, mà nhãn này do biên tập gán chứ không suy ra từ ảnh. Vì vậy thứ tự tương tác và nội dung ảnh không mang tín hiệu: CLIP thấp hơn cả Popularity, và khoảng tin cậy rộng khoảng ±0,10 nên số liệu dao động mạnh giữa các lần chạy.

`expand_behaviour()` (`app/services/demo/expansion.py`, chạy trong `seed_data.py` / `expand_demo.py`, một lần, cờ `expanded_behaviour_v3`) thêm **600 khách mô phỏng** với 17.207 tương tác trong 90 ngày, đều gắn `simulated`:

- **Gu.** Mỗi khách có đối tượng (Nữ/Nam), 2 loại đồ, 2 màu, một mục đích dùng (Casual/Sports/Formal) và ngân sách. Đối tượng, màu gốc và mục đích lấy từ metadata Fashion Product Images; đây là thuộc tính thật, nhìn thấy được trên ảnh. Nhãn phong cách biên tập không được dùng.
- **Phiên mua sắm.** Số phiên theo phân phối đuôi dài (Pareto), mỗi phiên trung bình khoảng 3 lượt xem. Lượt sau có 60% xem tiếp món cùng loại đồ, còn lại nhảy sang món khác. Mỗi lượt xem có thể dẫn đến yêu thích (10%), thêm giỏ (7%), và từ giỏ đến mua (40%). Độ phổ biến của từng sản phẩm theo phân phối log-normal.
- **Tham số cố định trước.** Mọi tham số (`TASTE`, `SESSION`, seed `11092026`) được đặt trước khi chạy đánh giá và không chỉnh theo kết quả.
- **Không tự tạo lợi thế.** Bộ sinh không đọc embedding CLIP, log tương tác hay mô hình đang so sánh.

Đây vẫn là **dữ liệu mô phỏng**: chỉ chứng minh mô hình học được kiểu hành vi đã giả định, không thay cho dữ liệu thật (mục Amazon) hay A/B test. Sao lưu trước khi thêm dữ liệu: `data/hyma-backup-truoc-du-lieu-hanh-vi-2026-11-09.dump` (`pg_restore`).

**Bám đề tài: Hybrid = lọc cộng tác + CLIP.** Đề tài là *"Xây dựng hệ gợi ý lai ghép cho sản phẩm thời trang: Lọc cộng tác kết hợp đặc trưng đa phương thức CLIP"*. Vì vậy cấu hình chính chỉ gồm hai nhánh: hành vi (CF) và nội dung (CLIP ảnh + văn bản). Markov và TF-IDF là **phần mở rộng**, mặc định tắt (preset Amazon).

**Chọn cấu hình trên tập kiểm định.** Tập kiểm định được tách từ train, gồm món áp chót của mỗi người. Tập test không dùng để chọn. Lưới thử:

- nhánh hành vi: CF, RP3β, EASE (γ 0,7 và 1), 6 cấu hình ALS;
- tỉ trọng ảnh của CLIP w: 0 / 0,3 / 0,6 / 0,8 / 1;
- hai cách tính nhánh CLIP: hồ sơ trung bình hoặc CLIP-kNN;
- α: 0–1;
- quy tắc α hiệu dụng α · min(1, n/5) so với α cố định.

| NDCG@10 trên tập kiểm định (α = 0,5) | Giá trị |
| --- | --- |
| CF cosine (γ = 1) đứng riêng | 0,083 |
| CF cosine + CLIP (công thức luận văn) | 0,104 |
| ALS đứng riêng | 0,140 |
| **ALS + CLIP 0,6 / 0,4** | **0,152** |
| ALS + CLIP 0,3 / 0,7 | 0,156 (không giữ: qua 5 seed bằng 0,6 / 0,4) |
| RP3β + CLIP + 0,2 Markov + 0,2 TF-IDF (mở rộng) | 0,152 |

- **Chọn:** preset `shop` = ALS (4 nhân tố, λ = 10) + CLIP 0,6 / 0,4, α = 0,5, γ = 0,7. Database `hyma` dùng cấu hình này từ 09/11/2026; thay đổi có ghi nhật ký và hoàn tác được trong trang quản trị.
- **Nhánh CLIP:** CLIP-kNN chỉ hơn hồ sơ trung bình 0,6%, nên giữ hồ sơ trung bình như luận văn.
- **α:** α = 0,5, giá trị luận văn đặt trước, tốt nhất ở mọi nhánh hành vi.
- **Quy tắc α hiệu dụng:** α cố định chỉ hơn 0,3%, nên giữ quy tắc của luận văn (`cold_ramp`).

**Kết quả test** (`artifacts/evaluation-2026-11-09-de-tai.json`, tác vụ #17): 651 người dùng test, 22.286 tương tác train, K = 10, KTC 95% bootstrap.

| Phương pháp | NDCG@10 [KTC 95%] | Hit Rate@10 | Coverage |
| --- | --- | --- | --- |
| **Hybrid (ALS + CLIP, α = 0,5)** | **0,163** [0,142; 0,188] | 0,296 | 64% |
| ALS | 0,157 [0,137; 0,180] | 0,300 | 51% |
| RP3β | 0,150 [0,129; 0,171] | 0,287 | 37% |
| CF cosine | 0,101 [0,084; 0,121] | 0,189 | 93% |
| EASE | 0,093 [0,077; 0,112] | 0,183 | 96% |
| Popularity | 0,072 [0,058; 0,089] | 0,155 | 12% |
| CLIP | 0,057 [0,044; 0,072] | 0,111 | 95% |

- **Có ý nghĩa thống kê.** Hybrid − CF = +0,062 [+0,042; +0,083], Hybrid − CLIP = +0,105 [+0,082; +0,130], Hybrid − Popularity = +0,091 [+0,072; +0,112].
- **So với nhánh hành vi đứng riêng.** Hybrid − ALS = +0,005 [−0,005; +0,016], chưa có ý nghĩa trên seed này.
- **Đổi giao thức.** Khi tách theo một mốc thời gian chung (342 người): Hybrid 0,118, Popularity 0,069, CF 0,052. Hybrid hơn CF có ý nghĩa.
- **Đa phương thức** (mục `modality` trong JSON, cùng tập test). Hybrid với CLIP kết hợp đạt 0,163; chỉ ảnh 0,162; chỉ văn bản 0,158; không có CLIP 0,157. Các chênh lệch đều nhỏ và chưa có ý nghĩa trên seed này.
- **Ít lịch sử** (giữ n món gần nhất; ALS giải lại vector người dùng từ n món đó). Với n = 1 / 2 / 3, Hybrid theo quy tắc luận văn đạt 0,088 / 0,112 / 0,131. Bỏ quy tắc (α cố định) đạt 0,129 / 0,140 / 0,140. ALS riêng đạt 0,114 / 0,130 / 0,138.
  - Dồn trọng số sang CLIP khi lịch sử ngắn **làm kém đi** trên dữ liệu này.
  - Dữ liệu thật Amazon cũng chọn α cố định trên tập kiểm định.
  - Đây là điểm nên nêu trong phần thảo luận. Cấu hình vẫn giữ quy tắc của luận văn, vì bảng này tính trên người dùng test, không dùng để chọn.

**Độ vững theo seed và ablation** (`scripts/robustness_check.py`, chỉ đọc DB, khoảng 30 giây; `artifacts/robustness-2026-11-09.json`). Script sinh lại 600 khách hành vi **trong bộ nhớ** với 5 seed (seed của DB và 1–4), giữ nguyên tham số. Mỗi seed có 651 người dùng test. Seed của DB cho đúng số của tác vụ #17.

| NDCG@10 (trung bình ± độ lệch chuẩn, 5 seed) | Giá trị | Hybrid hơn có ý nghĩa |
| --- | --- | --- |
| Mở rộng: RP3β + CLIP + Markov + TF-IDF | 0,162 ± 0,011 | 0/5 (kém ở 2/5) |
| **Hybrid theo đề tài (ALS + CLIP 0,6 / 0,4)** | **0,148 ± 0,012** | — |
| … với α cố định | 0,148 ± 0,012 | 0/5 |
| … với CLIP 0,3 / 0,7 | 0,147 ± 0,009 | 1/5 |
| … chỉ văn bản | 0,146 ± 0,011 | 1/5 |
| … chỉ ảnh | 0,145 ± 0,014 | 2/5 |
| … không CLIP (= ALS) | 0,139 ± 0,014 | 3/5 |
| RP3β | 0,140 ± 0,011 | 0/5 |
| Công thức luận văn (CF cosine, γ = 1, + CLIP) | 0,095 ± 0,016 | 5/5 |
| Popularity | 0,080 ± 0,006 | 5/5 |
| CF cosine γ = 0,7 | 0,079 ± 0,016 | 5/5 |
| CF cosine γ = 1 (nhánh CF của luận văn đứng riêng) | 0,075 ± 0,016 | 5/5 |
| CLIP | 0,066 ± 0,008 | 5/5 |

Kết luận cho đề tài:

1. **CLIP cải thiện lọc cộng tác.**
   - Với CF cosine của luận văn, thêm CLIP tăng NDCG@10 từ 0,075 lên 0,095 (+27%), có ý nghĩa ở 5/5 seed.
   - Với ALS, CLIP thêm +0,009 (0,139 → 0,148), có ý nghĩa ở 3/5 seed và không seed nào kém đi.
   - Trên dữ liệu thật Amazon: Hybrid − CF = +0,013 [0,008; 0,018].
2. **Đa phương thức.** Kết hợp ảnh + văn bản không kém chỉ ảnh hay chỉ văn bản ở seed nào, và hơn có ý nghĩa ở 1–2/5 seed. Lợi thế còn nhỏ vì tương tác mô phỏng dựa trên màu và loại đồ, hai thứ có sẵn trong cả ảnh lẫn `clip_text`.
3. **Phần mở rộng.** Markov + TF-IDF tăng thêm khoảng +0,014. Đây là phần ngoài đề tài, nên chỉ được nêu như hướng mở rộng.
4. **Không cần train thêm.** Khoảng tin cậy đã đủ hẹp. Dữ liệu thật đã chạm trần (`docs/guides/real-data-experiment.md`).

### Cập nhật 28/11/2026: catalog 404 thiết kế, 1.500 khách mô phỏng

Catalog được dựng lại thành **404 thiết kế đang bán** (đủ 46/46 kiểu theo danh sách đề xuất). Hành vi mô phỏng được tạo lại bằng `expand_behaviour(db, users=1500)` (cùng bộ sinh, cùng tham số, seed `11092026`, 90 ngày), sau khi xóa 600 khách mô phỏng cũ: **1.552 người dùng, 43.686 tương tác**, mọi sản phẩm đều có tương tác. Không chạy `expand_demo.py`. Sao lưu: `data/hyma-backup-truoc-tang-1500-khach-2026-11-28.dump`. Vẫn là **dữ liệu mô phỏng**, các giới hạn ở mục trên không đổi.

**Chọn lại cấu hình trên tập kiểm định** (tách từ train như trên; tập test không dùng để chọn). Lưới thử: nhánh hành vi CF / ALS (4, 8, 16 nhân tố) / EASE / RP3β (α_RP3 0,5–1, β 0–0,3), γ 0,3–1, tỉ trọng ảnh 0 / 0,3 / 0,6 / 1, α 0–1, quy tắc α hiệu dụng bật/tắt; Markov và TF-IDF thử riêng như phần mở rộng.

| NDCG@10 trên tập kiểm định | Giá trị |
| --- | --- |
| Cấu hình 09/11 (ALS + CLIP, γ = 0,7, α = 0,5) | 0,112 |
| RP3β (0,8; 0,2) + CLIP, γ = 0,7, α = 0,5 | 0,141 |
| **RP3β (0,8; 0,2) + CLIP 0,6 / 0,4, γ = 0,3, α = 0,75** | **0,156** |
| … γ = 0,4 / 0,5 | 0,156 / 0,151 |
| … tỉ trọng ảnh 0 / 0,3 / 1 (γ = 0,7) | 0,140 / 0,142 / 0,139 |
| Mở rộng: + Markov 0,2 (γ = 0,5) | 0,162 |

- **Chọn:** preset `shop` = RP3β (α_RP3 = 0,8, β = 0,2) + CLIP 0,6 / 0,4, γ = 0,3, quy tắc α hiệu dụng bật; Hybrid α = 0,75. Database `hyma` dùng cấu hình này từ 28/11/2026 (nhật ký cấu hình trong trang quản trị, hoàn tác được).
- Tỉ trọng ảnh và tham số RP3β chỉ chênh dưới 0,005 nên giữ 0,6 / 0,4 của luận văn. Markov ngoài đề tài nên chỉ báo cáo như mở rộng.

**Kết quả test** (tác vụ #30, `artifacts/evaluation-2026-11-28-de-tai.json`): 1.552 người dùng test, 41.332 tương tác train, K = 10, KTC 95% bootstrap.

| Phương pháp | NDCG@10 [KTC 95%] | Hit Rate@10 | Coverage |
| --- | --- | --- | --- |
| **Hybrid (RP3β + CLIP, α = 0,75)** | **0,167** [0,152; 0,183] | 0,273 | 69% |
| RP3β | 0,158 [0,143; 0,173] | 0,260 | 64% |
| ALS | 0,123 [0,109; 0,137] | 0,216 | 26% |
| CF cosine | 0,105 [0,093; 0,117] | 0,194 | 99% |
| Popularity | 0,095 [0,081; 0,107] | 0,158 | 8% |
| EASE | 0,085 [0,074; 0,096] | 0,157 | 89% |
| CLIP | 0,070 [0,061; 0,080] | 0,140 | 98% |

- **Hybrid hơn mọi phương pháp khác có ý nghĩa thống kê:** − RP3β +0,009 [0,005; 0,013], − ALS +0,045, − CF +0,063, − Popularity +0,073, − CLIP +0,097.
- **CLIP trong Hybrid:** kết hợp 0,167, chỉ văn bản 0,168, chỉ ảnh 0,165, không CLIP 0,158; CLIP kết hợp hơn không CLIP +0,009 [0,005; 0,013], có ý nghĩa.
- **Độ rộng KTC** của Hybrid giảm từ 0,046 (651 người) còn 0,031.
- **Hạn chế cần nêu:** khi tách theo một mốc thời gian chung (700 người), Hybrid 0,067 ngang Popularity 0,068. Với lịch sử chỉ 1 món, quy tắc α hiệu dụng làm Hybrid còn 0,121, trong khi α cố định đạt 0,171 (như nhận xét ở mục 09/11).

**Độ vững theo seed** (`scripts/robustness_check.py`, nay sinh lại đúng số khách của database và dùng α đang cấu hình; công thức luận văn giữ α = 0,5; `artifacts/robustness-2026-11-28.json`, khoảng 2 phút). 5 seed, mỗi seed 1.552 người dùng test.

| NDCG@10 (trung bình ± độ lệch chuẩn, 5 seed) | Giá trị | Hybrid hơn có ý nghĩa |
| --- | --- | --- |
| Mở rộng: RP3β + CLIP + Markov + TF-IDF | 0,173 ± 0,009 | 0/5 (kém ở 5/5) |
| **Hybrid theo cấu hình chọn (RP3β + CLIP 0,6 / 0,4)** | **0,158 ± 0,007** | — |
| … chỉ văn bản / CLIP 0,3 / 0,7 | 0,159 ± 0,007 | 0/5 |
| … với α cố định | 0,158 ± 0,007 | 0/5 |
| … chỉ ảnh | 0,157 ± 0,007 | 0/5 |
| … không CLIP (= RP3β) | 0,152 ± 0,007 | **5/5** |
| ALS | 0,109 ± 0,012 | 5/5 |
| CF cosine γ = 1 (nhánh CF của luận văn) | 0,106 ± 0,013 | 5/5 |
| Công thức luận văn (CF cosine, γ = 1, + CLIP, α = 0,5) | 0,104 ± 0,012 | 5/5 |
| CF cosine γ = 0,3 | 0,102 ± 0,007 | 5/5 |
| Popularity | 0,083 ± 0,011 | 5/5 |
| CLIP | 0,061 ± 0,007 | 5/5 |

Kết luận cập nhật:

1. **CLIP cải thiện nhánh hành vi được chọn.** RP3β + CLIP hơn RP3β đứng riêng ở 5/5 seed (+0,006 trung bình) và trên tập test (+0,009, có ý nghĩa).
2. **Với CF cosine của công thức gốc, CLIP không còn giúp trên dữ liệu mới** (0,106 → 0,104; kém có ý nghĩa ở 1/5 seed), khác với kết quả 09/11 (+27%). Đây là điểm phải sửa trong luận văn: lợi ích của CLIP phụ thuộc nhánh hành vi đi kèm.
3. **Đa phương thức.** Ảnh + văn bản không khác có ý nghĩa so với chỉ ảnh hay chỉ văn bản (0/5 seed hơn, tối đa 1/5 kém).
4. **Phần mở rộng** Markov + TF-IDF tăng thêm khoảng +0,015 nhưng nằm ngoài đề tài.

### Cập nhật 06/12/2026: 3.000 khách mô phỏng

Thêm khách **1.501–3.000** vào database `hyma` bằng cùng bộ sinh (`simulate_shoppers`), cùng seed `11092026` và tham số, trong cùng khung 90 ngày với đợt đầu (30/08–28/11/2026). Đây là phần tiếp theo của cùng chuỗi ngẫu nhiên, nên độ phổ biến theo vị trí sản phẩm giống đợt đầu; không xóa hay sửa khách cũ. Tại run #44, tập dữ liệu có **85.153 tương tác**, trong đó 149 dòng mang cờ không mô phỏng. Con số 149 chưa phân loại người thực hiện. Mục `expanded_behaviour_v3` trong bảng `settings` ghi `users = 3000` và hai đợt. Bản sao lưu đợt này ở `data/hyma-backup-truoc-tang-3000-khach-2026-12-06.dump`. Cấu hình giữ nguyên (preset `shop`, α = 0,75). Trên tập kiểm định α = 0,5 đạt 0,163 so với 0,162 của α = 0,75, nên giữ cấu hình.

**Kết quả test** (tác vụ #44, `artifacts/evaluation-2026-12-06-3000-khach.json`): 3.053 người dùng test, 80.575 tương tác train, K = 10, KTC 95% bootstrap.

| Phương pháp | NDCG@10 [KTC 95%] | Hit Rate@10 | Coverage |
| --- | --- | --- | --- |
| **Hybrid (RP3β + CLIP, α = 0,75)** | **0,175** [0,164; 0,185] | 0,285 | 64% |
| RP3β | 0,168 [0,158; 0,179] | 0,273 | 60% |
| CF cosine | 0,134 [0,125; 0,144] | 0,236 | 99% |
| ALS | 0,127 [0,117; 0,136] | 0,218 | 28% |
| EASE | 0,105 [0,097; 0,114] | 0,178 | 94% |
| Popularity | 0,101 [0,092; 0,109] | 0,170 | 8% |
| CLIP | 0,062 [0,056; 0,069] | 0,127 | 99% |

- **Độ rộng KTC** của Hybrid giảm từ 0,031 (1.552 người) còn 0,021.
- **Hybrid hơn mọi phương pháp khác có ý nghĩa:** − RP3β +0,007 [0,004; 0,009], − CF +0,041, − ALS +0,048, − EASE +0,069, − Popularity +0,074, − CLIP +0,112. CF hơn Popularity nay có ý nghĩa (+0,033 [0,024; 0,042]; với 1.552 người chưa có).
- **CLIP trong Hybrid:** kết hợp 0,175, chỉ văn bản 0,174, chỉ ảnh 0,174, không CLIP 0,168; CLIP hơn không CLIP +0,007 [0,004; 0,009], có ý nghĩa.
- **Hạn chế vẫn còn:** tách theo một mốc thời gian chung (1.360 người): Hybrid 0,068 ngang Popularity 0,069. Lịch sử 1 món: Hybrid 0,120, α cố định 0,178.

**Độ vững theo seed** (`artifacts/robustness-2026-12-06.json`, 5 seed × 3.053 người dùng test, khoảng 4 phút):

| NDCG@10 (trung bình ± độ lệch chuẩn, 5 seed) | Giá trị | Hybrid hơn có ý nghĩa |
| --- | --- | --- |
| Mở rộng: RP3β + CLIP + Markov + TF-IDF | 0,182 ± 0,008 | 0/5 (kém ở 5/5) |
| **Hybrid theo cấu hình chọn (RP3β + CLIP 0,6 / 0,4)** | **0,166 ± 0,007** | — |
| … chỉ văn bản / CLIP 0,3 / 0,7 | 0,167 ± 0,007 | 0/5 (kém ở 1/5 với 0,3 / 0,7) |
| … với α cố định | 0,166 ± 0,007 | 0/5 |
| … chỉ ảnh | 0,165 ± 0,008 | 2/5 |
| … không CLIP (= RP3β) | 0,161 ± 0,008 | **5/5** |
| CF cosine γ = 0,3 | 0,127 ± 0,007 | 5/5 |
| CF cosine γ = 1 (nhánh CF của luận văn) | 0,110 ± 0,012 | 5/5 |
| Công thức luận văn (CF cosine, γ = 1, + CLIP, α = 0,5) | 0,108 ± 0,012 | 5/5 |
| ALS | 0,107 ± 0,012 | 5/5 |
| Popularity | 0,085 ± 0,010 | 5/5 |
| CLIP | 0,060 ± 0,005 | 5/5 |

Các kết luận của mục 28/11 giữ nguyên: CLIP cải thiện RP3β ở 5/5 seed (+0,005 trung bình); với CF cosine của công thức gốc, CLIP không giúp (0,110 → 0,108; kém có ý nghĩa ở 2/5 seed); ảnh + văn bản không khác có ý nghĩa so với một phương thức.

## Dữ liệu mẫu và phạm vi

**Catalog hiện có 404 thiết kế đang bán (đếm ngày 28/11/2026, đủ 46/46 kiểu theo danh sách đề xuất của chủ shop).** Có 52 tài khoản seed cùng 1.500 khách mô phỏng hành vi (không đăng nhập được), 43.686 tương tác (từ 06/12/2026: 3.000 khách mô phỏng hành vi, 85.153 tương tác, xem [Cập nhật 06/12/2026](#cập-nhật-06122026-3000-khách-mô-phỏng)), 34 đánh giá mẫu và 53 đơn hàng lịch sử mô phỏng (đếm ngày 28/11/2026, ngoài các đơn phát sinh khi kiểm tra). Trước đó (09/11/2026) catalog có 259 thiết kế từ Fashion Product Images và 600 khách mô phỏng. Các bản ghi mẫu có nhãn rõ ràng. Script mở rộng idempotent, không ghi đè tồn kho hoặc dữ liệu người dùng đã có.

Tên thương hiệu, mô tả, giá, tồn kho, tài khoản và tương tác seed là dữ liệu minh họa, không phải dữ liệu kinh doanh. Đơn hàng không thu tiền và không vận chuyển thật. Kết quả đánh giá trên seed được ghi nhãn mô phỏng trong dashboard.

Nguồn ảnh biên tập: `app/static/images/assets.json` (Unsplash). Catalog mở rộng: `app/static/images/catalog-manifest.json`; ảnh gốc Myntra được ghép đúng mã dữ liệu Fashion Product Images. Nguồn và ghi chú giấy phép: `catalog-provenance.json`. Kaggle liệt kê MIT, mirror metadata không có LICENSE riêng; quyền nhãn hiệu và ảnh thương mại thuộc chủ sở hữu nguồn. Dùng trong phạm vi đồ án theo điều khoản nguồn. Font Be Vietnam Pro / Playfair Display tải từ Google Fonts, lưu cục bộ theo giấy phép SIL OFL. Toàn bộ UI cơ bản hoạt động offline sau khi đã cài thư viện; CLIP cần tải cache lần đầu.

```powershell
# Khôi phục ảnh từ manifest nếu ảnh bị thiếu
.\.venv\Scripts\python.exe scripts/download_images.py

# Xuất catalog đang có thành CSV mẫu (data/raw/products.csv; có original_price, sizes ngăn bởi |, stock là tồn trung bình mỗi size, stock_by_size là tồn đúng từng size dạng S:15|M:25, sizes_out là size đã hết của thiết kế còn hàng — chức năng nhập bỏ qua hai cột này)
.\.venv\Scripts\python.exe scripts/export_catalog.py

# Chuẩn hóa CSV: bỏ thiếu tên/giá/ảnh và trùng tên
.\.venv\Scripts\python.exe scripts/preprocess.py data/raw/source.csv data/processed/products.csv

# Chỉ kiểm tra (không ghi gì vào database)
.\.venv\Scripts\python.exe scripts/import_dataset.py data/processed/products.csv --check

# Nhập CSV; bỏ trùng tên, báo lỗi từng dòng, không tải ảnh tùy ý từ Internet
.\.venv\Scripts\python.exe scripts/import_dataset.py data/processed/products.csv

# Gán mùa: chạy thử ghi data/seasons-<ngày>.csv (không ghi DB); sửa cột season_de_xuat nếu cần, rồi --apply
.\.venv\Scripts\python.exe scripts/assign_seasons.py
.\.venv\Scripts\python.exe scripts/assign_seasons.py --apply data/seasons-2026-11-20.csv

# Lượt tìm kiếm mô phỏng cho biểu đồ "Từ khóa tìm kiếm nhiều": chạy thử không ghi gì; --apply thay các dòng mô phỏng (giữ lượt tìm thật)
.\.venv\Scripts\python.exe scripts/simulate_searches.py
.\.venv\Scripts\python.exe scripts/simulate_searches.py --apply
```

Các cột: `name,description,price,gender,color,material,style,season,thumbnail,category,brand,clip_text`; tùy chọn `season,stock,sizes,original_price,parent` (`parent`: tên danh mục cha của danh mục mới; danh mục đã có giữ nguyên vị trí) (`season` để trống thì đoán theo tên và chất liệu). `sizes` dùng dấu `|` (ví dụ `S|M|L`). `thumbnail` là đường dẫn `/static/images/ten-anh.jpg` hoặc `/static/uploads/ten-anh.jpg` có thật trên máy. Importer tạo danh mục/thương hiệu khi cần, validate bằng Pydantic và xử lý transaction từng dòng. Sau import, tạo/cập nhật embedding. Quản trị viên cũng có thể nhập ở trang **Quản trị → Dữ liệu → Nhập sản phẩm từ CSV**: kiểm tra trước rồi mới thêm, dùng chung logic với script.

## Kiểm thử

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .     # lint Python, chỉ bắt lỗi (ruff.toml)
cd ..\frontend; npm run lint; cd ..\backend      # lint React/TS (oxlint)

# Chạy thêm tích hợp pretrained CLIP thật (cần model cache/mạng lần đầu)
$env:RUN_CLIP_TESTS = '1'
.\.venv\Scripts\python.exe -m pytest -q
```

Kiểm tra trên trình duyệt (luồng mua hàng và quản trị thật, hiệu năng điện thoại): xem `scripts/browser_checks/README.md`. Các script này chạy trên một server cô lập, không đụng database `hyma`.

Kết quả ngày 08/12/2026: pytest 384 đạt, 17 bỏ qua; Vitest 119/119; `site_checks.py` 37/37; `e2e_flows.py` 30/30. Từ ngày này `e2e_flows.py` tự bấm nút đồng ý của hộp xác nhận chung (`ConfirmationDialog`), như trước đây với `window.confirm`. Trên bản cài mới chưa có ảnh người mẫu tách nền, khối "Mua trọn bộ phối" ở trang chủ dùng các bộ phối do AI ghép. Sửa CSS gốc (`plus.css`, `atelier.css`…) thì chạy `scripts/build_fresh_css.py` để cập nhật các bản trong `fresh/` và `editorial/`.

Kiểm thử mặc định dùng SQLite tạm riêng, không tác động database đang sử dụng. Chạy trên PostgreSQL: đặt `TEST_DATABASE_URL` trỏ tới database có tên kết thúc bằng `_test` (database này bị xóa sạch khi chạy test). Bao phủ auth, quyền admin, CSRF khác origin, CRUD, filter/sort, giỏ/đặt hàng/tồn kho, debounce, favorite, cold-start, CF, công thức hybrid, cosine, chống leakage, chỉ số xếp hạng và API gợi ý. Tích hợp CLIP kiểm tra vector ảnh/văn bản thật và chuẩn L2.

Kiểm tra trình duyệt tùy chọn (Chrome cài sẵn trên Windows):

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
# Mở máy chủ ở cửa sổ terminal khác trước
.\.venv\Scripts\python.exe scripts/browser_qa.py
```

Ảnh chụp trong `artifacts/`: trang chủ desktop/mobile, xem nhanh, tìm sản phẩm, gợi ý, giỏ hàng, tìm ảnh. Không bắt buộc Playwright để chạy ứng dụng.

## Cấu trúc và lưu trữ

Trong `backend/app/`: `routes` khai báo endpoint (`auth.py`, `pages.py` cho các địa chỉ trang, `shop/` cho API công khai, `admin/` mỗi nhóm quản trị một tệp) và gọi `services`, chỉ giữ phần thuộc HTTP; `services` chứa nghiệp vụ theo nhóm (accounts, catalog, commerce, inventory, content, assistant, recommendation, demo; `shop/` và `admin/` là logic của từng route); `repositories` đọc/serialize catalog, đơn hàng, tương tác; `ai` xử lý CF, CLIP, Hybrid và đánh giá; `models` là schema SQLAlchemy (mỗi nhóm một tệp) với khóa ngoại/ràng buộc/chỉ mục; `schemas` kiểm tra đầu vào; `core` cấu hình, kết nối database, migration; `templates` shell Jinja2; `static` CSS/JS/ảnh/font. `frontend/src/` gồm `pages`, `components`, `hooks`, `api` (gọi API), `lib` (tiện ích), `constants`, `data`. Chi tiết: [docs/architecture/overview.md](docs/architecture/overview.md).

API không tin user ID do client truyền; luôn lấy người dùng từ session. Frontend dùng Fetch API và server API thật. Jinja2 escape template, JavaScript escape dữ liệu trước khi render. Image path bị giới hạn trong thư mục static; upload được giải mã và mã hóa lại JPEG với tên ngẫu nhiên. Không cho frontend tự ghi sự kiện purchase/cart/favorite giả qua `/api/interactions`.

File database `data/*.db` (hyma.db và các bản sao lưu hyma-backup-*.db), bản xuất `data/*.sql`, ảnh upload, cache model, `.env` và NumPy embeddings không đưa vào Git. Giao diện React đã được build sẵn vào `app/static/dist`; chỉ cần Node.js khi sửa `frontend/src`. `COOKIE_SECURE=true` khi dùng HTTPS. Đây là bản local một tiến trình; chưa thiết kế cho nhiều worker, payment thật, khôi phục mật khẩu qua email hoặc huấn luyện phân tán. Không xuất bản lên Sites vì runtime Sites không hỗ trợ backend Python/PyTorch theo yêu cầu.
