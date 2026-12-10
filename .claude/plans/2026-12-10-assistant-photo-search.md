---
title: Gửi ảnh trong trợ lý mua sắm để tìm sản phẩm giống ảnh
status: done
created: 2026-12-10
owner: chủ dự án
related: [2026-12-02-shop-assistant-chatbot.md, 2026-11-11-diversity-and-image-filters.md]
---

# Gửi ảnh trong trợ lý mua sắm

## 1. Business objective
Chủ dự án (10/12/2026) hỏi "phần chat bot có thể gửi đc hình ảnh ko", rồi đồng ý cho viết plan.
Mục tiêu: khách gửi ảnh một món đồ ngay trong khung trợ lý và nhận lại thẻ các sản phẩm HỲ.MA giống ảnh,
không phải rời cuộc trò chuyện để vào trang "Tìm bằng ảnh".

## 2. Hiện trạng (đã đọc code 10/12/2026)
- Trợ lý chỉ nhận chữ: `AssistantIn.message` dài 1–500 ký tự (`app/schemas/__init__.py:379`), gửi `POST /api/assistant`.
- Trợ lý đã trả lời được bằng thẻ sản phẩm có ảnh (`products` trong tin của bot, `.assistant-products` trong `Assistant.tsx`).
- Tìm bằng ảnh đã có: `POST /api/recommendations/image-search` (`app/routes/api.py:899`), CLIP, trả 12 sản phẩm.
  - Bắt buộc đăng nhập (`current_user`) và có giới hạn tần suất (`ai_throttle`).
  - Ảnh được kiểm tra rồi đọc lại bằng `read_image`, chỉ nhận JPG/PNG/WebP, tối đa 5 MB và 25 MP.
  - Ảnh nhỏ hơn 224 px thì kèm lời nhắc trong `notes`. Thiếu embedding thì trả 503 kèm thông báo.
- Trang `/tim-bang-anh` (`pages/ImageSearch.tsx`) kiểm tra ảnh ở trình duyệt bằng hàm `invalid()` cục bộ và gọi `requireLogin()` trước khi gửi.

## 3. User stories
- Là khách đã đăng nhập, tôi muốn bấm nút ảnh trong khung trợ lý, chọn hoặc chụp ảnh, để xem ngay các mẫu giống ảnh đó.
- Là khách chưa đăng nhập, khi bấm nút ảnh tôi được mời đăng nhập, giống trang Tìm bằng ảnh.

## 4. Acceptance criteria
1. Ô nhập của trợ lý có thêm nút biểu tượng máy ảnh (`camera`) với nhãn "Gửi ảnh để tìm mẫu giống".
   - Trên máy tính: nút mở hộp chọn tệp JPG, PNG hoặc WebP.
   - Trên điện thoại: hộp chọn của hệ điều hành cho chọn giữa chụp ảnh và thư viện.
2. Khách chưa đăng nhập bấm nút thì hiện luồng đăng nhập có sẵn (`requireLogin()`); không mở hộp chọn tệp.
3. Ảnh sai định dạng hoặc nặng quá 5 MB bị chặn ở trình duyệt và có toast lỗi, dùng chung câu chữ với trang Tìm bằng ảnh.
4. Ảnh hợp lệ:
   - hiện thành tin của khách: một ảnh nhỏ (tối đa khoảng 160 px) kèm dòng "Tìm mẫu giống ảnh này";
   - bot hiện dấu "đang trả lời" như tin chữ;
   - sau đó bot trả lời "Mình tìm được N mẫu giống ảnh của bạn" kèm tối đa 6 thẻ sản phẩm, cùng kiểu thẻ hiện có;
   - có liên kết "Mở trang Tìm bằng ảnh" để lọc thêm.
5. Không có kết quả, CLIP chưa sẵn sàng (503) hoặc ảnh lỗi (422): bot trả lời bằng đúng thông báo của server. Không có thẻ giả, không bịa kết quả.
   - Ảnh nhỏ: lời nhắc trong `notes` hiện dưới câu trả lời.
6. Lúc đang tìm, nút ảnh và nút gửi bị khóa, không gửi chồng được.
7. Lịch sử chat lưu trong `sessionStorage` không lưu ảnh (tránh đầy bộ nhớ).
   - Tải lại trang thì tin của khách hiện chữ "Ảnh đã gửi"; thẻ sản phẩm của bot vẫn còn.
   - Ảnh xem trước giải phóng (`URL.revokeObjectURL`) khi xóa cuộc trò chuyện hoặc đóng trang.
8. Lượt tìm bằng ảnh trong chat **không** gửi vào mô hình ngôn ngữ, cũng không lưu vào cuộc trò chuyện trên server. Chỉ dùng CLIP như trang Tìm bằng ảnh.
9. Bàn phím: tới được nút ảnh bằng Tab; nút có `aria-label`; thẻ kết quả được đọc như thẻ sản phẩm hiện có.
10. Giao diện tối và điện thoại 390 px: nút ảnh không làm hẹp ô nhập quá mức (ô nhập còn ít nhất 60% bề rộng), chữ đạt tương phản AA.

## 5. Functional requirements
- Gọi lại `POST /api/recommendations/image-search` (multipart, trường `file`, không kèm bộ lọc), lấy 6 sản phẩm đầu trong `items`.
- Chuyển hàm kiểm tra ảnh `invalid()`, `TYPES` và `MAX_MB` từ `ImageSearch.tsx` sang một chỗ dùng chung (ví dụ `format.ts` hoặc tệp nhỏ mới), để trợ lý và trang Tìm bằng ảnh dùng cùng một bản.
- Tin của khách thêm trường tùy chọn `photo?: string` (object URL, chỉ trong bộ nhớ); khi lưu `sessionStorage` thì bỏ trường này.

## 6. Non-functional requirements
- Không thêm thư viện, không đổi API, không đổi database.
- Không nới kiểm tra bảo mật: endpoint vẫn bắt đăng nhập, vẫn giới hạn tần suất, ảnh vẫn qua `read_image`.
- Câu chữ tiếng Việt; cỡ chữ ≥ 11 px; màu theo bảng màu hiện có (mực `--hy-accent`, không thêm màu mới).

## 7. Architecture impact
| Tệp | Thay đổi |
| --- | --- |
| `frontend/src/components/Assistant.tsx` | nút ảnh, input file ẩn, hàm `sendPhoto`, hiển thị ảnh trong tin của khách, bỏ ảnh khi lưu lịch sử |
| `frontend/src/pages/ImageSearch.tsx` | dùng hàm kiểm tra ảnh dùng chung (không đổi hành vi) |
| tệp dùng chung (format.ts hoặc mới) | `invalid`, `TYPES`, `MAX_MB` |
| `app/static/css/editorial.css` | kiểu nút ảnh và ảnh nhỏ trong tin (nối cuối tệp, `:root` × N như các khối khác) |
| `app/static/css/android-ui.css` | thêm nút ảnh vào bộ chọn ô nhập của trợ lý nếu cần |
| `docs/design/ui-guidelines.md`, `README.md` | mô tả nút ảnh trong trợ lý |
| `app/static/dist` | build lại |

Không đụng: `app/routes/*`, `app/services/assistant_*`, `app/schemas`, database.

## 8. Thứ tự làm
1. Tách hàm kiểm tra ảnh dùng chung, cho `ImageSearch.tsx` dùng, chạy Vitest để chắc trang cũ không đổi.
2. Thêm nút ảnh và luồng gửi trong `Assistant.tsx`, thêm CSS.
3. Test, build, chụp kiểm tra, cập nhật docs, báo lại.

## 9. API / database changes
Không có.

## 10. Test plan
- Vitest (tệp mới `assistantPhoto.test.tsx`, giả lập `api` như `assistantHide.test.tsx`):
  - khách chưa đăng nhập: bấm nút ảnh thì gọi `requireLogin`, không gọi API;
  - ảnh sai định dạng hoặc quá 5 MB: hiện toast lỗi, không gọi API;
  - ảnh hợp lệ: gọi `/recommendations/image-search` với `FormData` có `file`; hiện tin ảnh của khách và tối đa 6 thẻ;
  - API trả 503: bot hiện đúng thông báo lỗi, không có thẻ;
  - lịch sử lưu `sessionStorage` không chứa `blob:`.
- Chạy lại toàn bộ Vitest (`--maxWorkers=2`), `npm run typecheck`, `npm run lint`, `npm run build`.
- pytest: không đổi Python nên không có test mới; vẫn chạy `pytest -q` để báo số.
- Playwright (server :8010, chỉ đọc, chỉ gọi tìm bằng ảnh, không ghi dữ liệu): 1440 px và 390 px, sáng và tối;
  gửi một ảnh mẫu có sẵn trong `app/static/images` rồi chụp khung chat để xem.

## 11. Rủi ro
- Tìm bằng ảnh nạp CLIP lần đầu mất vài giây. Dấu "đang trả lời" phải hiện suốt lúc chờ, không để khách tưởng bị treo.
- `ai_throttle` có thể chặn khi gửi nhiều ảnh liên tục. Khi đó bot hiện thông báo 429 của server.
- Trên app Android (Capacitor), chọn ảnh dùng hộp chọn tệp của WebView; cần thử trên máy thật, nếu không thử được thì ghi "chưa kiểm tra trên app".

## Quyết định (10/12/2026)
Chủ dự án duyệt plan ("ừ duyệt, làm đi") với hai đề xuất: Q1 **mời đăng nhập** (không đổi quyền endpoint), Q2 **6 thẻ**.

## Kết quả (10/12/2026)
- Mã: `frontend/src/photo.ts` (kiểm tra ảnh dùng chung, `ImageSearch.tsx` dùng lại), `components/Assistant.tsx` (nút ảnh, `sendPhoto`), CSS cuối `editorial.css`. Không đổi Python, API, database.
- Vitest 148/148 (thêm `assistantPhoto.test.tsx`, 4 test); typecheck, oxlint sạch; build; pytest 399 passed, 17 skipped.
- Playwright trên server :8010 với CLIP thật: 1440 px sáng, 390 px sáng và tối; gửi `journal-colour.jpg` ra 6 thẻ; tải lại trang thì tin hiện "Ảnh đã gửi", không còn ảnh. Ô nhập còn 80% (máy tính) và 69% (điện thoại) bề rộng khung.
- Chưa kiểm tra trên app Android (Capacitor) máy thật.

## Câu hỏi cho chủ dự án (đã trả lời)
- Q1. Khách chưa đăng nhập: **mời đăng nhập** (đề xuất, giống trang Tìm bằng ảnh, không đổi bảo mật) hay mở tìm bằng ảnh cho cả khách vãng lai (phải đổi quyền của endpoint, cần plan riêng)?
- Q2. Số thẻ trong câu trả lời: **6** (đề xuất, vừa khung chat) hay đủ 12?
