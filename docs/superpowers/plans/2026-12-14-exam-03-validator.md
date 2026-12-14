# EXAM-03: Blueprint, model nội dung và validator đề Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hàm thuần `validateExam(exam)` trả danh sách lỗi/cảnh báo theo mục 4 của thiết kế, dựa trên blueprint và model Zod của nội dung từng Part.

**Architecture:** Không DB, không HTTP. `blueprint.ts` giữ hằng số ETS-style; `examContentModel.ts` giữ schema Zod của `content` (theo `setType`) và của câu hỏi; `validation/` chia quy tắc theo nhóm (cấu trúc, câu hỏi, nghe, đọc, phân bố, metadata), `validation/index.ts` gộp lại. EXAM-04 gọi `validateExam` từ service, EXAM-08 dùng lại blueprint và `estimateListeningMs`.

**Tech Stack:** TypeScript, Zod 3.25, Vitest (backend).

**Spec:** `docs/superpowers/specs/2026-12-14-cms-tao-de-thi-design.md` (mục 3, 4, 5)

## Global Constraints

- Thông báo (`message`) tiếng Việt; `code` dạng snake_case tiếng Anh, ổn định (web và test dựa vào).
- Không nội dung ETS trong fixture test: tự viết câu mẫu.
- Không thêm dependency; không thêm biến môi trường.
- Số câu **tính** từ thứ tự (Part tăng dần → `position` nhóm → `position` câu), không lưu.
- Lỗi chặn xuất bản; cảnh báo không chặn.

## Review Focus

- `content` sai kiểu (thiếu trường, JSON lạ từ DB cũ) → một lỗi `invalid_content` cho nhóm đó, validator không ném exception, các quy tắc khác vẫn chạy cho nhóm hợp lệ.
- Đề rỗng hoặc mới có vài nhóm → lỗi thiếu số câu theo từng Part, không chia cho 0 ở phân bố đáp án/tỉ lệ giới.
- Câu trích hàm ý khác khoảng trắng/hoa thường/dấu nháy cong → so khớp sau khi chuẩn hóa khoảng trắng và dấu nháy, vẫn phân biệt chữ.
- Đáp án là chữ cái không có trong `options` (ví dụ `D` ở Part 2) → lỗi `answer_not_in_options`.
- Văn bản Part 6 có chỗ trống đánh số trùng hoặc thiếu (`{{1}}`, `{{1}}`, `{{3}}`) → lỗi `p6_blanks`.

---

## File Structure (`backend/src/api/exams/`)

- `blueprint.ts`: `PARTS`, `PART_BLUEPRINT`, `SET_TYPES`, `SILENCE_MS`, `WPM`, `LENGTH_TARGETS`, `ACCENTS`, `GENDERS`.
- `examContentModel.ts`: schema Zod `speakerSchema`, `scriptTurnSchema`, `imageSchema`, `graphicSchema`, `passageSchema`, `provenanceSchema`, `contentSchemaBySetType`, `questionSchema`, kiểu `ExamForValidation`.
- `validation/types.ts`: `ValidationIssue`, `issue()` helper.
- `validation/numbering.ts`: `orderGroups`, `numberQuestions`.
- `validation/structureRules.ts`, `questionRules.ts`, `listeningRules.ts`, `readingRules.ts`, `distributionRules.ts`, `metadataRules.ts`, `duration.ts`.
- `validation/index.ts`: `validateExam`.
- Test: `backend/src/api/exams/__tests__/*.test.ts`, fixture `__tests__/fixtures.ts` (`validExam()` dựng đủ 200 câu hợp lệ không cảnh báo nặng).

### Task 1: Blueprint và model nội dung

**Interfaces — Produces:**
- `type PartNumber = 1|2|3|4|5|6|7`; `type SetType = "photo"|"question_response"|"conversation"|"conversation_three_speakers"|"talk"|"incomplete_sentence"|"text_completion"|"single_passage"|"multiple_passages"`.
- `PART_BLUEPRINT[part]: { skill: "listening"|"reading"; questions: number; groups: number; optionCount: 3|4; setTypes: SetType[] }` (P7: questions 54, groups 15).
- `P7_BLUEPRINT = { single: { groups: 10, questions: 29, perGroup: [2,4], passages: [1,1] }, multiple: { groups: 5, questions: 25, perGroup: [5,5], passages: [2,3] } }`.
- `SILENCE_MS = { example: 3000, afterShortQuestion: 5000, afterGroupQuestion: 8000, graphicQuestion: 12000, nextPage: 5000, betweenTurns: 400 }`; `WPM = {1:160,2:170,3:182,4:170}`.
- `LENGTH_TARGETS = { p1Statement: [5,10], p2Prompt: [5,12], p2Response: [3,10], p3Script: [90,115], p4Script: [90,115], p3Turns: [4,8] }`.
- `contentSchemaBySetType: Record<SetType, z.ZodTypeAny>`; `questionSchema`; `ExamForValidation = { title: string; description: string|null; groups: GroupForValidation[] }`, `GroupForValidation = { id: string; part: PartNumber; setType: SetType; position: number; content: unknown; questions: QuestionInput[] }`.
- Speaker: `{ role: string (1–8 ký tự, ví dụ "M", "W", "W2"), gender: "M"|"W", accent: "Am"|"Br"|"Cn"|"Au" }`. P6 chỗ trống `{{1}}`…`{{4}}` trong `passage.text`.

- [ ] Test `blueprint.test.ts`: tổng câu = 200, nghe = 100, P7 single+multiple = 54, mỗi `setType` thuộc đúng một Part.
- [ ] Test `examContentModel.test.ts`: content hợp lệ mỗi setType parse được; P1 thiếu `image` bị từ chối; speaker accent lạ bị từ chối.
- [ ] Viết `blueprint.ts`, `examContentModel.ts`; chạy `pnpm exec vitest run src/api/exams` → PASS. Commit.

### Task 2: Đánh số, cấu trúc và câu hỏi

**Interfaces — Produces:** `ValidationIssue = { severity: "error"|"warning"; code: string; message: string; part?: PartNumber; groupId?: string; questionNumber?: number }`; `numberQuestions(groups) => Array<{ group, question, number }>`; `structureRules(exam, parsed): ValidationIssue[]`; `questionRules(numbered): ValidationIssue[]`.

Codes lỗi: `invalid_content`, `part_group_count`, `part_question_count`, `p7_single_count`, `p7_multiple_count`, `group_question_count`, `option_count`, `option_empty`, `option_duplicate`, `answer_not_in_options`. Cảnh báo: `option_length_spread`, `answer_always_longest`, `missing_explanation`.

- [ ] Test: đề fixture hợp lệ → không lỗi; bỏ một nhóm P5 → `part_question_count` part 5; P2 có option D → `option_count`; đáp án "D" ở P2 → `answer_not_in_options`; content hỏng → đúng một `invalid_content`, không ném lỗi; đề rỗng → lỗi thiếu câu cho cả 7 Part.
- [ ] Viết code, chạy test, commit.

### Task 3: Quy tắc phần nghe và thời lượng

Codes lỗi: `p1_missing_image`, `p2_same_voice`, `p3_speaker_count`, `p4_speaker_count`, `turn_unknown_speaker`, `implication_quote_missing`, `graphic_missing`. Cảnh báo: `length_out_of_range`, `p3_turn_count`, `p3_no_three_speakers`, `no_graphic_question`, `no_implication_question`, `accent_missing`, `gender_imbalance`, `p2_indirect_low`, `listening_duration`.
`estimateListeningMs(groups): number` = từ/WPM của Part × 60000 + khoảng lặng theo `SILENCE_MS` (mỗi câu hỏi nhóm 8000 hoặc 12000 nếu đồ họa, P1–2 5000 sau mỗi câu, 400 giữa lượt thoại).

- [ ] Test từng code lỗi trên một nhóm sửa từ fixture; câu trích khác dấu nháy cong vẫn khớp; `gender_imbalance` khi 8/10 giọng nam; không chia 0 khi không có nhóm nghe.
- [ ] Viết code, chạy test, commit.

### Task 4: Phần đọc, phân bố đáp án, metadata, `validateExam`

Codes lỗi: `p6_blanks`, `p7_passage_count`. Cảnh báo: `answer_distribution`, `answer_streak`, `trademark_symbol`.
Phân bố: tính theo từng Part có ≥ 4 câu; ngưỡng 15–35% (P2: 20–47%, chỉ A–C); chuỗi > 3 câu liền cùng đáp án trong cả đề (theo số câu).

- [ ] Test: P6 `{{1}}{{1}}{{3}}` → `p6_blanks`; P7 bộ đôi chỉ 1 văn bản → `p7_passage_count`; 5 đáp án A liền → `answer_streak`; tiêu đề "Đề TOEIC 01" → `trademark_symbol`, "Đề TOEIC® 01" → không; `validateExam(validExam())` không có lỗi nào.
- [ ] Viết code, chạy `pnpm exec biome ci . && pnpm test && pnpm build`, commit; đánh dấu EXAM-03 trong `docs/tasks/exam.md`.
