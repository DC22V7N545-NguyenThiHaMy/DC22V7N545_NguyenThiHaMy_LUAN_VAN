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
| Luồng 1 Tổng quan toàn hệ thống | Tổng quan luồng toàn hệ thống |
| Luồng 2 Khởi động và tải trang | Khởi động máy chủ; Về trang chủ và màn hình loading 3D |
| Luồng 3 Tài khoản | Đăng ký và xác nhận email; Đăng nhập; Đăng nhập bằng Google; Quên và đặt lại mật khẩu; Đổi mật khẩu khi đã đăng nhập |
| Luồng 4 Xem và mua sắm | Duyệt danh mục và lọc; Xem chi tiết sản phẩm; Yêu thích; So sánh sản phẩm; Giỏ hàng; Đánh giá kèm ảnh; Thông báo giảm giá và có hàng lại; Gửi liên hệ tới cửa hàng |
| Luồng 5 Đặt hàng và thanh toán | Đặt hàng COD với voucher và phí ship theo tỉnh; Thanh toán chuyển khoản VietQR; Thanh toán payOS; Theo dõi và hủy đơn |
| Luồng 6 Gợi ý sản phẩm | Gợi ý Dành riêng cho bạn (Hybrid, A/B); Chọn sở thích khi chưa có lịch sử; Gợi ý theo phiên Vì bạn vừa xem; Phối đồ Hoàn thiện set đồ; Ghi lượt hiển thị và lượt nhấp; Không quan tâm và hoàn tác |
| Luồng 7 Tìm kiếm thông minh | Tìm bằng câu mô tả; Tìm bằng ảnh |
| Luồng 8 Quản trị cửa hàng | Quản lý sản phẩm; Nhập sản phẩm từ CSV; Cập nhật trạng thái đơn; Quản lý mã giảm giá; Thống kê và xuất báo cáo Excel |
| Luồng 9 Quản trị mô hình gợi ý | Tạo đặc trưng CLIP; Đánh giá mô hình offline; Phương pháp và bằng chứng; Cấu hình mô hình; Nhật ký và hoàn tác cấu hình; Thí nghiệm A/B và chỉ số online; Thí nghiệm dữ liệu thật Amazon Fashion |

Cập nhật: chạy `.venv\Scripts\python.exe docs/uml/build_flows.py`. Thông điệp lấy từ `build_sequence.py`; cách nhóm và các chỉnh sửa theo hiện trạng (tên CSDL PostgreSQL, hiệu ứng chỉ chạy khi về trang chủ) nằm trong `build_flows.py`.

## Sơ đồ Use Case

| Tệp | Nội dung |
| --- | --- |
| `NERA-UseCase.mdj` | Dự án StarUML 7: 1 sơ đồ tổng quát và 6 sơ đồ chi tiết, 7 tác nhân, 58 use case chức năng (cộng 7 nhóm ở sơ đồ tổng quát) |
| `usecase/` | Ảnh PNG để chèn vào báo cáo (độ phân giải gấp đôi, đủ nét khi in) |
| `build_usecase.py` | Nơi định nghĩa tác nhân, use case và quan hệ; chạy lại để cập nhật tệp `.mdj`. Mỗi tác nhân được đặt ngang giữa các use case nó dùng |
| `render_usecase.py` | Vẽ ảnh PNG trong `usecase/` từ chính tệp `.mdj`, không cần StarUML; báo lỗi nếu một đường nối cắt qua use case khác |

Tác nhân được gán theo quyền thật trong `app/routes`: chức năng mở tự do thuộc Khách vãng lai, cần `current_user` thuộc Khách hàng, cần `admin_user` thuộc Quản trị viên. Quản trị viên kế thừa Khách hàng, Khách hàng kế thừa Khách vãng lai.

Cập nhật:
1. Chạy `.venv\Scripts\python.exe docs/uml/build_usecase.py`.
2. Chạy `.venv\Scripts\python.exe docs/uml/render_usecase.py`.

Nếu muốn xuất bằng StarUML: **đóng hẳn tệp đang mở rồi File → Open lại**, sau đó mới xuất. StarUML giữ bản cũ trong bộ nhớ, nên nếu xuất ngay thì ảnh vẫn là sơ đồ cũ. Đây là lỗi đã gặp ngày 07/11/2026: ảnh xuất ra trùng từng byte với bản ngày 03/11.

Script ghi đè tệp `.mdj`, nên chỉnh sửa tay trong StarUML sẽ mất nếu chạy lại script.

## Danh sách sơ đồ tuần tự

### 00 Hệ thống

- **00 Tổng quan luồng toàn hệ thống**: 10 đối tượng, 17 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, Bộ gợi ý Hybrid, CLIP encoder, Dịch vụ thương mại, CSDL PostgreSQL, Kho embedding .npz, Mailer SMTP)
- **01 Khởi động máy chủ**: 6 đối tượng, 10 thông điệp (Quản trị viên, FastAPI (routes), Alembic migrations, CSDL PostgreSQL, CLIP encoder, Kho embedding .npz)
- **02 Chuyển trang và màn hình loading 3D**: 4 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, WebGL (three.js), FastAPI (routes))

### 01 Tài khoản

- **10 Đăng ký và xác nhận email**: 6 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL, Mailer SMTP)
- **11 Đăng nhập**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL)
- **12 Đăng nhập bằng Google**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Google OAuth, CSDL PostgreSQL)
- **13 Quên và đặt lại mật khẩu**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Mailer SMTP)
- **14 Đổi mật khẩu khi đã đăng nhập**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL)

### 02 Mua sắm

- **20 Duyệt danh mục và lọc**: 4 đối tượng, 6 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **21 Xem chi tiết sản phẩm**: 5 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)
- **22 Yêu thích**: 4 đối tượng, 5 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **23 Giỏ hàng**: 4 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **24 Đánh giá kèm ảnh**: 4 đối tượng, 8 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **25 So sánh sản phẩm**: 4 đối tượng, 7 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes))
- **26 Thông báo giảm giá và có hàng lại**: 7 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Mailer SMTP, Khách hàng)
- **27 Gửi liên hệ tới cửa hàng**: 6 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Mailer SMTP)

### 03 Thanh toán và đơn hàng

- **30 Đặt hàng COD với voucher và phí ship theo tỉnh**: 6 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Mailer SMTP)
- **31 Thanh toán chuyển khoản VietQR**: 6 đối tượng, 12 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Ngân hàng (VietQR), Quản trị viên)
- **32 Thanh toán payOS**: 5 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), payOS, CSDL PostgreSQL)
- **33 Theo dõi và hủy đơn**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL)

### 04 AI gợi ý

- **40 Gợi ý Dành riêng cho bạn (Hybrid, A/B)**: 8 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ A/B, Bộ gợi ý Hybrid, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL PostgreSQL)
- **41 Gợi ý theo phiên Vì bạn vừa xem**: 6 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz)
- **42 Tìm bằng câu mô tả**: 6 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CLIP encoder, Kho embedding .npz)
- **43 Tìm bằng ảnh**: 5 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CLIP encoder, Kho embedding .npz)
- **44 Phối đồ Hoàn thiện set đồ**: 6 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz, CSDL PostgreSQL)
- **45 Ghi lượt hiển thị và lượt nhấp**: 6 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Dịch vụ A/B, CSDL PostgreSQL)
- **46 Không quan tâm và hoàn tác**: 5 đối tượng, 12 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)
- **47 Chọn sở thích khi chưa có lịch sử**: 6 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)

### 05 Quản trị

- **50 Quản lý sản phẩm**: 4 đối tượng, 9 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **51 Cập nhật trạng thái đơn**: 6 đối tượng, 7 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Mailer SMTP)
- **52 Tạo đặc trưng CLIP**: 7 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, CLIP encoder, Kho embedding .npz, CSDL PostgreSQL)
- **53 Đánh giá mô hình offline**: 8 đối tượng, 15 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, Đánh giá mô hình, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL PostgreSQL)
- **54 Thí nghiệm A/B và chỉ số online**: 5 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ A/B, CSDL PostgreSQL)
- **55 Cấu hình mô hình**: 5 đối tượng, 5 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Bộ gợi ý Hybrid)
- **56 Thống kê và xuất báo cáo Excel**: 6 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Thống kê, Bộ ghi Excel, CSDL PostgreSQL)
- **57 Quản lý mã giảm giá**: 4 đối tượng, 5 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **58 Thí nghiệm dữ liệu thật Amazon Fashion**: 6 đối tượng, 11 thông điệp (Quản trị viên, Script thí nghiệm, Dữ liệu Amazon Fashion, CLIP encoder, Mô hình hành vi (CF/ALS/EASE/RP3β), Đánh giá mô hình)
- **59 Nhập sản phẩm từ CSV**: 4 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **60 Phương pháp và bằng chứng**: 6 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL, Kho embedding .npz)
- **61 Nhật ký và hoàn tác cấu hình**: 5 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Bộ gợi ý Hybrid)
