# Sơ đồ UML của HỲ.MA

Thư mục riêng cho sơ đồ tuần tự của toàn bộ chức năng. Tất cả được sinh từ một nguồn dữ liệu duy nhất, nên tệp StarUML và ảnh SVG luôn khớp nhau.

| Tệp | Nội dung |
| --- | --- |
| `HYMA-UML.mdj` | Dự án StarUML 7: mô hình **HỲ.MA**, mỗi nhóm chức năng là một Collaboration, mỗi chức năng là một Interaction có một sơ đồ tuần tự |
| `svg/` | Các sơ đồ dạng ảnh SVG, để chèn vào báo cáo hoặc xem mà không cần StarUML |
| `build_sequence.py` | Nơi định nghĩa đối tượng tham gia và thông điệp; chạy lại để cập nhật cả hai |

Cập nhật sau khi luồng trong code thay đổi: chạy `.venv\Scripts\python.exe docs/uml/build_sequence.py`, rồi mở lại `HYMA-UML.mdj` trong StarUML (File → Open).

Ký hiệu: mũi tên đặc là lời gọi đồng bộ; mũi tên mở là gửi bất đồng bộ (webhook, luồng nền, sự kiện gửi kèm keepalive); email gửi đồng bộ qua SMTP nên dùng mũi tên đặc; nét đứt là giá trị trả về; vòng lặp là xử lý nội bộ.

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

Cập nhật: chạy `.venv\Scripts\python.exe docs/uml/build_flows.py`. Thông điệp lấy từ `build_sequence.py`; cách nhóm nằm trong `build_flows.py`.

## Sơ đồ Use Case

| Tệp | Nội dung |
| --- | --- |
| `HYMA-UseCase.mdj` | Dự án StarUML 7 gồm 1 sơ đồ tổng quát, 6 sơ đồ chi tiết, 10 tác nhân và 87 ca sử dụng chức năng, ngoài 7 nhóm tổng quát |
| `usecase/` | Ảnh trong báo cáo được xuất từ StarUML và chuyển từ SVG sang PNG ở độ phân giải gấp ba |
| `build_usecase.py` | Nơi định nghĩa tác nhân, use case và quan hệ; chạy lại để cập nhật tệp `.mdj`. Mỗi tác nhân được đặt ngang giữa các use case nó dùng. Mỗi hình elip có độ rộng nhỏ nhất (từ 190 px) để StarUML ngắt tên thành một dòng hoặc hai dòng dài tương đương, không để một từ lẻ ở dòng sau. Nhãn «include»/«extend» nằm giữa đường nối |
| `render_usecase.py` | Vẽ ảnh PNG trong `usecase/` từ chính tệp `.mdj`, không cần StarUML; báo lỗi nếu một đường nối cắt qua use case khác |

Khách vãng lai dùng các route công khai. Khách hàng dùng thêm các route có `current_user`. Trong khu vực quản trị, `staff_user` tiếp nhận Quản trị viên và Nhân viên. Nhân viên cần quyền được khai báo trên từng route qua `require` hoặc `allow`. Quản trị viên có đầy đủ quyền quản trị. Dịch vụ LLM (Gemini hoặc NVIDIA, `app/services/assistant_llm.py`) là tác nhân ngoài của trợ lý mua sắm; khi chưa cấu hình, trợ lý trả lời theo luật. UC05 vẽ hai hình Nhân viên để thể hiện cùng một tác nhân ở hai cột.

Cập nhật:
1. Chạy `.venv\Scripts\python.exe docs/uml/build_usecase.py`.
2. Chạy `.venv\Scripts\python.exe docs/uml/render_usecase.py`.

Để xuất hình cho báo cáo, dùng quy trình xuất SVG ở mục kiến trúc với `HYMA-UseCase.mdj`, sau đó chuyển sang PNG ở độ phân giải gấp ba. Lệnh xuất chạy trong một tiến trình StarUML riêng, nên cửa sổ StarUML đang mở không bị ảnh hưởng. Bộ ảnh ngày 06/12/2026 (tối, bản sau cùng) được xuất theo cách này. Hình 1.1–1.7 trong báo cáo VER14 là các ảnh này, thu về rộng 2000 px. Đường kết hợp không gom về một trục dọc rồi rẽ nhánh nữa: mỗi đường đi thẳng từ tác nhân tới đầu gần của hình elip (đầu trái hoặc phải). Elip trong cột trái căn lề trái, cột phải căn lề phải, để các đường tỏa ra từ một tác nhân lách giữa các hàng và không cắt nhau. Ở UC05, các use case «extend» (tải ảnh, nhập CSV, xác nhận đã nhận tiền) nằm cuối cột phải, ngang hàng với use case gốc. Tên tác nhân viết trên một dòng (hình tác nhân rộng 116 px). UC01 vẽ Nhân viên kế thừa Khách hàng, đúng chuỗi ở UC00 (Quản trị viên → Nhân viên → Khách hàng).

Script ghi đè tệp `.mdj`, nên chỉnh sửa tay trong StarUML sẽ mất nếu chạy lại script.

## Lưu đồ (Flowchart)

| Tệp | Nội dung |
| --- | --- |
| `HYMA-Flowchart.mdj` | Dự án StarUML 7: 8 sơ đồ Flowchart (Terminator, Process, Decision, Database, Flow) dùng trong báo cáo, LĐ01–LĐ08 = Hình 1.8, 1.9, 3.4–3.9 |
| `flowchart/` | Ảnh PNG để chèn vào báo cáo, do chính StarUML vẽ (xuất SVG rồi chuyển sang PNG gấp ba), từ 06/12/2026 |
| `build_flowchart.py` | Nơi định nghĩa các bước, nhánh và vị trí (cột, hàng); chạy lại để cập nhật tệp `.mdj` |
| `render_flowchart.py` | Xem trước không cần StarUML. Script này ghi đè `flowchart/`, nên không chạy khi muốn giữ ảnh do StarUML vẽ |

Cập nhật:
1. Chạy `.venv\Scripts\python.exe docs/uml/build_flowchart.py`.
2. Chạy `.venv\Scripts\python.exe docs/uml/render_flowchart.py`.

Ảnh cho báo cáo: xuất SVG bằng StarUML theo quy trình ở mục kiến trúc (với `HYMA-Flowchart.mdj`), rồi chuyển sang PNG gấp ba. StarUML tự đặt nhãn của đường nối theo góc và khoảng cách so với đầu đường (EdgeParasiticView), không theo vị trí lưu trong tệp; `build_flowchart.py` tính hai giá trị đó (`label_polar` trong `build_usecase.py`) để nhãn Có/Không luôn nằm cạnh chỗ đường rời hình. StarUML viết chữ trong ô xử lý từ lề trên xuống với dòng cao 13 px và viết chữ của ô quyết định trong nửa giữa hình thoi, nên script tính kích thước ô theo đúng hai quy tắc đó và nới rộng ô khi dòng cuối chỉ còn một chữ. Nội dung các bước đối chiếu với code ngày 06/12/2026: LĐ02 lọc sản phẩm còn hàng và bộ lọc tùy chọn, LĐ03 có thêm Markov, TF-IDF và MMR (mặc định tắt), LĐ06 gửi email xác nhận trước khi commit đơn.

## Sơ đồ kiến trúc

| Tệp | Nội dung |
| --- | --- |
| `HYMA-Architecture.mdj` | Dự án StarUML 7: KT01 sơ đồ thành phần (Hình 3.1) và KT02 sơ đồ triển khai (Hình 3.2) |
| `architecture/` | Ảnh PNG để chèn vào báo cáo, do chính StarUML vẽ (node hình hộp 3D, component, artifact, dependency nét đứt) |
| `build_architecture.py` | Nơi định nghĩa thành phần, node và vị trí (đặt tay để không đường nào cắt nhau); chạy lại để cập nhật tệp `.mdj` |
| `render_architecture.py` | Vẽ ảnh PNG trong `architecture/` từ chính tệp `.mdj`, không cần StarUML |

Cập nhật: chạy `.venv\Scripts\python.exe docs/uml/build_architecture.py`, rồi `.venv\Scripts\python.exe docs/uml/render_architecture.py`.

Từ 12/11/2026, hai ảnh trong `architecture/` (Hình 3.1, 3.2 của báo cáo) do **chính StarUML vẽ**, không phải `render_architecture.py`; script đó chỉ còn dùng để xem trước. Cách xuất lại:

1. Đóng hẳn StarUML (lệnh xuất tự thoát StarUML khi xong).
2. Xuất SVG: `"C:\Program Files\StarUML\StarUML.exe" image docs/uml/HYMA-Architecture.mdj -f svg -o "<thư mục>/<%= element.name.slice(0,4) %>.svg"`. Nếu chạy từ terminal của VS Code, xóa biến `ELECTRON_RUN_AS_NODE` trước, nếu không StarUML chạy như Node.js và báo `Cannot find module …\image`.
3. Đổi SVG sang PNG gấp 3 lần (StarUML chỉ xuất PNG ở 1x, in ra bị mờ), ví dụ mở SVG bằng Chrome và chụp với device scale factor 3.

KT01 (06/12/2026): `main.py` khởi động hai luồng nền (hủy đơn quá hạn, nạp sẵn CLIP) và chạy middleware; routes khởi chạy luồng tác vụ AI; trợ lý mua sắm nằm trong services và gọi LLM qua dịch vụ bên ngoài. KT02: tiến trình Uvicorn chứa ứng dụng FastAPI và ba luồng nền; dịch vụ bên ngoài gồm SMTP, Google/Facebook OAuth, payOS và LLM, nối qua HTTPS và SMTP.

Muốn sửa bố cục bằng tay: mở `HYMA-Architecture.mdj` trong StarUML, kéo chỉnh, lưu, rồi xuất như trên. Lưu ý chạy lại `build_architecture.py` sẽ ghi đè phần chỉnh tay.

## Sơ đồ quan hệ thực thể (ERD)

Các tệp StarUML và ảnh ERD dưới đây là tư liệu đã lưu từ mốc trước. Xem [thiết kế dữ liệu và quan hệ bổ sung ở revision 0031](../architecture/overview.md#41-quan-hệ-thay-đổi-ở-revision-0031) khi đối chiếu với bản nghiệm thu hiện tại.

| Tệp | Nội dung |
| --- | --- |
| `HYMA-ERD.mdj` | Dự án StarUML 7 có 47 bảng và 58 khóa ngoại theo metadata từ `app/models`. CSDL01 gồm 14 bảng chính của luồng mua sắm và gợi ý (Hình 3.3). CSDL03–08 chia toàn bộ lược đồ thành sáu nhóm; mỗi bảng thuộc đúng một nhóm và mỗi khóa ngoại được vẽ đúng một lần, ở nhóm của bảng con |
| `erd/` | Ảnh PNG của các sơ đồ ERD. `CSDL02 …` là ảnh tư liệu từ pgAdmin ngày 03/11/2026, nằm ngoài báo cáo |
| `build_erd.py` | Đọc metadata SQLAlchemy để lấy bảng, khóa và tính số lượng ở hai đầu quan hệ. Script chọn các cột nghiệp vụ chính. Bố cục của từng sơ đồ được khai báo tay trong `DIAGRAMS`: bảng con đặt ở cột kề hoặc ngay trên/dưới bảng cha; script báo lỗi nếu không như vậy. Đường nối bắt đầu ở đúng dòng cột khóa ngoại, đi thẳng hoặc gấp một lần qua khe giữa hai cột, mỗi đường một làn riêng, thứ tự làn chọn để ít giao nhau nhất |
| `render_erd.py` | Vẽ ảnh PNG trong `erd/` từ chính tệp `.mdj`, không cần StarUML |

PK là khóa chính, FK là khóa ngoại, N cho phép giá trị rỗng, U là giá trị duy nhất. Nét liền biểu thị khóa ngoại thuộc khóa chính, như quan hệ giữa `products` và `product_embeddings`. Nét đứt biểu thị các quan hệ khác. Bảng của nhóm khác chỉ được vẽ làm ngữ cảnh, không kèm khóa ngoại của chúng. Khi đổi schema, chạy `.venv\Scripts\python.exe docs/uml/build_erd.py`, rồi `.venv\Scripts\python.exe docs/uml/render_erd.py`.

## Danh sách sơ đồ tuần tự

### 00 Hệ thống

- **00 Tổng quan luồng toàn hệ thống**: 10 đối tượng, 17 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, Bộ gợi ý Hybrid, CLIP encoder, Dịch vụ thương mại, CSDL PostgreSQL, Kho embedding .npz, Mailer SMTP)
- **01 Khởi động máy chủ**: 6 đối tượng, 11 thông điệp (Quản trị viên, FastAPI (routes), Alembic migrations, CSDL PostgreSQL, CLIP encoder, Kho embedding .npz)
- **02 Mở trang và màn che chuyển trang**: 4 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, WebGL (three.js), FastAPI (routes))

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

- **30 Đặt hàng COD với voucher và phí ship theo tỉnh**: 6 đối tượng, 17 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Mailer SMTP)
- **31 Thanh toán chuyển khoản VietQR**: 6 đối tượng, 12 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Ngân hàng (VietQR), Quản trị viên)
- **32 Thanh toán payOS**: 5 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), payOS, CSDL PostgreSQL)
- **33 Theo dõi và hủy đơn**: 5 đối tượng, 9 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL)

### 04 AI gợi ý

- **40 Gợi ý Dành riêng cho bạn (Hybrid, A/B)**: 8 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ A/B, Bộ gợi ý Hybrid, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL PostgreSQL)
- **41 Gợi ý theo phiên Vì bạn vừa xem**: 7 đối tượng, 11 thông điệp (Khách hàng, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz, CSDL PostgreSQL)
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
