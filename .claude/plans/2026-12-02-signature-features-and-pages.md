---
title: Tính năng đặc trưng và thiết kế lại các trang phụ
status: done
created: 2026-12-02
owner: chủ dự án
related: [2026-12-02-type-system, 2026-12-02-product-page-buybox]
---

# Tính năng đặc trưng và các trang phụ (02/12/2026)

Chủ dự án gửi hai bảng hướng thiết kế: 6 tính năng đặc trưng và 11 trang. Sau khi khảo sát, chủ dự án chọn:
- làm lần lượt cả 3 đợt;
- đánh bóng nhẹ 7 mục đã gần đúng hướng.

Cả ba đợt không đổi API, schema hay dữ liệu.

## Khảo sát (02/12/2026, ảnh 1440px và đọc code)

**Đã gần đúng hướng:**
- Tìm bằng ảnh: đã có kéo thả, xem trước, 4 bước, ảnh mẫu.
- So sánh: đã có bảng ảnh, giá, chất liệu, size, đánh dấu "Khác nhau".
- Đăng nhập: đã chia đôi ảnh và form.
- Giỏ hàng: tóm tắt đơn đã cố định bên phải.
- Liên hệ, Giới thiệu, Bài viết.

**Còn thiếu:**
- Mua hàng: đang là danh sách chữ.
- Giao hàng: chưa có timeline.
- Kích thước: chưa có hình minh họa.
- Quyền riêng tư: mục lục nằm trên đầu trang.
- 404: chưa có hình minh họa.
- Tìm kiếm: chưa có gợi ý khi gõ và lịch sử.
- Trợ lý: thẻ sản phẩm chỉ để xem.
- Dành riêng cho bạn: chưa nhóm theo phong cách.
- Phối đồ: chưa phải moodboard.
- Cảm hứng: chưa có lưới masonry, và mới có 3 bài.

## Đợt 1: năm trang tĩnh
- **Mua hàng & thanh toán:** 4 bước có icon, 3 cách thanh toán dạng thẻ. Câu chữ giữ nguyên.
- **Giao hàng & đổi trả:** timeline theo đúng trạng thái đơn thật (Đặt hàng → Đã xác nhận → Đang giao → Đã giao → Đổi trả 30 ngày), đổi trả và FAQ dạng accordion.
- **Hướng dẫn kích thước:** hình ma-nơ-canh SVG có hai đường đo đánh số, đặt cạnh các bước "Cách đo"; giữ hai bảng số.
- **Quyền riêng tư:** mục lục cố định bên trái, đánh dấu mục đang đọc.
- **404:** nhãn mác vải SVG ghi "SIZE 404", chữ mono. Đây là chi tiết riêng của HỲ.MA.

## Đợt 2: tính năng đặc trưng
- **Tìm kiếm:** gợi ý sản phẩm khi gõ (`/api/products?q=`, chờ 250ms sau khi ngừng gõ) và lịch sử tìm kiếm trong localStorage, có nút xóa.
- **Trợ lý:** thẻ sản phẩm lớn hơn, có nút "Chọn size" mở cửa sổ xem nhanh (thêm vào giỏ ở đó).
- **Dành riêng cho bạn:** feed nhóm theo phong cách (trường `style`), mỗi nhóm có tiêu đề và số món.

## Đợt 3
- **Phối đồ:** bảng moodboard. Chi tiết quyết định khi tới đợt này.
- **Cảm hứng:** lưới masonry.

## Đánh bóng 7 mục
Rà theo unslop và sửa lệch nhỏ, không đổi bố cục.

## Kiểm tra
- typecheck, lint, vitest, build, pytest.
- Ảnh 1440px và 390px.
- e2e trên server cô lập.

## Kết quả (02/12/2026)

**Đợt 1: năm trang trong `pages/Journal.tsx` và `pages/NotFound.tsx`**
- Mua hàng: 4 bước có icon và 3 thẻ cách thanh toán.
- Giao hàng: timeline 5 bước theo trạng thái đơn thật, đổi trả và FAQ dạng accordion.
- Kích thước: hình ma-nơ-canh SVG có đường đo xanh chanh đánh số, đặt cạnh các bước "Cách đo".
- Quyền riêng tư: mục lục cố định bên trái, đánh dấu mục đang đọc bằng IntersectionObserver. Thêm một dòng về lịch sử tìm kiếm lưu trên trình duyệt.
- 404: nhãn mác "SIZE 404" bằng SVG. Nhãn nhỏ đổi sang chữ thường.

**Đợt 2: tính năng đặc trưng**
- Tìm kiếm:
  - đã có sẵn gợi ý sản phẩm khi gõ;
  - thêm dòng danh mục khớp với từ đang gõ;
  - thêm "Xem tất cả N kết quả";
  - thêm lịch sử 6 từ trong localStorage (`searchHistory.ts`), xóa được từng từ hoặc xóa hết.
- Trợ lý: thẻ sản phẩm 152px có ảnh, tên, giá, lý do gợi ý, nút "Chọn size" (mở xem nhanh) và nút yêu thích. Trên điện thoại, khung chat đóng lại trước khi mở xem nhanh.
- Dành riêng cho bạn:
  - nhóm theo phong cách là mặc định, có nút chuyển "Theo thứ hạng";
  - ProductGrid có thêm tham số `positions`, để impression và click vẫn ghi đúng thứ hạng gốc.

**Đợt 3**
- Phối đồ: giữ lookbook 23/11 và thêm `LookMoodboard` bên dưới. Bảng theo look đang chọn, gồm người mẫu, ảnh từng món ghim nghiêng, bảng màu từ màu thật của các món, tổng tiền và nút mua cả bộ (`LookBag`).
- Cảm hứng: một lưới masonry gộp 3 bài viết và 4 ảnh khoảnh khắc. Khi lọc chủ đề thì chỉ còn bài viết. Vẫn giữ dòng ghi rõ ảnh khoảnh khắc là ảnh minh họa.

**Đánh bóng**
- Placeholder ở trang So sánh rút còn "Tìm thiết kế".
- Sửa lỗi do đợt trang sản phẩm gây ra: trong cửa sổ xem nhanh trên điện thoại, hàng số lượng + nút đẩy cột tràn 25px.
- Giữ kiểu tiêu đề "xám trước, đen sau". Đây là quyết định của chủ dự án ngày 23/11, và màu xám #767676 trên nền trắng đạt 4,54:1.

**Kiểm tra**
- typecheck và oxlint sạch, build qua.
- vitest 50/50: thêm 4 test `searchHistory`, 2 test `groupByStyle`.
- pytest: 208 passed, 5 skipped.
- `e2e_flows.py` trên server cô lập: 28/28.
- Ảnh chụp 1440px và 390px: không tràn ngang, không lỗi JS.

## Thay đổi sau khi xong (02/12/2026)
Chủ dự án yêu cầu "trang phối đồ bỏ phần MOODBOARD bên dưới đi". Đã gỡ `LookMoodboard` khỏi `pages/Looks.tsx` và khối CSS `.look-mood` khỏi `editorial.css`. Trang Phối đồ chỉ còn lookbook 23/11.

Kiểm tra sau khi gỡ:
- typecheck và oxlint sạch, build qua.
- Mở trang trên trình duyệt: không còn moodboard, mở look vẫn được, không lỗi JS.
