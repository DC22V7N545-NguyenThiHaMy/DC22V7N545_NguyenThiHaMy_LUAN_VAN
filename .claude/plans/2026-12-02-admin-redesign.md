---
title: Tổ chức lại giao diện quản trị bằng tab, biểu đồ và khối mở rộng
status: done
created: 2026-12-02
owner: chủ dự án
related: [2026-12-02-type-system]
---

# Quản trị: tab, biểu đồ, khối mở rộng (02/12/2026)

Chủ dự án nhận xét giao diện quản trị có quá nhiều bảng đen trắng. Hai trang dài nhất:
- Đánh giá mô hình: 7.775px.
- Phương pháp: 10.128px.

Chủ dự án gửi bảng hướng thiết kế cho 15 mục. Đợt này không đổi API, schema hay dữ liệu.

## Decisions (chủ dự án, 02/12/2026)
- Làm 3 đợt, bắt đầu từ hai trang dài.
- Chỉ đổi kiểu bảng trong trang quản trị: đầu bảng nhạt. Bảng ở cửa hàng giữ đầu đen.
- Thương hiệu dùng monogram chữ cái, không thêm cột logo.

## Ràng buộc đã kiểm
- Không có thư viện biểu đồ. Biểu đồ vẽ bằng CSS/SVG và dùng lại `BarChart` / `ColumnChart` của `adminUi.tsx`.
- Danh mục không có quan hệ cha–con. Tree View nhóm theo `categoryGroup` như mega menu.
- Mã giảm giá đã có `expires_at`, `usage_limit`, `used_count`.
- Kiểm tra trên server cô lập 8012. Dữ liệu đánh giá và phương pháp thật được xuất bằng truy vấn chỉ đọc, rồi phục vụ thay API khi chụp. Không chạy tác vụ `rebuild-cf` hay `evaluate`, vì chúng ghi file trong `data/embeddings`.

## Đợt A: Đánh giá mô hình, Phương pháp, kiểu bảng
- `adminUi.tsx`:
  - `Tabs`: tab ARIA, phím mũi tên, nhớ tab bằng `#id`;
  - `Fold`: khối mở rộng;
  - `StatTiles`: thẻ KPI.
- **Đánh giá:**
  - 4 thẻ KPI;
  - 5 tab: Kết quả, Ngoài độ chính xác, Độ tin cậy & độ vững, Chọn α, Tái lập & lịch sử;
  - một biểu đồ có nút chọn chỉ số thay 6 biểu đồ;
  - các phần bằng chứng là khối mở rộng có dòng tóm tắt.
- **Phương pháp:** 9 tab: Tổng quan, Dữ liệu, CLIP, CF, Hybrid, Ứng viên & cập nhật, Đánh giá & bằng chứng, A/B, Mã lý do & hạn chế. Mục mới mà API thêm sau này sẽ vào tab Tổng quan.
- **Kết quả đo:** Đánh giá từ 7.770px còn 1.870px (tab dài nhất 1.986px). Phương pháp từ 9.602px còn 1.997px.

## Đợt B: biểu đồ
Tổng quan, Thống kê, Tương tác, Thử nghiệm A/B, Mô hình gợi ý, Dữ liệu.

## Đợt C: quản lý
Đơn hàng (drawer), Sản phẩm, Danh mục (tree), Thương hiệu (monogram), Mã giảm giá (thẻ chiến dịch), Người dùng, Cài đặt.

### Kết quả Đợt B (02/12/2026)
- **Tổng quan:** biểu đồ doanh thu cạnh "Hoạt động gần đây" (`ActivityFeed`), gộp từ đơn hàng mới, tác vụ AI và nhật ký quản trị, mỗi dòng ghi khu vực và link tới trang xử lý. Phần còn lại vào 3 tab Tồn kho / Bán hàng / Hệ gợi ý; khối "Đơn hàng gần đây" gộp vào mục hoạt động.
- **Thống kê:** nút chọn nhanh 7 / 30 / 90 ngày / Tháng này. Hai bảng thành 2 tab.
- **Tương tác:** biểu đồ theo ngày có nút chọn hành vi. Bảng sự kiện thành tab riêng.
- **Thử nghiệm A/B:** biểu đồ so sánh hai nhóm theo CTR và chuyển đổi. 3 tab: Kết quả / Cấu hình & lịch sử / Theo vị trí.
- **Mô hình gợi ý:** 3 tab Trạng thái / Cấu hình / Lịch sử chạy.
- **Dữ liệu:** 2 tab Chất lượng & nguồn / Nhập dữ liệu.

### Kết quả Đợt C (02/12/2026)
- **Đơn hàng:** chi tiết mở trong drawer bên phải.
- **Sản phẩm:** thêm cột Trạng thái (Đang bán / Sắp hết / Thiếu size / Hết hàng). Sửa nhanh bằng form cũ trong drawer, không sửa tại chỗ vì PUT ghi cả biến thể và tồn kho.
- **Danh mục:** cây nhóm theo loại trang phục (mọi con số trong cây đều đếm số sản phẩm) bên cạnh bảng. Bấm nhóm thì lọc bảng.
- **Thương hiệu:** thẻ có monogram, số sản phẩm và 3 ảnh sản phẩm đang bán.
- **Mã giảm giá:** thẻ chiến dịch gồm giá trị, điều kiện, thời hạn ("còn N ngày" / "Hết hạn"), thanh lượt dùng và trạng thái.
- **Người dùng:** avatar chữ cái đầu, email nằm dưới tên, cột trạng thái xác minh và Google / Facebook.
- **Cài đặt:** 5 nhóm, nhóm dịch vụ ngoài ghi "N / 5 đã cấu hình".
- **Đổi API (chủ dự án duyệt 02/12/2026):** `/api/admin/vouchers` nhận `expires_on` và trả `expires_at`, `expires_on`. Schema không đổi (cột đã có, checkout đã kiểm). Có test `test_voucher_expiry_from_admin`.
- **Script e2e:** `e2e_flows.py` mở thẳng tab bằng `#cau-hinh` / `#nhap`.

### Kiểm tra
- vitest 52/52: thêm 2 test `Tabs`.
- pytest: 209 passed, 5 skipped.
- typecheck, oxlint, ruff sạch, build qua.
- `e2e_flows.py` trên server cô lập: 28/28.
- Ảnh 1440px và 390px của 15 mục: không tràn ngang, không lỗi JS. Đánh giá và Phương pháp được chụp với dữ liệu run #36 thật (xuất chỉ đọc).

### Còn lại
- Database seed của server cô lập không có thí nghiệm A/B, nên biểu đồ so sánh nhóm chưa được thấy trên trình duyệt; chỉ kiểm qua typecheck.
- Ảnh trang quản trị trong luận văn VER5 cần chụp lại.

## Thay đổi sau khi xong (02/12/2026)
Chủ dự án gửi ảnh mẫu, yêu cầu đổi nút xóa × thành thùng rác. Đã làm:
- thêm icon `trash` vào `icons.tsx`;
- `IconAction kind="delete"` dùng icon này;
- nút giờ có viền nhạt và thùng rác màu đỏ `--adm-del`; rê chuột thì nền đỏ, icon trắng.

Đã xem trên trình duyệt ở cả giao diện sáng và tối.

## Form thêm / sửa sản phẩm (02/12/2026)
Chủ dự án yêu cầu "trang tạo, chỉnh sửa sản phẩm chỉnh lại".

**Giao diện**
- Drawer gồm:
  - đầu cố định: mã HYMA-xxxxx, tiêu đề, nút nhảy tới 5 phần;
  - thân cuộn được: các phần mở, kẻ mảnh, không còn khung lồng khung;
  - chân cố định: nút Hủy / Lưu.
- Giá: hiện giá đã định dạng và % giảm so với giá gốc.
- Ảnh: nút chọn ảnh tiếng Việt thay "Choose file", ảnh chính xem trước 120×160.
- Form "Thêm" để trống: không còn giá 890.000đ, "Cotton" hay tồn kho 20 điền sẵn. Danh mục, thương hiệu, màu, phong cách phải chọn.

**Sửa lỗi có từ trước (chủ dự án duyệt đổi API)**
- Trước đây mỗi lần lưu form sửa, server đặt mọi size về cùng một số tồn kho.
- Nay `ProductIn` nhận thêm trường tuỳ chọn `stocks` (size → số lượng, tên size chuẩn hóa bằng `clean_size`). Các route tạo, sửa và nhập CSV dùng `stock_for(size)`.
- Form có một ô tồn kho cho mỗi size, kèm dòng tổng.
- Test mới: `test_each_size_keeps_its_own_stock`.

**Kiểm tra**
- Luồng thật trên server cô lập:
  - form trống bị chặn, không tạo gì;
  - tạo sản phẩm với S = 5, M = 3 lưu đúng;
  - chỉ sửa giá thì S vẫn 5, M vẫn 3.
- pytest 210 passed, 5 skipped. vitest 52/52. e2e 28/28.
- `admin_qa.py` cập nhật theo form mới; chưa chạy, vì script này ghi vào server 8010.

## Form sản phẩm thành trang riêng (02/12/2026)
Chủ dự án hỏi: "có thể chỉnh thành 1 trang mới ko".

**Route mới:** `/quan-tri/san-pham/moi` và `/quan-tri/san-pham/{id}/sua`.
- `app/main.py`: thêm decorator cho route SPA; `test_routes_and_static_assets` kiểm cả hai.
- `App.tsx`: thêm hai route.
- `Admin.tsx`: hiện `ProductEditorPage` trong khung quản trị, mục "Sản phẩm" sáng ở thanh bên.

**Danh sách sản phẩm:** nút "Thêm sản phẩm" và bút sửa chuyển sang trang mới, không mở drawer nữa (giữ `data-action` / `data-edit-product`).

**Trang:**
- Bên trái: form trên một khung giấy.
- Bên phải, cố định khi cuộn: xem trước sản phẩm theo lúc gõ (ảnh, danh mục, tên, giá, số size, tổng tồn kho), các nút nhảy tới từng phần, Lưu, Hủy.
- Lưu hoặc Hủy đều quay về danh sách.
- Id không có trong danh sách đang bán thì hiện "Không tìm thấy thiết kế".

**Kiểm tra trên server cô lập:**
- thêm sản phẩm với S = 4, M = 6 lưu đúng, rồi quay về danh sách;
- mở trang sửa từ danh sách và bằng đường dẫn trực tiếp đều được;
- id sai báo không tìm thấy; nút Hủy về danh sách;
- không tràn ngang, không lỗi JS.

pytest 210 passed, 5 skipped. vitest 52/52. e2e 28/28.

## Lịch sử nhập trong cửa sổ "Nhập hàng" (02/12/2026)
Chủ dự án yêu cầu "chỉnh cho rõ ràng". Bảng 7 cột trong cửa sổ hẹp phải cuộn ngang, chữ xuống dòng vụn.

**Đã sửa**
- Thay bảng bằng thẻ phiếu (`Stock.tsx`, `.receipt-slip`). Mỗi thẻ gồm:
  - ngày nhập, người nhập, tổng "+N sản phẩm";
  - mỗi size một ô;
  - giá nhập, giá bán;
  - ghi chú, có nhãn "Mô phỏng" nếu cần.
- Sửa lỗi có từ trước: tiêu đề "Lịch sử nhập" chưa bao giờ hiện, vì nằm dưới dải trắng 48px (`box-shadow`) của hàng nút Lưu sticky. Tiêu đề giờ cách 64px.

Đã xem trên trình duyệt ở 1440px và 390px: không cuộn ngang, không lỗi JS.

## Phong cách Modern SaaS Dashboard (02/12/2026)
Chủ dự án nhận xét: "Admin không nên sử dụng phong cách phá cách như trang bán hàng. Nên đi theo hướng Modern SaaS Dashboard, sạch sẽ, chuyên nghiệp và dễ theo dõi dữ liệu."

**Đã làm:** chỉ sửa CSS. Thêm một lớp cuối trong `app/static/css/editorial.css`, mục "Admin as a modern SaaS dashboard". Mọi luật chỉ áp cho `body.route-admin`. Không đổi API, markup hay dữ liệu.
- Bố cục và màu:
  - nền xám nhạt;
  - thẻ trắng viền mảnh, bo 12 px;
  - header và sidebar trắng;
  - một màu nhấn xanh `#2563eb` (tối: `#4f86f7`).
- Chữ và nút:
  - tiêu đề 28 px viết thường như câu;
  - nút bo 8 px, không viết hoa.
- Bảng:
  - đầu bảng nhạt, chữ xám 12 px;
  - bỏ dòng kẻ sọc;
  - ô và nút icon gọn hơn. Cột Thao tác của danh sách sản phẩm trước đây bị cắt ở 1440 px; nay vừa khung.
- Nhãn trạng thái: nền nhạt, chữ đậm màu.
- Điều khiển: tab và segmented theo kiểu dashboard; ô nhập có vòng focus màu nhấn.
- Biểu đồ: cột và thanh màu xanh; ngày cao nhất đậm hơn.
- Trạng thái trống: thẻ viền nét đứt. Trước đây là khối xám ở giao diện tối.
- Tài liệu: `docs/design/ui-guidelines.md` đã cập nhật.

**Kiểm tra:**
- pytest: 210 passed, 5 skipped.
- 15 mục quản trị ở 1440 px và 390 px, sáng và tối (60 ảnh, server cô lập 8012): không tràn ngang, không lỗi JS.
- Trang thêm sản phẩm: đã xem.
- Trang khách sau khi rời quản trị vẫn giữ header đen và nút vuông viết hoa.

**Còn lại:** ảnh trang quản trị trong luận văn VER5 cần chụp lại theo giao diện mới.

## Lượt unslop: mực đen + chanh (02/12/2026)
Chủ dự án chạy `/unslop` với hai ảnh tham khảo (dashboard nền chanh, bảng sản phẩm trung tính). Chọn "Mực đen + chanh" và phạm vi "CSS + bố cục chính". Không đổi API.

**Hướng:** sản phẩm là bàn làm việc của người quản lý HỲ.MA; tính cách gọn, chính xác, hơi ấm; điểm nhấn là biểu đồ doanh thu và khối "Cần xử lý"; dấu riêng là nhãn số đếm mono, chuyển chanh khi có việc gấp.

**Đã làm:**
- Màu: dải xám trung tính; màu nhấn mực đen `#111` (tối: `#ededed`); chanh `#b8f23a` chỉ ở ngày doanh thu cao nhất, số việc gấp và số đếm tab gấp. Thay màu xanh `#2563eb`.
- Khoảng cách: sidebar 264 px, dòng menu 32 px, panel padding 24 px, mọi giá trị theo lưới 4 px. Trên điện thoại bỏ khoảng trống dưới dải menu, ô số liệu lẻ cuối chiếm trọn hàng.
- Bố cục (`Dashboard.tsx`): 5 ô số liệu, biểu đồ rộng + cột phải "Cần xử lý" / "Hoạt động gần đây". `Products.tsx`: danh mục · mùa thành dòng phụ dưới tên (bỏ 2 cột), "Sắp hết" / "Thiếu size" thành nhãn cảnh báo. `Orders.tsx`: lọc ngày chuyển vào thanh công cụ của bảng (`Table` có thêm `tools`).
- Chữ: tiêu đề 600, bỏ dấu chấm ở nhãn và chú thích ngắn.
- Chi tiết: nhãn trạng thái có chấm; tab lọc dạng segmented; chuyển màu êm, tôn trọng `prefers-reduced-motion`.

**Kiểm tra:** pytest 210 passed, 5 skipped; vitest 52/52; typecheck và oxlint sạch; `npm run build`. 15 mục quản trị ở 1440 / 390 px, sáng và tối (60 ảnh, server cô lập 8012): không tràn ngang, không lỗi JS. Trang khách không đổi.

**Còn lại:** ảnh trang quản trị trong luận văn VER5 cần chụp lại.

### Khôi phục màu xanh, giữ chanh (02/12/2026)
Chủ dự án: "khôi phục lại màu giao diện trang quản trị cũ nhưng vẫn giữ kết hợp thêm các màu chanh mới này". Chỉ sửa CSS (`editorial.css`):
- Bộ biến `--adm-*` sáng và tối trở về bảng màu xanh trước lượt unslop (nền `#f6f7f9`, chữ `#101828`, nhấn `#2563eb` / tối `#4f86f7`, nhãn trạng thái như cũ).
- Các chi tiết lượt unslop đã đưa về mực đen nay dùng lại màu nhấn: mục menu đang xem, avatar, cột biểu đồ, thanh xếp hạng, thanh mã giảm giá, liên kết, bộ lọc đang bật, vòng focus, nhãn "đang chạy".
- Giữ nguyên: chanh ở ngày doanh thu cao nhất, dòng đầu bảng xếp hạng, số việc cần xử lý, số đếm tab gấp; bố cục, khoảng cách, nhãn số đếm mono của lượt unslop.

**Kiểm tra:** 15 mục × 1440 / 390 px × sáng / tối (60 ảnh, server cô lập 8012): không tràn ngang, không lỗi JS. Không đổi TSX nên không cần build lại.

### Quay về mực đen + chanh (02/12/2026)
Chủ dự án: "màu giao diện đen lúc đầu kết hợp xanh chanh mới này đi". Đảo ngược mục trên: bộ biến `--adm-*` sáng và tối trở về mực đen / xám trung tính của lượt unslop; chi tiết nhỏ (avatar, thanh xếp hạng, liên kết, bộ lọc đang bật, vòng focus, nhãn "đang chạy") về lại trung tính. Chanh giữ nguyên ở các điểm nhấn dữ liệu. Kiểm tra: 60 ảnh (15 mục × 1440 / 390 px × sáng / tối, server cô lập 8012), không tràn ngang, không lỗi JS.

### Màu quản trị gốc + chanh (02/12/2026)
Chủ dự án chỉ vào ảnh `D:\deadline_LUAN_VAN\anh-giao-dien-2026-12-02` (31–45, chụp 09:59 trước khi đổi sang SaaS): "khôi phục màu lại kết hợp với màu xanh chanh mới này". Chỉ thêm một lớp CSS cuối trong `editorial.css` (9 `:root`), chỉ đổi màu:
- header và sidebar đen `#111`, chữ trắng, mục đang xem là dòng trắng chữ đen, ô "Về cửa hàng" trắng;
- nền trang trắng, viền thẻ xám đậm hơn; đầu bảng đen chữ trắng, dòng kẻ sọc `#f3f3f3`;
- tab lọc đang chọn là viên đen; nút phụ viền đen; nút thao tác viền xanh két `#0b7d87`, nút xóa đỏ đặc; nhãn hoàn tất xanh lá đặc;
- chanh giữ ở ngày doanh thu cao nhất, dòng đầu xếp hạng, số việc gấp, số đếm tab gấp, thêm số thông báo trên header đen.
Giữ: bo góc, chữ Be Vietnam Pro viết thường như câu, bố cục và khoảng cách của lượt SaaS / unslop (bản gốc dùng chữ mono và góc vuông, không khôi phục vì yêu cầu chỉ nói về màu).

**Kiểm tra:** 15 mục × 1440 / 390 px × sáng / tối (60 ảnh, server cô lập 8012): không tràn ngang, không lỗi JS. Không đổi TSX.

### Nhãn trạng thái theo mẫu (02/12/2026)
Chủ dự án gửi ảnh cột Status (Delivered, Pending, Cancelled, Shipped): "phần này chỉnh màu y như ảnh". Đã làm (CSS, cuối `editorial.css`): `.status-pill` và `.order-status-cell` thành viên nền nhạt, không viền, chữ `#2e2e2e` (tối `#ededed`), chấm 7 px mang màu. completed / Đã giao = xanh ô liu, Đang giao = xanh lá, warning / running / Đã xác nhận = vàng, failed / Đã hủy = đỏ, không lớp = xám. Ô chọn trạng thái đơn hàng bỏ viền và nền, nằm trong viên; focus hiện viền quanh cả viên. Thay luật nhãn xanh lá đặc ở mục trước.

**Kiểm tra:** tạo 8 đơn thử trong DB tạm của server cô lập 8012 để xem đủ bốn trạng thái, sáng và tối. 15 mục × 1440 / 390 px × sáng / tối: không tràn ngang, không lỗi JS.
