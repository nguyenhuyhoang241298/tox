import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createEmailVerificationToken } from "better-auth/api";
import { CLIENT_IP_HEADER } from "@/api/auth/clientIp";
import { buildVerifyUrl, signupAttemptMessage, verifyEmailMessage } from "@/api/auth/emails";
import { signUpHook } from "@/api/auth/hooks";
import { hashPassword, verifyPassword } from "@/api/auth/password";
import { sendInBackground } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { db } from "@/db";
import * as schema from "@/db/schema";

// Link xác minh hết hạn sau 24 giờ
const VERIFY_EMAIL_EXPIRES_IN = 86400;

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	basePath: "/api/v1/auth",
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: [env.CORS_ORIGIN],
	database: drizzleAdapter(db, { provider: "pg", schema }),
	// Tắt log của Better Auth khi test (nó log email ở mức info khi đăng ký trùng)
	logger: { disabled: env.isTest },
	advanced: {
		database: { generateId: "uuid" },
		// IP chỉ lấy từ header do server tự đặt (xem clientIp.ts), không tin X-Forwarded-For
		ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
	},
	emailAndPassword: {
		enabled: true,
		// Bật cả phản hồi chung cho email trùng (không lộ email đã tồn tại)
		requireEmailVerification: true,
		minPasswordLength: 12,
		maxPasswordLength: 128,
		password: { hash: hashPassword, verify: verifyPassword },
		onExistingUserSignUp: async ({ user }) => {
			if (user.emailVerified) {
				sendInBackground(signupAttemptMessage(user));
				return;
			}
			// Chưa xác minh: hook đã thay mật khẩu, gửi link xác minh mới (token gắn userId như Better Auth)
			const token = await createEmailVerificationToken(
				env.BETTER_AUTH_SECRET,
				user.email,
				undefined,
				VERIFY_EMAIL_EXPIRES_IN,
				{ userId: user.id },
			);
			sendInBackground(verifyEmailMessage(user, buildVerifyUrl(token)));
		},
	},
	emailVerification: {
		sendOnSignUp: true,
		expiresIn: VERIFY_EMAIL_EXPIRES_IN,
		// Bỏ qua `url` của Better Auth (trỏ về API); link gửi đi trỏ về trang web
		sendVerificationEmail: async ({ user, token }) => {
			sendInBackground(verifyEmailMessage(user, buildVerifyUrl(token)));
		},
	},
	// Bật ở mọi môi trường (mặc định Better Auth chỉ bật ở production); lưu trong bộ nhớ, khóa theo IP tin cậy
	rateLimit: {
		enabled: true,
		storage: "memory",
		customRules: {
			"/sign-up/email": { window: 3600, max: 20 },
			"/send-verification-email": { window: 3600, max: 3 },
			"/verify-email-with-password": { window: 900, max: 10 },
		},
	},
	hooks: { before: signUpHook },
});
