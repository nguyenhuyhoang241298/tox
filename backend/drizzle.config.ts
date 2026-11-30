import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Migration chạy bằng user sở hữu DB (tox_owner); backend chạy bằng tox_app chỉ có quyền đọc/ghi.
// Không đặt MIGRATION_DATABASE_URL thì dùng DATABASE_URL.
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;

if (!url) {
	throw new Error("Thiếu MIGRATION_DATABASE_URL hoặc DATABASE_URL trong backend/.env");
}

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/db/schema",
	out: "./drizzle",
	casing: "snake_case",
	dbCredentials: { url },
	strict: true,
	verbose: true,
});
