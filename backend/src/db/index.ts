import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "@/common/utils/envConfig";
import * as schema from "@/db/schema";

// Pool chỉ mở kết nối khi có query đầu tiên, nên import module này không cần DB đang chạy.
export const pool = new Pool({
	connectionString: env.DATABASE_URL,
	max: env.DB_POOL_MAX,
});

export const db = drizzle(pool, { schema, casing: "snake_case" });

/** Chạy `SELECT 1` để chắc chắn kết nối được DB. Ném lỗi nếu không kết nối được. */
export async function checkDatabaseConnection(): Promise<void> {
	await db.execute(sql`select 1`);
}

export async function closeDatabase(): Promise<void> {
	await pool.end();
}
