# EXAM-08: Kịch bản audio phần nghe

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng kịch bản audio cho phần nghe (Part 1–4) từ nội dung đề: đoạn đọc theo vai, khoảng lặng chuẩn, giọng gán cho từng vai, tổng thời lượng ước lượng; hiển thị trong trình sửa đề.

**Architecture:** Hàm thuần `buildAudioScript` ở backend (`src/api/exams/audio/`) dùng lại bước làm sạch, sắp xếp và đánh số câu của bộ kiểm tra đề; API `GET /admin/exams/:id/audio-script`. TTS thật để sau, sau interface `TtsProvider` có stub ném lỗi. Web thêm thẻ "Kịch bản audio" dưới danh sách nhóm.

**Tech Stack:** Express 5 + Zod/OpenAPI + Vitest (backend); React 19 + TanStack Query (web).

**Spec:** `docs/tasks/exam.md` (EXAM-08) và thiết kế trang admin tạo đề.

## Global Constraints

- Không gọi dịch vụ trả phí; TTS là interface + stub, không biến môi trường bắt buộc mới.
- Không migration (kịch bản tính từ dữ liệu sẵn có).
- Lời dẫn tự viết, không dùng nội dung ETS.
- Khoảng lặng: 5 s sau mỗi câu Part 1–2, 8 s sau câu hỏi Part 3–4, 12 s với câu có hình, 0,4 s giữa hai lượt thoại, 5 s chuyển Part.
- Tổng thời lượng bằng `estimateListeningMs` của bộ kiểm tra; mục tiêu 44–46 phút khi đủ 100 câu.

## Review Focus

- Đề chưa có nhóm nghe nào: trả kịch bản rỗng, web báo "chưa có kịch bản".
- Nội dung nhóm hỏng (thiếu người nói, lượt thoại trỏ vai lạ): không ném lỗi, đọc bằng giọng người dẫn.
- Đề chưa đủ 100 câu: không gắn cờ ngắn/dài so mục tiêu.
- Sửa đề xong: kịch bản tải lại cùng báo cáo kiểm tra.
- Học viên gọi API: 403.

---

### Task 1: Backend kịch bản + API

**Files:** Create `backend/src/api/exams/audio/{voices,tts,audioScript}.ts`, `__tests__/audioScript.test.ts`; Modify `examService.ts`, `examController.ts`, `examRouter.ts`, `__tests__/examApi.test.ts`.

- [x] Test khoảng lặng từng Part, gán giọng theo vai, tổng thời lượng bằng ước lượng, nội dung hỏng không ném lỗi.
- [x] `buildAudioScript(exam): AudioScript`; route `GET /:id/audio-script` (admin/editor).
- [x] `biome ci`, test, build, `tsc --noEmit`.

### Task 2: Web thẻ "Kịch bản audio"

**Files:** Modify `entities/exam` (types, api, queries, index); Create `pages/admin-exam-editor/lib/audio-script.ts` (+ test), `ui/audio-script-card.tsx`; Modify `ui/exam-editor.tsx`, `ui/admin-exam-editor-page.test.tsx`.

- [x] `useExamAudioScriptQuery`, làm mới trong `useExamMutation`.
- [x] Tóm tắt thời lượng so mục tiêu, bảng giọng, đoạn theo Part trong `<details>` có mốc thời gian.
- [x] lint, arch, tokens, typecheck, test, build.
