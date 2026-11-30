import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
	NODE_ENV: z.enum(["development", "production", "test"]).default("production"),

	HOST: z.string().min(1).default("localhost"),

	PORT: z.coerce.number().int().positive().default(8080),

	CORS_ORIGIN: z.string().url().default("http://localhost:5173"),

	TRUST_PROXY: z.coerce.number().int().min(0).default(0),

	COMMON_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),

	COMMON_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),

	// Chuỗi kết nối PostgreSQL của backend (user tox_app), ví dụ postgresql://tox_app:<mk>@127.0.0.1:5433/tox
	DATABASE_URL: z
		.string()
		.url()
		.refine((url) => /^postgres(ql)?:\/\//.test(url), "DATABASE_URL phải bắt đầu bằng postgresql://"),

	// Số kết nối tối đa trong pool (user tox_app giới hạn 40 kết nối)
	DB_POOL_MAX: z.coerce.number().int().positive().default(10),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
	console.error("❌ Invalid environment variables:", parsedEnv.error.format());
	throw new Error("Invalid environment variables");
}

export const env = {
	...parsedEnv.data,
	isDevelopment: parsedEnv.data.NODE_ENV === "development",
	isProduction: parsedEnv.data.NODE_ENV === "production",
	isTest: parsedEnv.data.NODE_ENV === "test",
};
