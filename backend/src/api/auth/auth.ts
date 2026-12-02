import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { captcha } from "better-auth/plugins/captcha";
import { captchaOptions } from "@/api/auth/captcha";
import { CLIENT_IP_HEADER } from "@/api/auth/clientIp";
import { buildVerifyUrl, signupAttemptMessage, verifyEmailMessage } from "@/api/auth/emails";
import { googleSocialProviders, stripGoogleTokens, validateGoogleUserInfo } from "@/api/auth/google";
import { authAfterHook, authBeforeHook, VERIFY_EMAIL_EXPIRES_IN } from "@/api/auth/hooks";
import { hashPassword, verifyPassword } from "@/api/auth/password";
import {
	hashResetIdentifier,
	onPasswordReset,
	RESET_PASSWORD_EXPIRES_IN,
	RESET_PASSWORD_PREFIX,
	sendResetPasswordEmail,
} from "@/api/auth/resetPassword";
import { verifyEmailWithPassword } from "@/api/auth/verifyEmailPlugin";
import { sendInBackground } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	basePath: "/api/v1/auth",
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: [env.CORS_ORIGIN],
	database: drizzleAdapter(db, { provider: "pg", schema }),
	// Tắt log của Better Auth khi test: nó in WARN cho mật khẩu quá ngắn/quá dài, làm bẩn output test
	logger: { disabled: env.isTest },
	advanced: {
		database: { generateId: "uuid" },
		// IP chỉ lấy từ header do server tự đặt (xem clientIp.ts), không tin X-Forwarded-For
		ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
		// Better Auth mặc định tắt kiểm tra origin/CSRF khi NODE_ENV=test; ghi rõ để mọi môi trường giống production
		disableOriginCheck: false,
	},
	emailAndPassword: {
		enabled: true,
		// Bật cả phản hồi chung cho email trùng (không lộ email đã tồn tại)
		requireEmailVerification: true,
		minPasswordLength: 12,
		maxPasswordLength: 128,
		password: { hash: hashPassword, verify: verifyPassword },
		resetPasswordTokenExpiresIn: RESET_PASSWORD_EXPIRES_IN,
		// Đổi mật khẩu xong đăng xuất mọi thiết bị
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: ({ user, token }) => sendResetPasswordEmail({ user, token }),
		// Gửi thư "mật khẩu đã thay đổi"; email chưa xác minh thì đánh dấu đã xác minh (khóa dòng, so mật khẩu)
		onPasswordReset,
		// Email đã xác minh: báo cho chủ hộp thư. Email chưa xác minh do after hook (hooks.ts) xử lý
		// (thay mật khẩu rồi mới gửi link mới, chỉ khi request đã qua mọi bước kiểm tra).
		onExistingUserSignUp: async ({ user }) => {
			if (user.emailVerified) {
				sendInBackground(signupAttemptMessage(user));
			}
		},
	},
	// Đăng nhập bằng Google (AUTH-31). Chỉ bật khi có GOOGLE_CLIENT_ID/SECRET (production bắt buộc có)
	socialProviders: googleSocialProviders(env),
	account: {
		// Không cập nhật token mỗi lần đăng nhập (TOX không lưu token Google, xem stripGoogleTokens)
		updateAccountOnSignIn: false,
		// Liên kết tự động (AUTH-32, docs/architecture/auth.md mục 4.3). KHÔNG đưa "google" vào trustedProviders:
		// provider được tin thì Better Auth bỏ qua email_verified khi tự liên kết. Quy tắc @gmail.com/hd nằm ở
		// validateGoogleUserInfo.
		accountLinking: {
			enabled: true,
			requireLocalEmailVerified: true,
			allowDifferentEmails: false,
		},
	},
	user: { validateUserInfo: validateGoogleUserInfo },
	databaseHooks: {
		account: { create: { before: stripGoogleTokens }, update: { before: stripGoogleTokens } },
	},
	// Lỗi OAuth không biết trang nào bắt đầu (thiếu/sai state) thì về trang đăng nhập của web, không về trang lỗi của API
	onAPIError: { errorURL: `${env.CORS_ORIGIN}/login` },
	emailVerification: {
		sendOnSignUp: true,
		expiresIn: VERIFY_EMAIL_EXPIRES_IN,
		// Bỏ qua `url` của Better Auth (trỏ về API); link gửi đi trỏ về trang web
		sendVerificationEmail: async ({ user, token }) => {
			sendInBackground(verifyEmailMessage(user, buildVerifyUrl(token)));
		},
	},
	// Chỉ token đặt lại mật khẩu được băm khi lưu; token xác minh email là JWT nên giữ nguyên
	verification: {
		storeIdentifier: {
			default: "plain",
			overrides: { [RESET_PASSWORD_PREFIX]: { hash: hashResetIdentifier } },
		},
	},
	// Bật ở mọi môi trường (mặc định Better Auth chỉ bật ở production); lưu trong bộ nhớ, khóa theo IP tin cậy
	rateLimit: {
		enabled: true,
		storage: "memory",
		customRules: {
			"/sign-up/email": { window: 3600, max: 20 },
			// Thay mặc định của Better Auth (3 lần/10 giây): gõ sai vài lần liền là bị chặn, lớp học dùng chung IP.
			// Chặn theo tài khoản (chờ tăng dần, khóa tạm) nằm ở before hook (hooks.ts, signInThrottle.ts).
			"/sign-in/email": { window: 60, max: 20 },
			"/send-verification-email": { window: 3600, max: 3 },
			"/verify-email-with-password": { window: 900, max: 10 },
			"/request-password-reset": { window: 3600, max: 10 },
			"/reset-password": { window: 900, max: 10 },
			// Thay mặc định 3 lần/10 giây của Better Auth; chặn theo user (nhập sai mật khẩu hiện tại) ở hooks.ts
			"/change-password": { window: 900, max: 10 },
			// Thay mặc định 3 lần/10 giây của mọi đường /sign-in*: bắt đầu luồng Google chỉ tạo state, lớp học dùng chung IP
			"/sign-in/social": { window: 60, max: 30 },
		},
	},
	hooks: { before: authBeforeHook, after: authAfterHook },
	// Xác minh email phải nhập lại mật khẩu (chống chiếm trước tài khoản), nên tắt GET mặc định
	disabledPaths: ["/verify-email"],
	plugins: [
		// CAPTCHA Turnstile cho đăng ký, đăng nhập, xin link đặt lại (fail-closed). Plugin chạy ở onRequest:
		// sau rate limit theo IP, trước before hook, nên CAPTCHA sai không bị tính là lần đăng nhập sai.
		captcha(captchaOptions(env)),
		verifyEmailWithPassword(),
	],
});
