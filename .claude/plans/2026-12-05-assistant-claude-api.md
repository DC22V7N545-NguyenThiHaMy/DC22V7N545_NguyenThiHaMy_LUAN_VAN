---
title: Trợ lý mua sắm giai đoạn 2 (Claude API)
status: done
created: 2026-12-05
owner: chủ dự án
related: [2026-12-02-shop-assistant-chatbot.md]
---

# Trợ lý mua sắm giai đoạn 2 (Claude API)

## 1. Business objective
Trợ lý hiểu câu hỏi tự do hơn luật của giai đoạn 1, mà số liệu (giá, tồn kho, đơn hàng, chính sách) vẫn lấy từ database của shop.

## 2. Problem statement
Giai đoạn 1 (`app/services/assistant.py`, `POST /api/assistant`) đọc ý định bằng cụm từ cố định; câu hỏi lạ nhận "Mình chưa hiểu câu này". Plan `2026-12-02-shop-assistant-chatbot.md` đã ghi hướng giai đoạn 2 và yêu cầu kế hoạch + duyệt riêng.

## 4. Acceptance criteria
- [x] Given chưa có `ANTHROPIC_API_KEY`, Then trợ lý chạy y như giai đoạn 1 (`source: 'rules'`), không gọi mạng.
- [x] Given có key, When khách hỏi, Then Claude trả lời bằng tiếng Việt, gọi các công cụ bên dưới để lấy dữ liệu; thẻ sản phẩm và liên kết vẫn do server dựng từ kết quả công cụ (`source: 'claude'`).
- [x] Given lỗi mạng, hết thời gian chờ (≤ 20 s), hết hạn mức, hoặc `stop_reason` = `refusal`, Then trả câu trả lời giai đoạn 1, ghi log, không lộ lỗi cho khách.
- [x] Khung chat ghi rõ khi câu trả lời do Claude soạn, và khi tính năng bật thì có dòng báo câu hỏi được gửi tới Anthropic để xử lý.
- [x] Không lưu hội thoại; mỗi tin nhắn gửi đi riêng lẻ (như giai đoạn 1). Đơn hàng chỉ đọc của người đang đăng nhập (từ session, không từ mô hình).

## 5. Functional requirements
- Công cụ (đọc, không ghi) bọc hàm giai đoạn 1: `search_products(query)` → `find_products`/`product_answer`; `shop_policy(topic)` → `policy_answer`; `my_orders()` → `order_answer`; `suggest_for_me()` → `suggest_answer`.
- Vòng gọi công cụ tối đa 4 lượt; model mặc định `claude-opus-5-5` (đổi qua `ASSISTANT_MODEL`), `output_config.effort` = `low` cho chat, thinking adaptive (mặc định của model), bật fallback phía server khi model từ chối (`fallbacks: "default"`).
- Giới hạn tần suất giữ nguyên `assistant_throttle`.

## 9. API / database changes
- Không đổi schema. `POST /api/assistant` giữ nguyên request; response thêm giá trị `source: 'claude'` (trường đã có).
- `GET /api/auth/providers` thêm `assistant_llm: bool` để khung chat hiện dòng thông báo.

## 10. Affected files and modules
`requirements.txt` (**`anthropic>=1,<2`, dependency mới**), `app/config.py` + `.env.example` (`ANTHROPIC_API_KEY`, `ASSISTANT_MODEL`), `app/services/assistant_llm.py` (mới), `app/routes/api.py`, `app/routes/auth.py`, `tests/conftest.py` + `scripts/browser_checks/isolated_server.py` (để trống key), `tests/test_assistant_llm.py` (client giả, không gọi mạng), khung chat trong `frontend/src`, README, `docs/architecture/overview.md`.

## 13. Risks and dependencies
- **Dependency mới** `anthropic` (SDK chính thức): cần chủ dự án đồng ý (AGENTS.md). Lệnh cài bị chặn ngày 05/12/2026 khi chưa có đồng ý rõ ràng.
- Chi phí theo token, tính vào tài khoản Anthropic của chủ dự án; key do chủ dự án tự điền vào `.env`.
- Nội dung câu hỏi được gửi ra ngoài: phải báo trên khung chat (đã nêu ở trên).

## 14. Definition of Done
- [x] Acceptance criteria đạt
- [x] `pytest -q` chạy, không lỗi mới (ghi kết quả)
- [x] Docs/README cập nhật
- [x] Review không còn mục Nghiêm trọng

## Decisions
| Ngày | Quyết định | Người chốt |
| --- | --- | --- |
| 05/12/2026 | Làm giai đoạn 2 (mục 2 của bản rà soát) | Chủ dự án ("làm mục 2 đi, nhưng ko làm #16") |
| 05/12/2026 | Thêm dependency `anthropic` (`>=1,<2`) | Chủ dự án (tự cài theo lệnh được đưa, rồi "làm tiếp trợ lý") |
| 05/12/2026 | Mỗi tin nhắn gửi riêng (không gửi lịch sử hội thoại), giữ giới hạn tần suất của giai đoạn 1 | Đề xuất trong plan |

## Progress log
- 2026-12-05: viết plan. Chưa sửa code vì cài `anthropic` bị chặn khi chưa có đồng ý rõ ràng cho dependency mới.
- 2026-12-05: chủ dự án cài `anthropic` 1.17.0 và cho làm tiếp; xong.
  - Backend: `app/services/assistant_llm.py` (vòng gọi công cụ thủ công, tối đa 4 lượt; `reply()` quay về luật khi thiếu khóa hoặc lỗi), `POST /api/assistant` gọi `reply`, `GET /api/auth/providers` thêm `assistant_llm`, mục "Trợ lý mua sắm (Claude API)" ở Cài đặt › Tích hợp (`services/integrations.py`), `Settings.anthropic_api_key`, `assistant_model`, `.env.example`, `requirements.txt`. `tests/conftest.py` và `isolated_server.py` để trống `ANTHROPIC_API_KEY`.
  - Giao diện: `Assistant.tsx` ghi "Trợ lý · Claude soạn" dưới câu trả lời của Claude và dòng báo gửi câu hỏi tới Anthropic ở chân khung chat khi bật; `types.ts`.
  - Kiểm chứng: `tests/test_assistant_llm.py` 11 test, chạy SDK thật qua transport HTTP giả (không mạng, không khóa): request gửi đi (model, công cụ, effort, `fallbacks`, header beta, chỉ có câu hỏi), thẻ sản phẩm khớp kết quả công cụ, đơn hàng theo session, khách chưa đăng nhập, refusal / max_tokens / 400 / 529 về luật, công cụ sai trả `is_error`, dừng sau 4 lượt; test bí mật ở Cài đặt thêm khóa Claude. `pytest -q` SQLite 316 passed, 5 skipped; PostgreSQL 17 (container) 318 passed, 3 skipped; ruff sạch; typecheck, oxlint, Vitest 88/88, build. Trình duyệt với server tạm (SQLite trong thư mục nháp, khóa giả, API Claude giả) 14/14 ở 1440 px sáng và 390 px tối.
  - Chưa gọi API Claude thật: máy này chưa có khóa. Sau khi điền `ANTHROPIC_API_KEY`, hỏi thử một câu; nếu chỉ thấy "Trợ lý" mà không có "Claude soạn" thì xem log server (lỗi được ghi, khách nhận câu trả lời bằng luật).
  - Review thủ công: công cụ chỉ đọc; `my_orders` dùng user của session, mô hình không truyền id nào; tham số công cụ được kiểm (`strict`, enum topic, cắt 200 ký tự); khóa không bao giờ trả về client (test); lỗi công cụ rollback session DB. Không có mục Nghiêm trọng.
