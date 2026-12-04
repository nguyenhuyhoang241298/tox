import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

/** Secret test của Cloudflare Turnstile: mọi token đều hợp lệ. */
export const TURNSTILE_TEST_SECRET_PASS = "1x0000000000000000000000000000000AA";

const MAIL_FROM_PATTERN = /^(?:[^<>@\s]+@[^<>@\s]+|.+ <[^<>@\s]+@[^<>@\s]+>)$/;

const emptyAsUnset = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema);

export const envSchema = z
	.object({
		NODE_ENV: z.enum(["development", "production", "test"]).default("production"),

		HOST: z.string().min(1).default("localhost"),

		PORT: z.coerce.number().int().positive().default(8080),

		// Địa chỉ web (dùng cho CORS và link trong email). Bắt buộc khi NODE_ENV=production;
		// bỏ dấu / ở cuối để link không thành `//verify-email`.
		CORS_ORIGIN: z
			.string()
			.url()
			.optional()
			.transform((v) => v?.replace(/\/+$/, "")),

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

		// Khóa bí mật của Better Auth (tối thiểu 32 ký tự), tạo bằng: openssl rand -base64 32
		BETTER_AUTH_SECRET: z.string().min(32),

		// URL gốc công khai của backend, dùng để dựng link xác minh email
		BETTER_AUTH_URL: z.string().url(),

		// Bật kiểm tra mật khẩu bị lộ qua HIBP; chỉ chuỗi "false" mới tắt
		HIBP_ENABLED: z
			.string()
			.default("true")
			.transform((v) => v !== "false"),

		// Gửi email qua Resend. Bắt buộc khi NODE_ENV=production (key chỉ cần quyền gửi)
		RESEND_API_KEY: z.string().min(1).optional(),

		// Địa chỉ gửi, dạng "TOX <no-reply@mail.tox.io.vn>" hoặc "no-reply@mail.tox.io.vn".
		// Bắt buộc khi NODE_ENV=production; dev/test mặc định "TOX <no-reply@localhost>"
		MAIL_FROM: z
			.string()
			.regex(MAIL_FROM_PATTERN, 'MAIL_FROM phải dạng "Tên <dia-chi@domain>" hoặc "dia-chi@domain"')
			.optional(),

		// Chỉ đọc ở development: gửi thư qua SMTP (Mailpit: smtp://localhost:1025). Không đặt thì in thư ra log
		SMTP_URL: z
			.string()
			.url()
			.refine((url) => /^smtps?:\/\//.test(url), "SMTP_URL phải bắt đầu bằng smtp:// hoặc smtps://")
			.optional(),

		// Secret của Cloudflare Turnstile (CAPTCHA). Bắt buộc khi NODE_ENV=production;
		// dev/test mặc định là secret test luôn pass của Cloudflare
		TURNSTILE_SECRET_KEY: z.string().min(1).optional(),

		// RP ID của WebAuthn (passkey): tên miền mà passkey gắn vào, production là tox.io.vn.
		// Bắt buộc khi NODE_ENV=production; dev/test mặc định là hostname của CORS_ORIGIN.
		// CẢNH BÁO: đổi giá trị này sau khi chạy thật thì mọi passkey đã tạo không dùng được nữa.
		PASSKEY_RP_ID: emptyAsUnset(z.string().min(1).optional()),

		// OAuth client của Google (AUTH-30). Có đủ cả hai thì bật đăng nhập Google, thiếu thì tắt.
		// Chuỗi rỗng coi như chưa đặt (biến trống trong file env).
		GOOGLE_CLIENT_ID: emptyAsUnset(z.string().min(1).optional()),
		GOOGLE_CLIENT_SECRET: emptyAsUnset(z.string().min(1).optional()),

		// Trợ lý AI (Anthropic). Bắt buộc khi NODE_ENV=production; dev/test thiếu key thì endpoint chat trả 503.
		// Chuỗi rỗng coi như chưa đặt.
		ANTHROPIC_API_KEY: emptyAsUnset(z.string().min(1).optional()),

		// Model dùng cho chat AI
		AI_CHAT_MODEL: emptyAsUnset(z.string().min(1).default("claude-haiku-5-5")),

		// Giới hạn số tin nhắn chat AI của mỗi người dùng: trong 10 phút và trong 24 giờ
		AI_CHAT_RATE_LIMIT_PER_10_MIN: z.coerce.number().int().positive().default(30),
		AI_CHAT_DAILY_LIMIT: z.coerce.number().int().positive().default(200),
	})
	.superRefine((e, ctx) => {
		if (e.NODE_ENV === "production" && !e.CORS_ORIGIN) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["CORS_ORIGIN"],
				message: "CORS_ORIGIN bắt buộc khi NODE_ENV=production",
			});
		}
		if (e.NODE_ENV === "production") {
			for (const key of [
				"RESEND_API_KEY",
				"MAIL_FROM",
				"TURNSTILE_SECRET_KEY",
				"PASSKEY_RP_ID",
				"ANTHROPIC_API_KEY",
			] as const) {
				if (!e[key]) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						path: [key],
						message: `${key} bắt buộc khi NODE_ENV=production`,
					});
				}
			}
		}
	})
	.transform((e) => {
		const corsOrigin = e.CORS_ORIGIN ?? "http://localhost:5173";
		return {
			...e,
			CORS_ORIGIN: corsOrigin,
			PASSKEY_RP_ID: e.PASSKEY_RP_ID ?? new URL(corsOrigin).hostname,
			MAIL_FROM: e.MAIL_FROM ?? "TOX <no-reply@localhost>",
			TURNSTILE_SECRET_KEY: e.TURNSTILE_SECRET_KEY ?? TURNSTILE_TEST_SECRET_PASS,
			googleEnabled: Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
		};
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
