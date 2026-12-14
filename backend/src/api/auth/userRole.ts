import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { isRole, ROLES, type Role, roleOf } from "@/api/auth/roles";
import type * as schema from "@/db/schema";
import { user } from "@/db/schema";

type Db = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export type SetUserRoleResult =
	| { ok: true; email: string; previous: Role; role: Role }
	| { ok: false; message: string };

/**
 * Đổi vai trò theo email (script cli/setUserRole.ts). Không tạo user mới.
 * Từ chối tài khoản chưa xác minh email: người khác có thể đăng ký đè lên tài khoản đó (hooks.ts).
 */
export async function setUserRole(db: Db, email: string, role: string): Promise<SetUserRoleResult> {
	if (!isRole(role)) {
		return { ok: false, message: `Vai trò không hợp lệ: "${role}". Chọn một trong: ${ROLES.join(", ")}` };
	}
	const normalized = email.trim().toLowerCase();
	return db.transaction(async (tx) => {
		const [current] = await tx
			.select({ role: user.role, emailVerified: user.emailVerified })
			.from(user)
			.where(eq(user.email, normalized))
			.for("update");
		if (!current) {
			return { ok: false, message: `Không có tài khoản ${normalized}` } as const;
		}
		if (!current.emailVerified) {
			return { ok: false, message: `Tài khoản ${normalized} chưa xác minh email` } as const;
		}
		await tx.update(user).set({ role }).where(eq(user.email, normalized));
		return { ok: true, email: normalized, previous: roleOf(current), role } as const;
	});
}
