# Tasks: Chat với trợ lý AI (bong bóng chat)

| Thuộc tính | Giá trị |
| --- | --- |
| Trạng thái | Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)) |
| Thiết kế | [docs/superpowers/specs/2026-12-03-chat-ai-design.md](../superpowers/specs/2026-12-03-chat-ai-design.md) |
| Yêu cầu | NC-03 (một phần: trợ lý chat chung, chưa phải AI Tutor theo câu hỏi) ([spec](../spec/yeu-cau-ban-dau.md)) |

## Phạm vi

- Bong bóng chat nổi cho người dùng đã đăng nhập, hỏi đáp TOEIC với Claude, trả lời stream (SSE).
- Backend proxy `POST /api/v1/ai/v1/messages` giữ khóa `ANTHROPIC_API_KEY`, giới hạn theo người dùng.
- Cài đặt › Trợ lý AI để bật/tắt bong bóng theo tài khoản.

Ký hiệu phần: **BE** backend, **FE** web, **Docs** tài liệu.

## Danh sách task

- [x] **AI-01** (BE) Cấu hình (`ANTHROPIC_API_KEY`, `AI_CHAT_MODEL`, `AI_CHAT_RATE_LIMIT_PER_10_MIN`, `AI_CHAT_DAILY_LIMIT`), cài `@anthropic-ai/sdk` (pin 1.16.0), service gọi Anthropic và system prompt.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). `backend/src/api/ai/aiChatService.ts`, `systemPrompt.ts`; `ANTHROPIC_API_KEY` bắt buộc ở production.
  - Xong khi: service stream được phản hồi từ Anthropic (test với client giả).
- [x] **AI-02** (BE) Schema Zod kiểm tra body request chat.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). `aiChatModel.ts`.
  - Xong khi: body sai (role, độ dài, số tin) bị từ chối 400 có test.
- [x] **AI-03** (BE) Route stream `POST /api/v1/ai/v1/messages`, yêu cầu đăng nhập, giới hạn 30 yêu cầu/10 phút và 200/ngày theo người dùng, hủy stream khi client ngắt, ghi log.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). `aiChatController.ts`, `aiChatRateLimiter.ts`, `aiRouter.ts`.
  - Xong khi: chưa đăng nhập 401, vượt giới hạn 429, ngắt kết nối thì hủy request tới Anthropic.
- [x] **AI-04** (BE) Cờ `aiChatEnabled` trên user (additionalField Better Auth, migration 0002, validator Zod).
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)).
  - Xong khi: `updateUser({ aiChatEnabled })` lưu được, giá trị không hợp lệ bị từ chối.
- [x] **AI-05** (FE) `shared/api/anthropic-client.ts` và model hội thoại `useAiChat` (stream, dừng, in-flight guard).
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). Helper test `sseResponse`, `anthropicTextResponse` ở `shared/lib/testing`.
  - Xong khi: gửi hai lần liên tiếp chỉ ra một request; rời chat thì hủy stream.
- [x] **AI-06** (FE) Bong bóng và khung chat (`features/ai-chat`): markdown, Dừng, hội thoại bị xóa khi đổi tài khoản.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). Dùng `safe-storage` cho trạng thái mở/đóng.
  - Xong khi: hỏi và nhận trả lời stream; Enter khi đang stream không gửi thêm.
- [x] **AI-07** (FE) Cài đặt › Trợ lý AI: `AiChatToggleCard` + `useSetAiChatEnabled` (cùng slice `features/ai-chat`), `pages/settings-ai`, `shared/ui/switch.tsx`.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)).
  - Xong khi: tắt công tắc thì bong bóng biến mất ở mọi trang.
- [x] **AI-08** (Docs) Tài liệu task, kiến trúc, README; chạy kiểm tra toàn bộ.
  - Xong (nhánh feat/ai-01-chat-ai, [PR #20](https://github.com/nguyenhuyhoang241298/tox/pull/20)). Backend: Biome sạch, 326 test pass (2 skipped), build OK. Web: lint, arch, check:tokens, typecheck sạch; 485 test pass.

## Việc phụ thuộc / còn lại

- **Trước khi merge:** thêm `ANTHROPIC_API_KEY` vào `/srv/tox/backend.env` trên VPS. Push lên `main` tự deploy; thiếu key thì backend không khởi động và mọi API ngừng (xem `deploy/README.md`, mục "Trợ lý AI").
- Trang chính sách quyền riêng tư (khi làm) cần thêm đoạn về chat AI: nội dung câu hỏi được gửi tới Anthropic để trả lời.
- Trang thi thử sau này phải ẩn bong bóng chat khi người dùng đang làm bài.
- Bộ đọc thông báo (announcer) đang đọc markdown thô của câu trả lời; cải thiện sau (nhỏ).
- Sau deploy: kiểm tra SSE qua Caddy bằng `curl -N` tới endpoint với cookie thật, các dòng `event:` phải về dần, không dồn một lần. Nếu bị dồn do `encode zstd gzip` trong `deploy/caddy/Caddyfile`, giới hạn `encode` chỉ cho route web hoặc loại trừ `text/event-stream`.
