---
title: Trợ lý mua sắm (chatbot) trên cửa hàng
status: done
created: 2026-12-02
owner: chủ dự án ("trang web thiết kế thêm chatbot đc không")
related: [2026-12-01-unslop-polish.md]
---

# Trợ lý mua sắm (chatbot)

## 1. Business objective
Khách hỏi bằng tiếng Việt ngay trên trang và nhận câu trả lời có căn cứ:
- tìm sản phẩm ("đầm đi tiệc dưới 1 triệu");
- hỏi chính sách (giao hàng, đổi trả, thanh toán, kích thước);
- xin gợi ý cho riêng mình;
- xem tình trạng đơn hàng gần nhất.

Đối với luận văn: thêm một kênh dùng lại các phần đã có (tìm kiếm, CLIP, Hybrid) mà vẫn giải thích được.

Hai giai đoạn (chủ dự án chọn 02/12/2026: "Cả hai, làm cục bộ trước"):
- **Giai đoạn 1 (kế hoạch này):** trợ lý chạy cục bộ dựa trên luật và dữ liệu của website. Không dùng dịch vụ ngoài, không tốn phí.
- **Giai đoạn 2 (kế hoạch riêng, chỉ khi có API key):** lớp mô hình ngôn ngữ (Claude API) gọi đúng các hàm của giai đoạn 1 làm công cụ. Thiếu key hoặc lỗi thì tự quay về giai đoạn 1.

## 2. Problem statement
Hiện khách chỉ có các kênh tĩnh sau:
- ô tìm kiếm (`components/Layout.tsx`, `SearchDiscovery.tsx`);
- 4 câu hỏi thường gặp ở trang Liên hệ (`pages/Contact.tsx:57`);
- các trang chính sách (`/api/info/{slug}`, `app/routes/api.py:664`);
- trang Liên hệ.

Chưa có nơi hỏi đáp tự do. Câu hỏi kết hợp nhiều điều kiện (loại, màu, giá, dịp) phải tự lọc bằng tay ở trang danh mục.

## 3. User stories
- Là khách, tôi muốn gõ "áo khoác màu be dưới 1,5 triệu" để thấy ngay vài thiết kế phù hợp, kèm link xem tất cả.
- Là khách, tôi muốn hỏi "đổi trả thế nào", "phí ship bao nhiêu", "chọn size ra sao" để nhận câu trả lời ngắn và link trang chính sách.
- Là khách đã đăng nhập, tôi muốn hỏi "đơn của tôi tới đâu rồi" để thấy trạng thái đơn gần nhất của chính tôi.
- Là khách, tôi muốn bấm "Gợi ý cho tôi" để nhận gợi ý cá nhân hóa, có ghi rõ lý do.
- Là khách, khi trợ lý không hiểu, tôi muốn được chỉ đường tới trang Liên hệ, thay vì nhận câu trả lời bịa.

## 4. Acceptance criteria
- [ ] Given trang cửa hàng bất kỳ (trừ thanh toán và quản trị), When bấm nút chat ở góc, Then mở khung hội thoại có lời chào và 4–6 câu hỏi gợi ý dạng chip.
- [ ] Given "đầm dưới 1 triệu", Then trả về tối đa 4 thẻ sản phẩm đang bán, giá ≤ 1.000.000đ, nhóm đầm, kèm link `/san-pham?...` với cùng bộ lọc.
- [ ] Given "đổi trả" / "giao hàng" / "thanh toán" / "kích thước", Then trả lời ngắn lấy từ nội dung `/api/info/{slug}` hiện có, kèm link trang đó.
- [ ] Given khách chưa đăng nhập hỏi về đơn hàng, Then đề nghị đăng nhập và không lộ dữ liệu nào.
- [ ] Given khách đã đăng nhập, Then chỉ thấy đơn của chính mình (lấy user từ session, không nhận id từ client).
- [ ] Given câu không nhận ra ý định và không tìm được sản phẩm, Then nói rõ là chưa hiểu, gợi ý cách hỏi và link Liên hệ.
- [ ] Given gửi quá nhanh, Then bị giới hạn tần suất như tìm kiếm AI (`ai_throttle`) với thông báo tiếng Việt.
- [ ] Gõ tiếng Việt có dấu hoặc không dấu đều hiểu ("dam" ≈ "đầm").
- [ ] Khung chat dùng được bằng bàn phím (Tab, Enter, Esc đóng), có `aria-live` cho tin nhắn mới, đạt tương phản AA, đúng ở 390px và 1440px, sáng và tối.

## 5. Functional requirements
- FR1 Nhận ý định bằng luật trên chuỗi đã bỏ dấu (dùng lại `app/services/search.py`). Các ý định:
  - chào hỏi;
  - tìm sản phẩm;
  - gợi ý cá nhân;
  - kích thước;
  - giao hàng / đổi trả;
  - thanh toán;
  - quyền riêng tư;
  - đơn hàng;
  - liên hệ / gặp người thật;
  - không hiểu.
- FR2 Tách điều kiện từ câu hỏi:
  - nhóm hoặc danh mục (từ tên danh mục thật);
  - màu (từ danh sách màu thật trong catalog);
  - giới tính, phong cách, mùa;
  - khoảng giá: "dưới 1 triệu", "500k", "từ 300 đến 800 nghìn".
- FR3 Tìm sản phẩm bằng đúng truy vấn của `/api/products` (tách phần lọc ra service dùng chung, không chép code). Nếu không có kết quả và CLIP sẵn sàng, thử tìm theo nghĩa như `/search/semantic`; ghi rõ nguồn kết quả.
- FR4 Gợi ý cá nhân: gọi lại logic Hybrid hoặc phiên hiện có, kèm `reason` sẵn có. Khách chưa có lịch sử nhận danh sách phổ biến, ghi "chưa cá nhân hóa".
- FR5 Chính sách: trích đoạn từ nội dung `/api/info/{slug}`. Không viết thêm chính sách mới.
- FR6 Đơn hàng: tối đa 3 đơn gần nhất của user trong session, gồm mã, trạng thái, tổng tiền và link `/don-hang`. Ghi rõ "đơn mô phỏng" như trang Đơn hàng.
- FR7 Không lưu nội dung chat vào DB. Lịch sử chỉ nằm trong `sessionStorage` của trình duyệt, mất khi đóng tab.
- FR8 Giao diện:
  - Nút tròn nổi ở góc phải dưới, đặt sao cho không đè nút "lên đầu trang"; khung chat khoảng 380×560px trên máy tính, toàn màn hình trên điện thoại.
  - Tin nhắn và chip câu hỏi nhanh; thẻ sản phẩm nhỏ gồm ảnh, tên, giá, link; trạng thái "đang trả lời…".
  - Không hiện ở `/thanh-toan` và `/quan-tri`.

## 6. Non-functional requirements
- Bảo mật:
  - Endpoint mới đi qua middleware CSRF same-origin; validate bằng Pydantic (`message` 1–500 ký tự); `optional_user`; `ai_throttle`.
  - Không nhận `user_id` từ client. Không trả HTML; React tự escape.
- Hiệu năng: trả lời dưới 300ms khi không dùng CLIP. CLIP chỉ dùng embedding đã có, không chạy encoder ảnh trong request.
- Giao diện: tiếng Việt, responsive 320–1920px, `prefers-reduced-motion`, cỡ chữ ≥ 12px, cùng hệ màu và font JetBrains Mono của website.
- Trung thực:
  - Trợ lý tự giới thiệu là "trợ lý tự động của HỲ.MA". Giai đoạn 1 không gọi là AI tạo sinh.
  - Không bịa tồn kho, giá hay chính sách; mọi số liệu lấy từ DB.

## 7. Architecture impact
- `routes/api.py`: thêm 1 route mỏng.
- `services/assistant.py` (mới): ý định, tách điều kiện, soạn câu trả lời.
- Tách phần lọc sản phẩm của `/api/products` thành hàm trong `repositories/` hoặc `services/` để dùng chung, theo quy tắc "logic dùng ≥ 2 nơi".
- Không import ngược từ routes. Không đổi models.
- Frontend: component mới gắn trong `Layout.tsx`.

## 8. Data flow
```text
Assistant.tsx --POST /api/assistant {message, viewed[]}--> routes/api.py (optional_user, ai_throttle)
  → services/assistant.py: plain() → ý định + điều kiện
      → tìm sản phẩm: bộ lọc dùng chung với /api/products (→ CLIP theo nghĩa nếu cần)
      → gợi ý: ai/hybrid_recommender (logic hiện có)
      → chính sách: nội dung /api/info hiện có
      → đơn hàng: Order của user trong session
  ← {reply, products[], links[], chips[], intent, source:'rules'}
```

## 9. API / database changes
| Loại | Chi tiết | Tương thích ngược |
| --- | --- | --- |
| Endpoint mới | `POST /api/assistant`, body `{message: str(1–500), viewed?: int[≤10]}` → 200 `{reply: str, products: Product[≤4], links: {label, href}[], chips: str[], intent: str, source: 'rules'}`; 422 khi input sai; 429 khi quá nhanh | Có, chỉ thêm |
| Bảng/cột | Không có | — |

## 10. Affected files and modules
| File | Tạo/Sửa | Lý do |
| --- | --- | --- |
| `app/services/assistant.py` | Tạo | Ý định, điều kiện, soạn trả lời |
| `app/routes/api.py` | Sửa | Route `POST /api/assistant`; tách phần lọc sản phẩm ra hàm dùng chung |
| `app/schemas/__init__.py` | Sửa | `AssistantIn` |
| `frontend/src/components/Assistant.tsx` | Tạo | Nút nổi và khung chat |
| `frontend/src/components/Layout.tsx` | Sửa | Gắn trợ lý (trừ thanh toán và quản trị) |
| `frontend/src/types.ts` | Sửa | Kiểu `AssistantReply` |
| `app/static/css/editorial.css` | Sửa | Giao diện khung chat |
| `tests/test_assistant.py` | Tạo | Test ý định, giá, quyền, giới hạn tần suất |
| `docs/architecture/overview.md`, `README.md` | Sửa | Mô tả endpoint và tính năng |

## 11. Implementation steps
1. Tách bộ lọc sản phẩm của `/api/products` thành hàm dùng chung. Kiểm chứng: pytest hiện có vẫn qua.
2. `services/assistant.py`: chuẩn hóa chuỗi, nhận ý định, tách giá, màu, danh mục. Kiểm chứng: test đơn vị với khoảng 30 câu mẫu có dấu và không dấu.
3. Route `POST /api/assistant` cùng schema và throttle. Kiểm chứng: test 200 / 422 / 429, CSRF cross-site bị chặn, chưa đăng nhập không thấy đơn.
4. `Assistant.tsx` và CSS. Kiểm chứng: typecheck, lint, vitest, build; chụp trên server thử 8012 ở 1440 / 390px, sáng / tối; thử bàn phím.
5. Docs: README, `overview.md`. Báo cáo kèm số test.

## 12. Testing strategy
- pytest `tests/test_assistant.py`:
  - ý định và tách điều kiện;
  - tìm sản phẩm khớp bộ lọc của `/api/products`;
  - đơn hàng chỉ của user hiện tại;
  - 422 / 429;
  - không lưu gì vào DB.
- vitest: hàm hiển thị tin nhắn, nếu có logic thuần.
- Trình duyệt: server thử 8012 (đăng nhập tài khoản seed), không đụng DB `hyma`.

## 13. Risks and dependencies
| Rủi ro | Ảnh hưởng | Giảm thiểu |
| --- | --- | --- |
| Luật hiểu sai câu hỏi tự do | Trả lời lạc đề | Luôn kèm link "xem tất cả" theo bộ lọc đã hiểu, chip để sửa nhanh; không hiểu thì nói thẳng |
| Trùng nội dung câu hỏi thường gặp giữa `Contact.tsx` và backend | Hai nơi lệch nhau | Trợ lý trích từ `/api/info/{slug}` và link tới trang Liên hệ, không chép 4 câu trả lời |
| Nút nổi đè nút "lên đầu trang" hoặc nút "Hỗ trợ" | Khó bấm | Xếp chồng theo chiều dọc; kiểm tra ở 390px |
| Giai đoạn 2 gửi nội dung chat ra ngoài | Quyền riêng tư, chi phí | Kế hoạch riêng; chỉ bật khi có key; ghi rõ trên khung chat |

## 14. Definition of Done
- [ ] Acceptance criteria đạt
- [ ] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [ ] typecheck / lint / vitest / build sạch; chụp kiểm tra 1440 và 390px
- [ ] Docs/README cập nhật
- [ ] Review (`/change-review`) không còn mục Nghiêm trọng

## Giai đoạn 2 (chỉ ghi hướng, cần kế hoạch và duyệt riêng)
Đã làm theo plan riêng [2026-12-05-assistant-claude-api.md](2026-12-05-assistant-claude-api.md) (05/12/2026).
- Lớp mô hình ngôn ngữ gọi các hàm của giai đoạn 1 làm công cụ (tìm sản phẩm, chính sách, gợi ý, đơn hàng), nên số liệu vẫn lấy từ DB.
- Thêm thư viện `anthropic` vào `requirements.txt`: cần đồng ý vì là dependency mới.
- Cấu hình `ANTHROPIC_API_KEY`, `ASSISTANT_MODEL` trong `Settings` và `.env.example`; chủ dự án tự điền `.env`.
- Thiếu key hoặc lỗi thì quay về giai đoạn 1 (`source: 'rules'`). Khung chat ghi rõ khi câu trả lời do mô hình ngôn ngữ soạn.
- Khi triển khai sẽ tra tài liệu Claude API hiện hành để chọn model và cách gọi công cụ.

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 2026-12-02 | Làm cả hai hướng, cục bộ trước; Claude API là giai đoạn 2, chỉ bật khi có API key | Chủ dự án |
| 2026-12-02 | Duyệt giai đoạn 1 ("làm Giai đoạn 1") | Chủ dự án |

## Progress log
- 2026-12-02: Tạo bản nháp, chờ duyệt.
- 2026-12-02: Chủ dự án duyệt giai đoạn 1; bắt đầu triển khai.
- 2026-12-02: Xong giai đoạn 1.

## Kết quả giai đoạn 1 (02/12/2026)

**Backend**
- `app/services/assistant.py`:
  - Nhận ý định bằng luật trên chuỗi đã bỏ dấu.
  - `price_text` / `price_range` đọc "dưới 1 triệu", "300k–800k", "1tr5", "990.000đ", "khoảng 500k".
  - Loại, màu, đối tượng, phong cách đọc bằng `ai/semantic_search.interpret` (dùng lại bảng từ vựng có sẵn, không viết bảng thứ hai).
  - Tìm sản phẩm:
    - giữ đủ điều kiện; nếu không có thì nới về đúng loại đồ và nói rõ đã nới;
    - món có đúng chữ khách gõ trong tên lên trước (có dấu thì so có dấu);
    - không ra gì mà catalog có embedding thì tìm theo nghĩa bằng CLIP.
  - Chính sách trích từ `INFO_PAGES`.
  - Đơn hàng: tối đa 3 đơn của user trong session, có ghi "mô phỏng".
  - Gợi ý: `recommend(..., log=False)` hoặc `session_recommend` cho khách theo danh sách vừa xem.
  - Không hiểu thì nói thẳng và dẫn sang trang Liên hệ.
- `app/services/help_content.py`: nội dung `/api/info/{slug}` chuyển ra đây, dùng chung cho route và trợ lý. Route không đổi kết quả.
- `POST /api/assistant` (`schemas.AssistantIn`, `optional_user`, `assistant_throttle` riêng). Không ghi gì vào DB.

**Frontend**
- `components/Assistant.tsx`:
  - Nút "Hỏi trợ lý" ở góc phải dưới (chỉ icon trên điện thoại).
  - Khung chat 380px; toàn màn hình trên điện thoại.
  - Chip câu hỏi nhanh; thẻ sản phẩm có ảnh, giá, lý do gợi ý; link dạng nút viền.
  - "Bắt đầu lại"; Esc đóng; `aria-live` cho tin nhắn mới.
  - Lịch sử chỉ lưu trong `sessionStorage`.
- Gắn trong `Layout.tsx`, trừ `/thanh-toan` và trang quản trị. Nút "lên đầu trang" dời lên trên nút trợ lý.
- Icon `chat`, `send`; kiểu `AssistantReply`; CSS ở cuối `editorial.css`. Nút × của trợ lý dùng chung hiệu ứng × của website.

**Kiểm tra**
- `tests/test_assistant.py` (35 test):
  - khoảng giá, ý định có / không dấu;
  - tìm sản phẩm giữ điều kiện, theo tên;
  - chính sách trích đúng trang;
  - đơn hàng cần đăng nhập và chỉ của chính mình;
  - không hiểu thì dẫn sang Liên hệ;
  - gợi ý không ghi DB;
  - 422, chặn cross-site 403, giới hạn tần suất 429;
  - thứ tự theo chữ của khách.
- Toàn bộ: pytest 208 passed / 5 skipped; ruff sạch; typecheck, lint, build sạch; vitest 44/44.
- Trình duyệt, server thử 8012: 1440px sáng / tối và 390px tối; 5 câu hỏi mẫu trả lời đúng.
- Trên 8010 (dữ liệu thật, trợ lý không ghi gì): mỗi câu trả lời 0,04–0,2 giây; gợi ý khoảng 1,5 giây.
- Đã khởi động lại 8010.

**Giới hạn đã biết**
- Gõ không dấu "dam" vẫn có thể lẫn "đậm" (nâu đậm) vì hai chữ giống nhau khi bỏ dấu; gõ có dấu thì đúng.
- Ý định nhận bằng luật nên câu quá tự do có thể rơi vào "chưa hiểu". Khi đó trợ lý nói thẳng và dẫn sang Liên hệ.
