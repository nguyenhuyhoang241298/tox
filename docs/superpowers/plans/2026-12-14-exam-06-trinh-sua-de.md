# EXAM-06 Trình sửa đề (web) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/admin/exams/:examId` để soạn một đề: xem tiến độ 7 Part, báo cáo kiểm tra, chuyển trạng thái theo vai trò, thêm/sửa/xóa/sắp xếp nhóm câu Part 5–7.

**Architecture:** API client và hook ở `entities/exam` (mọi mutation trả `ExamDetail` → ghi thẳng vào cache chi tiết, làm mới báo cáo kiểm tra và danh sách). Trang mới `pages/admin-exam-editor` gồm các khối nhỏ (tổng quan Part, báo cáo, nút trạng thái, danh sách nhóm, Sheet chứa form nhóm). Form nhóm dùng react-hook-form + zod v4, chuyển đổi giá trị form ↔ body API bằng hàm thuần có test. `useSessionExpiry` chuyển sang `entities/session` để hai trang admin dùng chung.

**Tech Stack:** React 19, React Router, TanStack Query v5, react-hook-form, zod v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-cms-tao-de-thi-design.md` (mục 6–7), API ở `backend/src/api/exams/examRouter.ts`.

## Global Constraints

- Chỉ token ngữ nghĩa, cỡ chữ `text-h1/h2/h3/body/label/caption`, vùng bấm ≥ 44px, trạng thái có icon + chữ (DESIGN.md).
- Chỉ sửa được khi đề ở trạng thái nháp; trạng thái khác hiện chế độ chỉ xem và lời nhắc "trả về nháp trước khi sửa".
- Chuyển trạng thái: nháp→chờ duyệt (editor/reviewer/admin), chờ duyệt→nháp và →xuất bản (reviewer/admin), xuất bản→nháp (admin). Xóa đề chỉ admin, có bước xác nhận.
- Part 5–7 có 4 lựa chọn A–D. Part 6: văn bản có `{{1}}`…`{{4}}`, đúng 4 câu. Part 7: bộ đơn 1 văn bản 2–4 câu, bộ đôi/ba 2–3 văn bản 5 câu.
- Không nội dung ETS; giữ hướng dẫn nhãn hiệu như trang danh sách.
- FSD: trang không import trang khác; steiger phải sạch. Form nhóm và nút trạng thái chỉ một trang dùng nên để trong `pages/admin-exam-editor` (thiết kế mục 7 ghi `features/…`; tách ra khi có trang thứ hai cần).

## Review Focus

- 422 khi xuất bản: hiện báo cáo từ `ApiError.data`, không chỉ câu lỗi chung.
- 409 vì đề không còn ở trạng thái nháp (người khác vừa gửi duyệt): báo lỗi và tải lại đề.
- Bấm hai lần nút lưu/di chuyển/xóa chỉ gửi một request.
- Đề không tồn tại (404): trang báo "Không tìm thấy đề" với liên kết về danh sách.
- Sheet đóng thì con trỏ trở về nút đã mở nó.

---

### Task 1: entities/exam: API, kiểu, blueprint, hook

- `exam-api.ts`: update, remove, addGroup, replaceGroup, removeGroup, moveGroup, validation, setStatus.
- `types.ts`: ValidationIssue, ValidationReport, GroupInput, QuestionInput; `blueprint.ts`: PART_INFO (tên tiếng Việt, số câu, số nhóm, set types), SET_TYPE_LABELS, `canTransition(from, to, role)`.
- `queries.ts`: useExamQuery, useExamValidationQuery, useExamMutation (một hook dùng chung, onSuccess ghi cache + invalidate).
- Test: canTransition theo bảng; hook ghi cache.

### Task 2: chuyển useSessionExpiry sang entities/session

### Task 3: model form nhóm (thuần)

- `pages/admin-exam-editor/model/group-form.ts`: schema zod cho Part 5/6/7, `emptyGroupValues(part)`, `groupToValues(group)`, `valuesToGroupInput(values)`.
- Test: khứ hồi group → values → input; mô tả rỗng thành null; Part 6 thiếu `{{n}}` báo lỗi form; Part 7 bộ đôi cần 5 câu.

### Task 4: trang trình sửa

- Header + tổng quan Part + báo cáo + nút trạng thái + danh sách nhóm + Sheet form.
- Route con `exams/:examId`; danh sách đề có liên kết; tạo xong chuyển sang trình sửa.
- Test: tải đề; thêm nhóm Part 5; sửa; di chuyển; xóa có xác nhận; gửi duyệt; xuất bản 422 hiện báo cáo; chỉ xem khi không phải nháp; 404.

### Task 5: tài liệu, kiểm tra đầy đủ, review, PR
