// Đổi vai trò một tài khoản (EXAM-02). Chưa có UI quản lý người dùng nên cấp quyền bằng lệnh này.
// Trên VPS: cd /srv/tox && docker compose run --rm backend node dist/cli/setUserRole.js <email> <vai-trò>
// Local:    pnpm user:role <email> <vai-trò>
// Vai trò: student, editor, reviewer, admin. Đọc DATABASE_URL (user tox_app có quyền ghi bảng user).
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { ROLES } from "@/api/auth/roles";
import { setUserRole } from "@/api/auth/userRole";
import * as schema from "@/db/schema";

async function main() {
	const [email, role] = process.argv.slice(2);
	if (!email || !role) {
		console.error(`Cách dùng: setUserRole <email> <${ROLES.join("|")}>`);
		process.exit(2);
	}
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error("Thiếu DATABASE_URL");

	const pool = new Pool({ connectionString: url, max: 1 });
	try {
		const result = await setUserRole(drizzle(pool, { schema, casing: "snake_case" }), email, role);
		if (!result.ok) {
			console.error(`[setUserRole] ${result.message}`);
			process.exitCode = 1;
			return;
		}
		console.log(`[setUserRole] ${result.email}: ${result.previous} → ${result.role}`);
	} finally {
		await pool.end();
	}
}

main().catch((error) => {
	console.error("[setUserRole] Lỗi:", error);
	process.exit(1);
});
