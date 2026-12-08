---
title: Chọn sản phẩm trong giỏ để thanh toán
status: done
created: 2026-12-08
---

# Chọn sản phẩm trong giỏ để thanh toán

- Thêm ô chọn theo dòng và nút chọn tất cả. Tính tạm tính và phí giao hàng theo các dòng được chọn, khóa nút đặt hàng khi chưa chọn món nào.
- Mang danh sách phân loại sang trang thanh toán. API kiểm tra các phân loại thuộc giỏ của khách và tính mã giảm giá, điểm, tồn kho và đơn hàng trên cùng danh sách.
- `GET /api/cart/voucher` nhận `variant_ids` tùy chọn. `POST /api/orders/selected` yêu cầu `variant_ids`. Khách gửi theo luồng cũ vẫn có thể đặt cả giỏ qua `POST /api/orders`. Chỉ xóa những dòng đã đặt trong giao dịch hiện có.
- Kiểm thử chọn một trong hai dòng, đặt lại danh sách cũ, giỏ còn sản phẩm chưa mua và giao diện desktop/điện thoại.

## Mã nguồn và tài liệu

- Giỏ hàng và thanh toán trong `frontend/src/pages/Cart.tsx`, phép tính giỏ trong `frontend/src/cartSelection.ts`, trạng thái lựa chọn trong `frontend/src/context.tsx`, lối vào từ `frontend/src/components/CartDrawer.tsx` và bố cục trong `app/static/css/editorial.css`. Bản build ở `app/static/dist/`.
- Xử lý giỏ, mã giảm giá và đặt đơn trong `app/routes/api.py`. Mô hình yêu cầu trong `app/schemas/__init__.py`. Kiểm thử API trong `tests/test_api.py`.
- Cập nhật cách sử dụng trong `README.md` và mô tả API trong `docs/architecture/overview.md`.

## Kiểm thử

- Chrome trên máy chủ SQLite cô lập ở 1440 px và 390 px. Chọn một trong hai món, bỏ chọn tất cả, tải lại thanh toán, áp mã giảm giá, đặt COD và xác nhận món còn lại vẫn ở trong giỏ. Liên kết đến lựa chọn đã mua trả về đường dẫn quay lại giỏ.
- Pytest qua hai ca `test_checkout_only_orders_selected_cart_variants` và `test_cart_checkout_and_stock`.
- `npm run build`, `npm run lint`, `node --check` cho bản build và `ruff check` cho các tệp Python đã sửa đều qua. Vitest với `--pool=threads --maxWorkers=2` qua 106 ca.
- `pytest -q` toàn dự án có 380 ca qua, 17 ca bỏ qua, 1 ca lỗi xác nhận lịch sử gợi ý và 1 ca lỗi đăng nhập quản trị khi chuẩn bị kiểm thử CSV. Cả hai ca qua khi chạy lại cùng nhau trên SQLite mới.
- Kiểm tra OpenAPI cho thấy FastAPI đang phục vụ `localhost:8010` vẫn là tiến trình cũ. Tính năng đã được kiểm tra trên máy chủ cô lập với mã nguồn mới.

## Xóa các sản phẩm đã chọn

- Thêm nút xóa hàng loạt cạnh ô chọn tất cả. Xác nhận số lượng trước khi gửi yêu cầu và cập nhật giỏ từ phản hồi của máy chủ.
- `POST /api/cart/remove-selected` chỉ xóa các phân loại đã chọn trong giỏ của tài khoản hiện tại. Máy chủ dùng cùng khóa giỏ với cập nhật số lượng và đặt hàng.
- Chrome ở 1440 px và 390 px xác nhận hủy thao tác, xóa một trong hai món và xóa cả giỏ. Ba ca API về xóa và thanh toán đều qua. `pytest -q` toàn dự án có 383 ca qua và 17 ca bỏ qua. Build, lint và kiểm tra cú pháp JS đều qua.
