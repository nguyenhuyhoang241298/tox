# EXAM-05: Vai trò trên web, menu Quản trị, danh sách và tạo đề

> Thực hiện theo superpowers:executing-plans (Native). Thiết kế: [mục 7](../specs/2026-12-14-cms-tao-de-thi-design.md).

**Mục tiêu:** editor/reviewer/admin thấy menu "Quản trị › Đề thi", mở `/admin/exams` xem danh sách đề và tạo đề nháp;
học viên không thấy menu và bị chặn ở trang.

**Kiến trúc (FSD):** `shared/api/apiRequest` (fetch kèm cookie, `ServiceResponse` → dữ liệu hoặc `ApiError`) →
`entities/exam` (kiểu, `examApi`, `examKeys`, `useExamsQuery`, `useCreateExam`, `ExamStatusBadge`) →
`pages/admin-exams` (trang + form tạo). Vai trò: `entities/session` (`role` trong `SessionUser`, `hasRole`,
`CONTENT_ROLES`); `app/require-role.tsx` bọc route; `widgets/app-shell` thêm nhóm "Quản trị".

## Ràng buộc chung

- DESIGN.md: chỉ token ngữ nghĩa, `shared/ui`, trạng thái có chữ + biểu tượng, nút ≥ 44px, khóa nút khi đang gửi.
- Vai trò chỉ để ẩn/hiện giao diện; API vẫn trả 403.
- Session cũ không có `role`, hoặc giá trị lạ → `student`.

## Trọng tâm review

1. Học viên gõ thẳng `/admin/exams` → trang "Bạn không có quyền vào trang này", không gọi API danh sách.
2. Khách gõ `/admin/exams` → `/login?redirectTo=%2Fadmin%2Fexams`.
3. Bấm "Tạo đề nháp" hai lần liền → một request.
4. API trả lỗi (403, mạng, HTML 502) → thông báo tiếng Việt trong form hoặc thẻ lỗi có "Thử lại".
5. Mô tả để trống → gửi `null`.

## Task

1. `toUserRole`, `hasRole`, hằng vai trò + test; `role` vào `SessionUser` và `authClient` (`input: false`).
2. `apiRequest`, `ApiError` + test (thành công, lỗi có `responseObject`, lỗi mạng, phản hồi không phải JSON).
3. `entities/exam` (kiểu theo API EXAM-04, query, badge trạng thái).
4. `RequireRole` + test; route `ROUTES.adminExams`; `ADMIN_NAV` và nhóm "Quản trị" trong `AppShell` + test.
5. `Textarea` trong `shared/ui`; trang `AdminExamsPage` + `CreateExamForm` + test (danh sách, rỗng, lỗi + thử lại,
   tạo, tiêu đề trống, bấm hai lần, lỗi API).
6. Chạy `pnpm lint && pnpm arch && pnpm check:tokens && pnpm typecheck && pnpm test && pnpm build`.
