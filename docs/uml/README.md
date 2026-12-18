# Sơ đồ UML của HỲ.MA

Thư mục riêng cho sơ đồ tuần tự của toàn bộ chức năng. Tất cả sinh từ một nguồn dữ liệu duy nhất, và **ảnh do chính StarUML vẽ** (lệnh xuất của StarUML), nên tệp `.mdj` và ảnh SVG luôn khớp nhau.

| Tệp | Nội dung |
| --- | --- |
| `HYMA-UML.mdj` | Dự án StarUML 7: mô hình **HỲ.MA**, mỗi nhóm chức năng là một Collaboration, mỗi chức năng là một Interaction có một sơ đồ tuần tự (50 sơ đồ) |
| `sequence/` | 50 ảnh SVG, mỗi chức năng một ảnh, do StarUML xuất từ `HYMA-UML.mdj` |
| `HYMA-UML-Luong.mdj` | Dự án StarUML 7: 10 sơ đồ tuần tự theo luồng nghiệp vụ |
| `sequence-flows/` | 10 ảnh SVG theo luồng, do StarUML xuất từ `HYMA-UML-Luong.mdj` |
| `build_sequence.py` | Nơi định nghĩa đối tượng tham gia và thông điệp của từng chức năng |
| `build_flows.py` | Cách gộp các chức năng thành luồng |
| `seq_engine.py` | Bố cục (vị trí thông điệp, thanh kích hoạt, khung `alt`/`opt`/`loop`/`seq`), ghi tệp `.mdj` và gọi StarUML xuất ảnh |

Đối chiếu lại với code ngày 16/12/2026 (Alembic revision 0035). So với bản 08/12: sửa nội dung cho khớp code (khởi động tới 0035, màn che 2,7 giây, đăng nhập Google hoặc Facebook, đặt hàng theo món đã chọn kèm điểm thưởng, đối soát VietQR, trang trả về và thanh toán lại của payOS, so sánh tối đa 4 món, 42 loại báo cáo Excel…), thêm nhánh lỗi bằng khung `alt`/`opt`/`loop`, và thêm 9 sơ đồ cho chức năng mới: 15, 16, 34, 35, 48, 62, 63, 64, 65. Báo cáo luận văn không có sơ đồ tuần tự nên không cần thay ảnh trong Word.

Ngày 18/12/2026: bước “Đã giao” (Hoàn thành) chuyển từ quản trị viên sang khách (plan `2026-12-18-customer-confirms-delivery`). Thêm sơ đồ 36 Xác nhận đã nhận hàng (kèm nhánh tự hoàn thành sau 7 ngày), sơ đồ 51 bỏ nhánh quản trị chuyển sang “Đã giao”, sơ đồ 01 và 33 ghi lượt quét tự hoàn thành.

Cập nhật sau khi luồng trong code thay đổi:
1. Sửa dữ liệu trong `build_sequence.py` (hoặc cách gộp trong `build_flows.py`).
2. Chạy `backend\.venv\Scripts\python.exe docs/uml/build_sequence.py` rồi `backend\.venv\Scripts\python.exe docs/uml/build_flows.py`. Mỗi script ghi lại tệp `.mdj` rồi gọi `StarUML.exe image … -f svg` (một tiến trình riêng, không đụng cửa sổ StarUML đang mở) và thay toàn bộ ảnh trong `sequence/` hoặc `sequence-flows/`. Thêm `--no-export` nếu chỉ muốn ghi tệp `.mdj`.
3. Nếu đang mở `HYMA-UML.mdj` trong StarUML, mở lại tệp (File → Open) để thấy bản mới; đừng lưu đè bằng bản cũ đang mở.

Script ghi đè tệp `.mdj`, nên chỉnh tay trong StarUML sẽ mất khi chạy lại script.

Ký hiệu: mũi tên đặc là lời gọi đồng bộ; mũi tên mở nét liền là gửi bất đồng bộ (luồng nền, webhook, chuyển hướng trình duyệt); nét đứt là trả về. Thanh kích hoạt kéo dài tới khi đối tượng trả lời. Khung `alt` là các nhánh loại trừ nhau, `opt` là nhánh có điều kiện, `loop` là lặp; điều kiện ghi trong ngoặc vuông. Khách hàng, Khách vãng lai và Quản trị viên vẽ dạng hình người, đúng hai vai trò của website (Khách vãng lai dùng các chức năng công khai, Khách hàng dùng thêm chức năng cần đăng nhập).

## Sơ đồ tuần tự theo luồng

`sequence-flows/` gộp các chức năng liên quan vào một hình. Mỗi chức năng là một khung `seq` mang tên chức năng, đặt trên cùng các đường sống; số thứ tự thông điệp chạy liên tục trong cả hình.

| Hình | Gồm các chức năng |
| --- | --- |
| Luồng 1 Tổng quan toàn hệ thống | Tổng quan luồng toàn hệ thống |
| Luồng 2 Khởi động và tải trang | Khởi động máy chủ; Mở trang và màn che chuyển trang |
| Luồng 3 Tài khoản | Đăng ký và xác nhận email; Đăng nhập; Đăng nhập bằng Google hoặc Facebook; Quên và đặt lại mật khẩu; Đổi mật khẩu khi đã đăng nhập; Đổi email đăng nhập; Quản lý thiết bị đăng nhập |
| Luồng 4 Xem và mua sắm | Duyệt danh mục và lọc; Xem chi tiết sản phẩm; Yêu thích; So sánh sản phẩm; Giỏ hàng; Đánh giá kèm ảnh; Thông báo giảm giá và có hàng lại; Gửi liên hệ tới cửa hàng |
| Luồng 5 Đặt hàng và thanh toán | Đặt hàng COD với mã giảm giá và điểm thưởng; Thanh toán chuyển khoản VietQR; Thanh toán payOS; Theo dõi và hủy đơn; Xác nhận đã nhận hàng |
| Luồng 6 Đổi trả và bảo hành | Yêu cầu đổi trả và hoàn tiền; Yêu cầu bảo hành |
| Luồng 7 Gợi ý sản phẩm | Gợi ý Dành riêng cho bạn (Hybrid, A/B); Chọn sở thích khi chưa có lịch sử; Gợi ý theo phiên Vì bạn vừa xem; Hoàn thiện bộ phối; Ghi lượt hiển thị và lượt nhấp; Không quan tâm và hoàn tác |
| Luồng 8 Tìm kiếm thông minh và trợ lý | Tìm bằng câu mô tả; Tìm bằng ảnh; Hỏi trợ lý mua sắm |
| Luồng 9 Quản trị cửa hàng | Quản lý sản phẩm; Nhập, xuất kho và kiểm kê; Nhập sản phẩm từ CSV; Cập nhật trạng thái đơn; Quản lý mã giảm giá; Thống kê và xuất báo cáo Excel; Khóa và mở khóa tài khoản; Kiểm duyệt đánh giá |
| Luồng 10 Quản trị mô hình gợi ý | Tạo đặc trưng CLIP; Xuất ma trận CF cosine; Đánh giá mô hình ngoại tuyến; Phương pháp và bằng chứng; Cấu hình mô hình; Nhật ký và hoàn tác cấu hình; Thí nghiệm A/B và chỉ số trực tuyến; Thí nghiệm dữ liệu thật Amazon Fashion |

Cập nhật: chạy `backend\.venv\Scripts\python.exe docs/uml/build_flows.py`. Thông điệp lấy từ `build_sequence.py`; cách nhóm nằm trong `build_flows.py`.

## Sơ đồ Use Case

| Tệp | Nội dung |
| --- | --- |
| `HYMA-UseCase.mdj` | Dự án StarUML 7 gồm 1 sơ đồ tổng quát, 6 sơ đồ chi tiết, 9 tác nhân và 92 ca sử dụng chức năng, ngoài 7 nhóm tổng quát (đối chiếu lại với code ngày 10/12/2026) |
| `usecase/` | Ảnh trong báo cáo được xuất từ StarUML và chuyển từ SVG sang PNG ở độ phân giải gấp ba |
| `build_usecase.py` | Nơi định nghĩa tác nhân, use case và quan hệ; chạy lại để cập nhật tệp `.mdj`. Mỗi tác nhân được đặt ngang giữa các use case nó dùng. Mỗi hình elip có độ rộng nhỏ nhất (từ 190 px) để StarUML ngắt tên thành một dòng hoặc hai dòng dài tương đương, không để một từ lẻ ở dòng sau. Nhãn «include»/«extend» nằm giữa đường nối |
| `render_usecase.py` | Vẽ ảnh PNG trong `usecase/` từ chính tệp `.mdj`, không cần StarUML; báo lỗi nếu một đường nối cắt qua use case khác |

Khách vãng lai dùng các route công khai. Khách hàng dùng thêm các route có `current_user`. Khu vực quản trị `/api/admin` chỉ nhận Quản trị viên qua `admin_user`: website chỉ còn hai vai trò tài khoản (khách hàng, quản trị viên) từ 07/12/2026, route `/api/admin/roles` cũ trả 403, nên sơ đồ không còn tác nhân Nhân viên và ca “Quản lý vai trò và phân quyền”. Quản trị viên không vẽ kế thừa Khách hàng vì hệ thống không ghi tương tác và không cộng điểm thưởng cho tài khoản quản trị. Đối chiếu ngày 10/12/2026 thêm các ca có trong code: Đặt riêng các món đã chọn (`/api/orders/selected`), Dùng điểm thưởng (`points_to_use`), Gửi yêu cầu bảo hành (UC03); Xử lý yêu cầu bảo hành, Khóa hoặc mở khóa tài khoản, Xem hành vi và tương tác (UC05); ca “Xem người dùng và tương tác” đổi thành “Quản lý tài khoản người dùng”. Dịch vụ LLM (Gemini hoặc NVIDIA, `app/services/assistant/llm.py`) là tác nhân ngoài của trợ lý mua sắm; khi chưa cấu hình, trợ lý trả lời theo luật. UC05 vẽ hai hình Quản trị viên để thể hiện cùng một tác nhân ở hai cột.

Cập nhật:
1. Chạy `backend\.venv\Scripts\python.exe docs/uml/build_usecase.py`.
2. Xuất SVG bằng StarUML rồi chuyển sang PNG gấp ba như dưới đây. `render_usecase.py` chỉ dùng để xem trước và báo đường nối cắt qua use case khác; script này ghi đè `usecase/`, nên khi chạy thử hãy đặt `OUT` sang thư mục tạm.

Để xuất hình cho báo cáo, dùng quy trình xuất SVG ở mục kiến trúc với `HYMA-UseCase.mdj`, sau đó chuyển sang PNG ở độ phân giải gấp ba. Lệnh xuất chạy trong một tiến trình StarUML riêng, nên cửa sổ StarUML đang mở không bị ảnh hưởng. Bộ ảnh ngày 06/12/2026 (tối, bản sau cùng) được xuất theo cách này. Hình 1.1–1.7 trong báo cáo VER14 là các ảnh này, thu về rộng 2000 px. Đường kết hợp không gom về một trục dọc rồi rẽ nhánh nữa: mỗi đường đi thẳng từ tác nhân tới đầu gần của hình elip (đầu trái hoặc phải). Elip trong cột trái căn lề trái, cột phải căn lề phải, để các đường tỏa ra từ một tác nhân lách giữa các hàng và không cắt nhau. Ở UC05, các use case «extend» (khóa hoặc mở khóa tài khoản, tải ảnh, nhập CSV, xác nhận đã nhận tiền) nằm cuối cột phải, ngang hàng với use case gốc. Bộ ảnh ngày 10/12/2026 xuất lại cả 7 hình theo cách này. Tên tác nhân viết trên một dòng (hình tác nhân rộng 116 px). UC00 và UC01 chỉ có một quan hệ kế thừa: Khách hàng → Khách vãng lai.

Script ghi đè tệp `.mdj`, nên chỉnh sửa tay trong StarUML sẽ mất nếu chạy lại script.

## Lưu đồ (Flowchart)

| Tệp | Nội dung |
| --- | --- |
| `HYMA-Flowchart.mdj` | Dự án StarUML 7: 8 sơ đồ Flowchart (Terminator, Process, Decision, Database, Flow) dùng trong báo cáo, LĐ01–LĐ08 = Hình 1.9, 1.10, 3.4–3.9 |
| `flowchart/` | Ảnh PNG để chèn vào báo cáo, do chính StarUML vẽ (xuất SVG rồi chuyển sang PNG gấp ba), từ 06/12/2026 |
| `build_flowchart.py` | Nơi định nghĩa các bước, nhánh và vị trí (cột, hàng); chạy lại để cập nhật tệp `.mdj` |
| `render_flowchart.py` | Xem trước không cần StarUML. Script này ghi đè `flowchart/`, nên không chạy khi muốn giữ ảnh do StarUML vẽ |

Cập nhật:
1. Chạy `backend\.venv\Scripts\python.exe docs/uml/build_flowchart.py`.
2. Chạy `backend\.venv\Scripts\python.exe docs/uml/render_flowchart.py`.

Ảnh cho báo cáo: xuất SVG bằng StarUML theo quy trình ở mục kiến trúc (với `HYMA-Flowchart.mdj`), rồi chuyển sang PNG gấp ba. StarUML tự đặt nhãn của đường nối theo góc và khoảng cách so với đầu đường (EdgeParasiticView), không theo vị trí lưu trong tệp; `build_flowchart.py` tính hai giá trị đó (`label_polar` trong `build_usecase.py`) để nhãn Có/Không luôn nằm cạnh chỗ đường rời hình. StarUML viết chữ trong ô xử lý từ lề trên xuống với dòng cao 13 px và viết chữ của ô quyết định trong nửa giữa hình thoi, nên script tính kích thước ô theo đúng hai quy tắc đó và nới rộng ô khi dòng cuối chỉ còn một chữ. Nội dung các bước đối chiếu với code ngày 06/12/2026: LĐ02 lọc sản phẩm còn hàng và bộ lọc tùy chọn, LĐ03 có thêm Markov, TF-IDF và MMR (mặc định tắt), LĐ06 gửi email xác nhận trước khi commit đơn. Đối chiếu lại ngày 10/12/2026 sau khi chuyển sang hai vai trò (quản trị viên, khách hàng): LĐ01 và LĐ05 ghi rõ máy chủ chỉ ghi tương tác của tài khoản khách hàng; LĐ06 tạo đơn ở trạng thái “Chờ xác nhận”, có đặt các món đã chọn và dùng điểm thưởng (lỗi trả 409), thanh toán online là VietQR hoặc payOS; LĐ07 thêm nhánh tài khoản bị khóa hoặc chờ duyệt (HTTP 403); LĐ08 bỏ staff_user và quyền nhân viên, router /api/admin chỉ kiểm tra admin_user. Ảnh LĐ02–LĐ04 giữ nguyên vì nội dung không đổi.

## Sơ đồ kiến trúc

| Tệp | Nội dung |
| --- | --- |
| `HYMA-Architecture.mdj` | Dự án StarUML 7: KT01 sơ đồ thành phần (Hình 3.1) và KT02 sơ đồ triển khai (Hình 3.2) |
| `architecture/` | Ảnh PNG để chèn vào báo cáo, do chính StarUML vẽ (node hình hộp 3D, component, artifact, dependency nét đứt) |
| `build_architecture.py` | Nơi định nghĩa thành phần, node và vị trí (đặt tay để không đường nào cắt nhau); chạy lại để cập nhật tệp `.mdj` |
| `render_architecture.py` | Vẽ ảnh PNG trong `architecture/` từ chính tệp `.mdj`, không cần StarUML |

Cập nhật: chạy `backend\.venv\Scripts\python.exe docs/uml/build_architecture.py`, rồi `backend\.venv\Scripts\python.exe docs/uml/render_architecture.py`.

Từ 12/11/2026, hai ảnh trong `architecture/` (Hình 3.1, 3.2 của báo cáo) do **chính StarUML vẽ**, không phải `render_architecture.py`; script đó chỉ còn dùng để xem trước. Cách xuất lại:

1. Đóng hẳn StarUML (lệnh xuất tự thoát StarUML khi xong).
2. Xuất SVG: `"C:\Program Files\StarUML\StarUML.exe" image docs/uml/HYMA-Architecture.mdj -f svg -o "<thư mục>/<%= element.name.slice(0,4) %>.svg"`. Nếu chạy từ terminal của VS Code, xóa biến `ELECTRON_RUN_AS_NODE` trước, nếu không StarUML chạy như Node.js và báo `Cannot find module …\image`.
3. Đổi SVG sang PNG gấp 3 lần (StarUML chỉ xuất PNG ở 1x, in ra bị mờ), ví dụ mở SVG bằng Chrome và chụp với device scale factor 3.

KT01 (đối chiếu lại 10/12/2026, cập nhật 17/12/2026 theo cấu trúc thư mục mới): `main.py` khởi động luồng hủy đơn quá hạn và hai luồng nạp sẵn (mô hình gợi ý, CLIP; vẽ chung một khối) rồi chạy middleware; routes (`auth`, `pages`, `shop`, `admin`) dùng `current_user` / `admin_user` (không còn `staff_user`), chỉ khai báo endpoint rồi gọi services, không truy vấn models; services (`services/admin/ai.py`) khởi chạy luồng tác vụ AI; trợ lý mua sắm nằm trong services và gọi LLM qua dịch vụ bên ngoài. Có thêm mũi tên services → ai, vì trợ lý và dịch vụ tìm kiếm gọi `semantic_search` và `hybrid_recommender`. Hai đường services → ai và services → luồng tác vụ AI cắt đường routes → repositories (một đường đi phía trên hàng khối, một đường ngang khối luồng tác vụ AI); đây là chỗ duy nhất có đường cắt nhau. Dưới models là `core` (cấu hình, engine, lớp `Base` mà models kế thừa), nối PostgreSQL qua SQLAlchemy; mọi lớp khác cũng đọc cấu hình và phiên DB từ `core`, nhưng không vẽ để tránh rối. Hai phụ thuộc phụ services → repositories và ai → repositories (`serialize_product`, `active_products`) không vẽ để tránh thêm đường cắt. VietQR không nằm trong khối dịch vụ bên ngoài vì máy chủ chỉ tạo đường dẫn ảnh img.vietqr.io, còn trình duyệt mới tải ảnh. KT02: tiến trình Uvicorn chứa ứng dụng FastAPI, luồng tác vụ AI, luồng hủy đơn quá hạn và hai luồng nạp sẵn; điện thoại Android chạy ứng dụng `mobile/` (WebView) mở cùng máy chủ qua Wi-Fi (`start.ps1 -Lan`); dịch vụ bên ngoài gồm SMTP, Google/Facebook OAuth, payOS và LLM, nối qua HTTPS và SMTP.

Muốn sửa bố cục bằng tay: mở `HYMA-Architecture.mdj` trong StarUML, kéo chỉnh, lưu, rồi xuất như trên. Lưu ý chạy lại `build_architecture.py` sẽ ghi đè phần chỉnh tay.

## Sơ đồ quan hệ thực thể (ERD)

Tệp StarUML và ảnh ERD dưới đây được dựng lại ngày 10/12/2026 từ `app/models` (revision Alembic 0035): 50 bảng, 63 khóa ngoại. So với mốc trước có thêm ba bảng `mobile_oauth`, `vietqr_reconciliations`, `warranty_requests` và khóa ngoại `interactions.order_id → orders`. Xem thêm [quan hệ bổ sung ở revision 0031](../architecture/overview.md#41-quan-hệ-thay-đổi-ở-revision-0031).

| Tệp | Nội dung |
| --- | --- |
| `HYMA-ERD.mdj` | Dự án StarUML 7 có 50 bảng và 63 khóa ngoại theo metadata từ `app/models`. CSDL01 gồm 14 bảng chính của luồng mua sắm và gợi ý (Hình 3.3). CSDL03–08 chia toàn bộ lược đồ thành sáu nhóm; mỗi bảng thuộc đúng một nhóm và mỗi khóa ngoại được vẽ đúng một lần, ở nhóm của bảng con |
| `erd/` | Ảnh PNG của các sơ đồ ERD. `ERD-hyma-day-du-50-bang.png` ghép sáu nhóm CSDL03–08 thành một ảnh ERD đầy đủ, có tiêu đề nhóm, số bảng, số khóa ngoại và chú giải ký hiệu. Ảnh pgAdmin 48 bảng cũ đã bỏ vì thiếu ba bảng mới |
| `build_erd.py` | Đọc metadata SQLAlchemy để lấy bảng, khóa và tính số lượng ở hai đầu quan hệ. Script chọn các cột nghiệp vụ chính. Bố cục của từng sơ đồ được khai báo tay trong `DIAGRAMS`: bảng con đặt ở cột kề hoặc ngay trên/dưới bảng cha; script báo lỗi nếu không như vậy. Đường nối bắt đầu ở đúng dòng cột khóa ngoại, đi thẳng hoặc gấp một lần qua khe giữa hai cột, mỗi đường một làn riêng, thứ tự làn chọn để ít giao nhau nhất |
| `render_erd.py` | Vẽ ảnh PNG trong `erd/` từ chính tệp `.mdj`, không cần StarUML, rồi ghép ảnh ERD đầy đủ |
| `HYMA-ERD.pgerd` | Dự án ERD của pgAdmin 4 (ERD Tool, bản 9.x), sinh ngày 10/12/2026 bằng chức năng tạo ERD từ chính database `hyma`: 50 bảng, 63 khóa ngoại, đủ mọi cột và kiểu dữ liệu, bảng để nền trắng mặc định của pgAdmin. Mở trong pgAdmin bằng nút Load Project của ERD Tool. pgAdmin luôn vẽ bảng rộng 180 px nên kiểu dữ liệu xuống dòng. Bảng xếp sáu cột giống ảnh PNG bên dưới, vị trí theo chiều cao ở độ rộng 180 px để không bảng nào đè lên nhau |
| `erd/ERD-hyma-pgadmin-50-bang.png` | Ảnh ERD đầy đủ chụp từ khung vẽ của pgAdmin 4, chỉ có sơ đồ (không tiêu đề, không chú thích), bảng nền trắng. Để in A3 cho rõ, lúc chụp có thêm kiểu in gọn: ẩn thanh công cụ nhỏ trên đầu mỗi bảng và dòng tên schema `public` (cả 50 bảng đều thuộc `public`), chữ 13 px, dòng sít hơn, bảng rộng 312 px để kiểu dữ liệu nằm trên một dòng, đường nối dày 1,6 px. Bảng xếp sáu cột theo tỉ lệ A3 ngang; ảnh 7431 × 5334 px, ghi sẵn 489 dpi nên in ra đúng khổ A3 ngang, chữ in ra cao khoảng 5,7 pt. Đường nối do chính pgAdmin vẽ, không đường nào chạy xuyên qua bảng và đường của hai bảng cha khác nhau không chồng lên nhau |
| `erd/ERD-hyma-pgadmin-50-bang-A3.pdf` | Cùng ảnh trên, đặt giữa một trang PDF khổ A3 ngang (420 × 297 mm, lề 10 mm) để in thẳng; sơ đồ in ra khoảng 386 × 277 mm, không bị co giãn lại ảnh |

PK là khóa chính, FK là khóa ngoại, N cho phép giá trị rỗng, U là giá trị duy nhất. Nét liền biểu thị khóa ngoại thuộc khóa chính, như quan hệ giữa `products` và `product_embeddings`. Nét đứt biểu thị các quan hệ khác. Bảng của nhóm khác chỉ được vẽ làm ngữ cảnh, tô nền xám, không kèm khóa ngoại của chúng. Khi đổi schema, chạy `backend\.venv\Scripts\python.exe docs/uml/build_erd.py`, rồi `backend\.venv\Scripts\python.exe docs/uml/render_erd.py`.

Bản pgAdmin không vẽ bảng `alembic_version`. Alembic chỉ dùng bảng này để ghi số phiên bản migration, nên nó không thuộc mô hình dữ liệu và không nằm trong con số 50 bảng. Ngày 10/12/2026 đã đối chiếu: database `hyma` có đúng 50 bảng và 63 khóa ngoại như `app/models` (không tính `alembic_version`). Khi đổi schema thì cần tạo lại ERD trong pgAdmin; tệp `.pgerd` cũ không tự cập nhật.

## Danh sách sơ đồ tuần tự

### 00 Hệ thống

- **00 Tổng quan luồng toàn hệ thống**: 10 đối tượng, 18 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, Bộ gợi ý Hybrid, Bộ mã hóa CLIP, Dịch vụ thương mại, CSDL PostgreSQL, Kho embedding .npz, Dịch vụ email (SMTP))
- **01 Khởi động máy chủ**: 8 đối tượng, 16 thông điệp (Quản trị viên, FastAPI (routes), Alembic migrations, CSDL PostgreSQL, Tác vụ nền, Bộ gợi ý Hybrid, Bộ mã hóa CLIP, Kho embedding .npz)
- **02 Mở trang và màn che chuyển trang**: 4 đối tượng, 16 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), WebGL (three.js))

### 01 Tài khoản

- **10 Đăng ký và xác nhận email**: 6 đối tượng, 22 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL, Dịch vụ email (SMTP))
- **11 Đăng nhập**: 5 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL)
- **12 Đăng nhập bằng Google hoặc Facebook**: 6 đối tượng, 15 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, Google / Facebook OAuth, CSDL PostgreSQL)
- **13 Quên và đặt lại mật khẩu**: 6 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL, Dịch vụ email (SMTP))
- **14 Đổi mật khẩu khi đã đăng nhập**: 5 đối tượng, 11 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL)
- **15 Đổi email đăng nhập**: 6 đối tượng, 16 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ xác thực, CSDL PostgreSQL, Dịch vụ email (SMTP))
- **16 Quản lý thiết bị đăng nhập**: 4 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)

### 02 Mua sắm

- **20 Duyệt danh mục và lọc**: 4 đối tượng, 9 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **21 Xem chi tiết sản phẩm**: 5 đối tượng, 16 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)
- **22 Yêu thích**: 4 đối tượng, 7 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **23 Giỏ hàng**: 4 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **24 Đánh giá kèm ảnh**: 4 đối tượng, 10 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **25 So sánh sản phẩm**: 4 đối tượng, 10 thông điệp (Khách vãng lai, Giao diện React, Trình duyệt (localStorage), FastAPI (routes))
- **26 Thông báo giảm giá và có hàng lại**: 7 đối tượng, 13 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Dịch vụ email (SMTP), Khách hàng)
- **27 Gửi liên hệ tới cửa hàng**: 6 đối tượng, 10 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Dịch vụ email (SMTP))

### 03 Thanh toán và đơn hàng

- **30 Đặt hàng COD với mã giảm giá và điểm thưởng**: 7 đối tượng, 27 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, Dịch vụ điểm thưởng, CSDL PostgreSQL, Dịch vụ email (SMTP))
- **31 Thanh toán chuyển khoản VietQR**: 7 đối tượng, 19 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, Ngân hàng (VietQR), Quản trị viên)
- **32 Thanh toán payOS**: 6 đối tượng, 22 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, CSDL PostgreSQL, payOS)
- **33 Theo dõi và hủy đơn**: 7 đối tượng, 14 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ thương mại, Dịch vụ điểm thưởng, CSDL PostgreSQL, payOS)
- **34 Yêu cầu đổi trả và hoàn tiền**: 7 đối tượng, 19 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ đổi trả, Dịch vụ điểm thưởng, CSDL PostgreSQL, Quản trị viên)
- **35 Yêu cầu bảo hành**: 6 đối tượng, 13 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ bảo hành, CSDL PostgreSQL, Quản trị viên)

### 04 AI gợi ý

- **40 Gợi ý Dành riêng cho bạn (Hybrid, A/B)**: 8 đối tượng, 16 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Dịch vụ A/B, Bộ gợi ý Hybrid, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL PostgreSQL)
- **41 Gợi ý theo phiên Vì bạn vừa xem**: 7 đối tượng, 12 thông điệp (Khách vãng lai, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz, CSDL PostgreSQL)
- **42 Tìm bằng câu mô tả**: 6 đối tượng, 12 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), Tìm kiếm ngữ nghĩa, Bộ mã hóa CLIP, Kho embedding .npz)
- **43 Tìm bằng ảnh**: 5 đối tượng, 12 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), Bộ mã hóa CLIP, Kho embedding .npz)
- **44 Hoàn thiện bộ phối**: 6 đối tượng, 12 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, Kho embedding .npz, CSDL PostgreSQL)
- **45 Ghi lượt hiển thị và lượt nhấp**: 6 đối tượng, 9 thông điệp (Khách vãng lai, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Dịch vụ A/B, CSDL PostgreSQL)
- **46 Không quan tâm và hoàn tác**: 5 đối tượng, 15 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)
- **47 Chọn sở thích khi chưa có lịch sử**: 6 đối tượng, 12 thông điệp (Khách vãng lai, Giao diện React, Trình duyệt (localStorage), FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL)
- **48 Hỏi trợ lý mua sắm**: 6 đối tượng, 16 thông điệp (Khách vãng lai, Giao diện React, FastAPI (routes), Dịch vụ trợ lý, CSDL PostgreSQL, Dịch vụ LLM (NVIDIA))

### 05 Quản trị

- **50 Quản lý sản phẩm**: 5 đối tượng, 21 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ kho, CSDL PostgreSQL)
- **51 Cập nhật trạng thái đơn**: 7 đối tượng, 12 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ thương mại, Dịch vụ điểm thưởng, CSDL PostgreSQL, Dịch vụ email (SMTP))
- **52 Tạo đặc trưng CLIP**: 7 đối tượng, 14 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, Bộ mã hóa CLIP, Kho embedding .npz, CSDL PostgreSQL)
- **53 Đánh giá mô hình ngoại tuyến**: 8 đối tượng, 20 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, Đánh giá mô hình, Mô hình hành vi (CF/ALS/EASE/RP3β), Kho embedding .npz, CSDL PostgreSQL)
- **54 Thí nghiệm A/B và chỉ số trực tuyến**: 5 đối tượng, 12 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ A/B, CSDL PostgreSQL)
- **55 Cấu hình mô hình**: 5 đối tượng, 6 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Bộ gợi ý Hybrid)
- **56 Thống kê và xuất báo cáo Excel**: 6 đối tượng, 16 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Thống kê, Bộ ghi Excel, CSDL PostgreSQL)
- **57 Quản lý mã giảm giá**: 4 đối tượng, 6 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **58 Thí nghiệm dữ liệu thật Amazon Fashion**: 6 đối tượng, 12 thông điệp (Quản trị viên, Script thí nghiệm, Dữ liệu Amazon Fashion, Bộ mã hóa CLIP, Mô hình hành vi (CF/ALS/EASE/RP3β), Đánh giá mô hình)
- **59 Nhập sản phẩm từ CSV**: 4 đối tượng, 12 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL)
- **60 Phương pháp và bằng chứng**: 6 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Bộ gợi ý Hybrid, CSDL PostgreSQL, Kho embedding .npz)
- **61 Nhật ký và hoàn tác cấu hình**: 5 đối tượng, 11 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Bộ gợi ý Hybrid)
- **62 Khóa và mở khóa tài khoản**: 5 đối tượng, 15 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Khách hàng)
- **63 Kiểm duyệt đánh giá**: 5 đối tượng, 16 thông điệp (Khách hàng, Giao diện React, FastAPI (routes), CSDL PostgreSQL, Quản trị viên)
- **64 Nhập, xuất kho và kiểm kê**: 6 đối tượng, 25 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Dịch vụ kho, Dịch vụ thương mại, CSDL PostgreSQL)
- **65 Xuất ma trận CF cosine**: 7 đối tượng, 10 thông điệp (Quản trị viên, Giao diện React, FastAPI (routes), Tác vụ nền, Mô hình hành vi (CF/ALS/EASE/RP3β), CSDL PostgreSQL, Kho embedding .npz)
