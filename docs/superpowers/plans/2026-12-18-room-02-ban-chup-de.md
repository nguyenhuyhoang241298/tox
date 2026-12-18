# ROOM-02: Bản chụp đề khi xuất bản và nội dung cho học viên

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi lần xuất bản ghi một bản chụp đề (`exam_version`); có hàm thuần biến bản chụp thành nội dung an toàn cho học viên (không đáp án, giải thích, kịch bản).

**Architecture:** Bảng `exam_version` (migration chỉ thêm). `buildSnapshot` / `toStudentExam` là hàm thuần trong `src/api/exams/`; `examService.changeStatus` ghi bản chụp trong cùng transaction xuất bản; `examService.publishedVersion(examId)` trả bản mới nhất, tạo lười cho đề xuất bản trước khi có bảng. Chưa có API mới (ROOM-03 dùng).

**Tech Stack:** Drizzle + PostgreSQL (pglite trong test), Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-phong-thi-design.md` (mục 3.2, 5, 6).

## Global Constraints

- Migration chỉ thêm bảng; không biến môi trường mới.
- `exam_version.exam_id` → `exam` `on delete set null`; unique (`exam_id`, `version`).
- Nội dung cho học viên không có: `answer`, `explanationVi`, `extras`, `difficulty`, `skillTag`, `script`, `speakers`, `topic`, `intro`, `talkType`, `provenance`, `image.source`, `image.license`.
- Part 1–2: không có chữ lựa chọn, chỉ chữ cái; stem rỗng.
- Chế độ `reading` chỉ có Part 5–7, giữ số câu gốc (101–200).

## Review Focus

- `content` JSONB hỏng trong bản chụp: không ném lỗi, trả content rỗng của Part đó.
- Admin trả đề về nháp, sửa, xuất bản lại: bản 1 giữ nguyên, có bản 2.
- Xuất bản bị chặn vì lỗi: không ghi bản chụp.
- Xóa đề: bản chụp còn, `examId` null.
- Đề xuất bản trước ROOM-02 (không có bản chụp): `publishedVersion` tạo bản 1 đúng một lần.

---

### Task 1: Bảng `exam_version` và repository

**Files:** Modify `backend/src/db/schema/exam.ts`, `backend/src/api/exams/examRepository.ts`; Create `backend/drizzle/0005_exam_version.sql` (+ meta, `pnpm db:generate --name exam_version`).

**Produces:** `examVersion` table; `examRepository.createVersion(tx, examId, snapshot: ExamSnapshot): Promise<ExamVersionRow>` (version = max + 1), `examRepository.latestVersion(examId, exec?)`, `examRepository.findVersion(id, exec?)`.

- [ ] Thêm bảng, sinh migration, kiểm tra SQL chỉ có CREATE TABLE / INDEX / FK.

### Task 2: `buildSnapshot` và `toStudentExam`

**Files:** Create `backend/src/api/exams/snapshot.ts`, `backend/src/api/exams/studentExam.ts`, test `backend/src/api/exams/__tests__/studentExam.test.ts`.

**Produces:**
- `type ExamSnapshot = { title: string; description: string | null; groups: GroupForValidation[] }`; `buildSnapshot(exam: ExamWithGroups): ExamSnapshot` (nhóm theo thứ tự hiển thị, câu theo position).
- `type StudentExamMode = "full" | "reading"`; `toStudentExam(snapshot, mode): StudentExam` với `StudentExam = { title; mode; questionCount; groups: StudentGroup[] }`, `StudentGroup = { id; part; setType; content; questions: StudentQuestion[] }`, `StudentQuestion = { id; number; stem; letters: OptionLetter[]; options: Partial<Record<OptionLetter, string>> | null }`.

- [ ] Test: không chuỗi nào của đáp án/giải thích/kịch bản xuất hiện trong `JSON.stringify(toStudentExam(...))`; Part 1–2 `options === null`, `letters` đúng 4/3; Part 6 giữ `{{1}}`; `reading` có 100 câu đánh số 101–200; content hỏng → `{}`.
- [ ] Cài đặt, chạy test.

### Task 3: Ghi bản chụp khi xuất bản

**Files:** Modify `backend/src/api/exams/examService.ts`; test `backend/src/api/exams/__tests__/examApi.test.ts (khối "bản chụp đề khi xuất bản")`.

**Produces:** `examService.publishedVersion(examId): Promise<ExamVersionRow | undefined>` (chỉ đề `published`; không có bản thì tạo).

- [ ] Test: xuất bản tạo bản 1; trả nháp, sửa nhóm, xuất bản lại → bản 2, bản 1 không đổi; xuất bản bị chặn không tạo bản; xóa đề giữ bản với `examId` null; đề published không có bản → `publishedVersion` tạo đúng một bản; đề nháp → undefined.
- [ ] Cài đặt, chạy toàn bộ test, `pnpm check`, `tsc`.
