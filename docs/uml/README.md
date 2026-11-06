# Sơ đồ UML của NÉRA

Thư mục riêng cho sơ đồ tuần tự của toàn bộ chức năng. Tất cả được sinh từ một nguồn dữ liệu duy nhất, nên tệp StarUML và ảnh SVG luôn khớp nhau.

| Tệp | Nội dung |
| --- | --- |
| `NERA-UML.mdj` | Dự án StarUML 7: mô hình **NÉRA**, mỗi nhóm chức năng là một Collaboration, mỗi chức năng là một Interaction có một sơ đồ tuần tự |
| `svg/` | Các sơ đồ dạng ảnh SVG, để chèn vào báo cáo hoặc xem mà không cần StarUML |
| `build_sequence.py` | Nơi định nghĩa đối tượng tham gia và thông điệp; chạy lại để cập nhật cả hai |

Cập nhật sau khi luồng trong code thay đổi: chạy `.venv\Scripts\python.exe docs/uml/build_sequence.py`, rồi mở lại `NERA-UML.mdj` trong StarUML (File → Open).

Ký hiệu: mũi tên đặc là lời gọi đồng bộ; mũi tên mở là gửi bất đồng bộ (email, webhook, luồng nền); nét đứt là giá trị trả về; vòng lặp là xử lý nội bộ.

## Sơ đồ tuần tự theo luồng

`svg1/` gộp các chức năng liên quan vào một hình, mỗi chức năng là một khung có nhãn và số thứ tự chạy liên tục trong cả hình. Thư mục `svg/` vẫn giữ một hình cho mỗi chức năng.

| Hình | Gồm các chức năng |
| --- | --- |
| Luồng 1 Tổng quan toàn hệ thống | Tổng quan |
| Luồng 2 Khởi động và tải trang | Khởi động máy chủ; về trang chủ và màn hình loading 3D |
| Luồng 3 Tài khoản | Đăng ký; đăng nhập; đăng nhập Google; quên mật khẩu |
| Luồng 4 Xem và mua sắm | Danh mục; chi tiết; yêu thích; so sánh; giỏ hàng; đánh giá; thông báo |
| Luồng 5 Đặt hàng và thanh toán | COD; VietQR; payOS; theo dõi và hủy đơn |
| Luồng 6 Gợi ý sản phẩm | Dành riêng cho bạn; theo phiên; phối đồ; ghi lượt hiển thị và nhấp |
| Luồng 7 Tìm kiếm thông minh | Tìm bằng câu mô tả; tìm bằng ảnh |
| Luồng 8 Quản trị cửa hàng | Sản phẩm; trạng thái đơn; mã giảm giá; thống kê và báo cáo |
| Luồng 9 Quản trị mô hình gợi ý | Tạo đặc trưng CLIP; đánh giá; cấu hình; A/B; thí nghiệm dữ liệu thật |

Cập nhật: chạy `.venv\Scripts\python.exe docs/uml/build_flows.py`. Thông điệp lấy từ `build_sequence.py`; cách nhóm và các chỉnh sửa theo hiện trạng (tên CSDL PostgreSQL, hiệu ứng chỉ chạy khi về trang chủ) nằm trong `build_flows.py`.

## Sơ đồ Use Case

| Tệp | Nội dung |
| --- | --- |
| `NERA-UseCase.mdj` | Dự án StarUML 7: 1 sơ đồ tổng quát và 6 sơ đồ chi tiết, 7 tác nhân, 59 use case |
| `usecase/` | Ảnh PNG do StarUML xuất, để chèn vào báo cáo |
| `build_usecase.py` | Nơi định nghĩa tác nhân, use case và quan hệ; chạy lại để cập nhật tệp `.mdj` |

Tác nhân được gán theo quyền thật trong `app/routes`: chức năng mở tự do thuộc Khách vãng lai, cần `current_user` thuộc Khách hàng, cần `admin_user` thuộc Quản trị viên. Quản trị viên kế thừa Khách hàng, Khách hàng kế thừa Khách vãng lai.

Cập nhật: chạy `.venv\Scripts\python.exe docs/uml/build_usecase.py`, mở lại tệp trong StarUML, rồi xuất ảnh bằng File → Export Diagram. Script chỉ ghi tệp `.mdj`, nên chỉnh sửa tay trong StarUML sẽ mất nếu chạy lại script.

## Danh sách sơ đồ tuần tự

### 00 Hệ thống

- **00 Tổng quan luồng toàn hệ thống**: 10 đối tượng, 17 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, Bộ gợi ý Hybrid, CLIP encoder, Dịch vụ thương mại, CSDL SQLite, Kho embedding .npz, Mailer SMTP)
- **01 Khởi động máy chủ**: 6 đối tượng, 10 thông điệp (Quản trị viên, FastAPI (routes), Alembic migrations, CSDL SQLite, CLIP encoder, Kho embedding .npz)
- **02 Chuyển trang và màn hình loading 3D**: 4 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, WebGL (three.js), FastAPI (routes))

### 01 Tài khoản

- **10 Đăng ký và xác nhận email**: 6 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL SQLite, Mailer SMTP)
- **11 Đăng nhập**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL SQLite)
- **12 Đăng nhập bằng Google**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Google OAuth, CSDL SQLite)
- **13 Quên và đặt lại mật khẩu**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite, Mailer SMTP)

### 02 Mua sắm

- **20 Duyệt danh mục và lọc**: 4 đối tượng, 6 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite)
- **21 Xem chi tiết sản phẩm**: 6 đối tượng, 11 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL SQLite, WebGL (three.js))
- **22 Yêu thích**: 4 đối tượng, 5 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite)
- **23 Giỏ hàng**: 4 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite)
- **24 Đánh giá kèm ảnh**: 4 đối tượng, 8 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite)
- **25 So sánh sản phẩm**: 4 đối tượng, 7 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes))
- **26 Thông báo giảm giá và có hàng lại**: 7 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL SQLite, Mailer SMTP, Khách hàng)

### 03 Thanh toán và đơn hàng

- **30 Đặt hàng COD với voucher và phí ship theo tỉnh**: 6 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL SQLite, Mailer SMTP)
- **31 Thanh toán chuyển khoản VietQR**: 6 đối tượng, 12 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL SQLite, Ngân hàng (VietQR), Quản trị viên)
- **32 Thanh toán payOS**: 5 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), payOS, CSDL SQLite)
- **33 Theo dõi và hủy đơn**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL SQLite)

### 04 AI gợi ý

- **40 Gợi ý Dành riêng cho bạn (Hybrid, A/B)**: 8 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ A/B, Bộ gợi ý Hybrid, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL SQLite)
- **41 Gợi ý theo phiên Vì bạn vừa xem**: 6 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz)
- **42 Tìm bằng câu mô tả**: 6 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CLIP encoder, Kho embedding .npz)
- **43 Tìm bằng ảnh**: 5 đối tượng, 8 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CLIP encoder, Kho embedding .npz)
- **44 Phối đồ Hoàn thiện set đồ**: 6 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz, CSDL SQLite)
- **45 Ghi lượt hiển thị và lượt nhấp**: 6 đối tượng, 8 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Dịch vụ A/B, CSDL SQLite)

### 05 Quản trị

- **50 Quản lý sản phẩm**: 4 đối tượng, 9 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL SQLite)
- **51 Cập nhật trạng thái đơn**: 6 đối tượng, 7 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL SQLite, Mailer SMTP)
- **52 Tạo đặc trưng CLIP**: 7 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, CLIP encoder, Kho embedding .npz, CSDL SQLite)
- **53 Đánh giá mô hình offline**: 8 đối tượng, 12 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, Đánh giá mô hình, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL SQLite)
- **54 Thí nghiệm A/B và chỉ số online**: 5 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ A/B, CSDL SQLite)
- **55 Cấu hình mô hình**: 5 đối tượng, 5 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL SQLite, Bộ gợi ý Hybrid)
- **56 Thống kê và xuất báo cáo Excel**: 6 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Thống kê, Bộ ghi Excel, CSDL SQLite)
- **57 Quản lý mã giảm giá**: 4 đối tượng, 5 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL SQLite)
- **58 Thí nghiệm dữ liệu thật Amazon Fashion**: 6 đối tượng, 11 thông điệp (Quản trị viên, Script thí nghiệm, Dữ liệu Amazon Fashion, CLIP encoder, Mô hình hành vi (CF/ALS/EASE/RP3β), Đánh giá mô hình)
