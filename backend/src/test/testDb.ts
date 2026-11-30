import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";

/**
 * Thay thế module `@/db` trong test tích hợp bằng Postgres in-memory (PGlite),
 * đã chạy toàn bộ migration trong thư mục `drizzle/`. Dùng:
 * vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()))
 */
export async function createTestDbModule() {
	const client = new PGlite();
	const db = drizzle(client, { schema, casing: "snake_case" });
	await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });

	return {
		db,
		pool: null,
		async checkDatabaseConnection(): Promise<void> {
			await client.query("select 1");
		},
		async closeDatabase(): Promise<void> {
			await client.close();
		},
	};
}
