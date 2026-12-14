// Vai trò người dùng (EXAM-02, docs/superpowers/specs/2026-12-14-cms-tao-de-thi-design.md mục 2.2).
// Lưu ở cột user.role (additionalField Better Auth, input: false nên người dùng không tự đổi được).
// `premium` là gói cước, không phải vai trò.

// Thêm/bớt vai trò: sửa cả ràng buộc user_role_check trong db/schema/auth.ts và sinh migration mới.
export const ROLES = ["student", "editor", "reviewer", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const DEFAULT_ROLE: Role = "student";

/** Vai trò vào được trang quản trị nội dung (soạn đề). */
export const CONTENT_ROLES: readonly Role[] = ["editor", "reviewer", "admin"];
/** Vai trò được trả đề về nháp và xuất bản. */
export const REVIEW_ROLES: readonly Role[] = ["reviewer", "admin"];
/** Vai trò được gỡ xuất bản và xóa đề. */
export const ADMIN_ROLES: readonly Role[] = ["admin"];

export function isRole(value: unknown): value is Role {
	return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Vai trò của phiên; giá trị lạ (dữ liệu cũ, sửa tay sai) coi như học viên. */
export function roleOf(user: { role?: unknown }): Role {
	return isRole(user.role) ? user.role : DEFAULT_ROLE;
}

export function hasRole(user: { role?: unknown }, allowed: readonly Role[]): boolean {
	return allowed.includes(roleOf(user));
}
