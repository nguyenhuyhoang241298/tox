import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { isRole, ROLES, type Role } from "@/api/auth/roles";
import type * as schema from "@/db/schema";
import { user } from "@/db/schema";

type Db = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export type SetUserRoleResult =
	| { ok: true; email: string; previous: Role; role: Role }
	| { ok: false; message: string };

/** Đổi vai trò theo email (script cli/setUserRole.ts). Không tạo user mới. */
export async function setUserRole(db: Db, email: string, role: string): Promise<SetUserRoleResult> {
	if (!isRole(role)) {
		return { ok: false, message: `Vai trò không hợp lệ: "${role}". Chọn một trong: ${ROLES.join(", ")}` };
	}
	const normalized = email.trim().toLowerCase();
	const [current] = await db.select({ role: user.role }).from(user).where(eq(user.email, normalized));
	if (!current) {
		return { ok: false, message: `Không có tài khoản ${normalized}` };
	}
	await db.update(user).set({ role }).where(eq(user.email, normalized));
	const previous = isRole(current.role) ? current.role : "student";
	return { ok: true, email: normalized, previous, role };
}
