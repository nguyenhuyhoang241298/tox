// Chạy các migration trong drizzle/ (do `pnpm db:generate` sinh ra) khi deploy, không cần drizzle-kit.
// Trong image production: `node dist/db/migrate.js`, chạy từ thư mục /app.
// Dùng user sở hữu DB (tox_owner) qua MIGRATION_DATABASE_URL; để trống thì dùng DATABASE_URL.
// Ghi lịch sử vào bảng drizzle.__drizzle_migrations, giống `pnpm db:migrate`.
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
	const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
	if (!url) {
		throw new Error("Thiếu MIGRATION_DATABASE_URL hoặc DATABASE_URL");
	}

	const pool = new Pool({ connectionString: url, max: 1 });
	try {
		await migrate(drizzle(pool), { migrationsFolder: path.join(process.cwd(), "drizzle") });
		console.log("[migrate] Xong");
	} finally {
		await pool.end();
	}
}

main().catch((error) => {
	console.error("[migrate] Lỗi:", error);
	process.exit(1);
});
