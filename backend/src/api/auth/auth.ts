import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { captcha } from "better-auth/plugins/captcha";
import { z } from "zod";
import { captchaOptions } from "@/api/auth/captcha";
import { CLIENT_IP_HEADER } from "@/api/auth/clientIp";
import { buildVerifyUrl, signupAttemptMessage, verifyEmailMessage } from "@/api/auth/emails";
import { validateUserInfo } from "@/api/auth/googleLinking";
import { notifyManualGoogleLink } from "@/api/auth/googleLinkNotice";
import { authAfterHook, authBeforeHook, VERIFY_EMAIL_EXPIRES_IN } from "@/api/auth/hooks";
import { passkeyOptions, passkeyUsage } from "@/api/auth/passkey";
import { hashPassword, verifyPassword } from "@/api/auth/password";
import {
	hashResetIdentifier,
	onPasswordReset,
	RESET_PASSWORD_EXPIRES_IN,
	RESET_PASSWORD_PREFIX,
	sendResetPasswordEmail,
} from "@/api/auth/resetPassword";
import { DEFAULT_ROLE } from "@/api/auth/roles";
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
	emailVerification: {
		sendOnSignUp: true,
		expiresIn: VERIFY_EMAIL_EXPIRES_IN,
		// Bỏ qua `url` của Better Auth (trỏ về API); link gửi đi trỏ về trang web
		sendVerificationEmail: async ({ user, token }) => {
			sendInBackground(verifyEmailMessage(user, buildVerifyUrl(token)));
		},
	},
	// Đăng nhập Google (AUTH-31): chỉ bật khi có đủ GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET (AUTH-30).
	// Scope mặc định openid email profile; select_account để máy dùng chung không tự vào nhầm tài khoản Google.
	socialProviders: env.googleEnabled
		? {
				google: {
					clientId: env.GOOGLE_CLIENT_ID as string,
					clientSecret: env.GOOGLE_CLIENT_SECRET as string,
					prompt: "select_account",
				},
			}
		: {},
	account: {
		// Token Google không dùng tới nhưng Better Auth vẫn lưu: mã hóa để không nằm dạng rõ trong DB
		encryptOAuthTokens: true,
		// KHÔNG đặt trustedProviders: khi đó Better Auth bỏ qua email_verified lúc tự gộp (AUTH-32).
		// Quy tắc @gmail.com / hd nằm ở validateUserInfo (googleLinking.ts).
		accountLinking: { enabled: true, requireLocalEmailVerified: true, allowDifferentEmails: false },
	},
	user: {
		validateUserInfo,
		// Bật/tắt bong bóng chat AI theo tài khoản (AI-04); web đọc từ get-session, ghi bằng update-user
		// Better Auth không tự kiểm tra kiểu của additionalFields nên cần validator.input (z.boolean() nghiêm ngặt: "no" → 400).
		additionalFields: {
			aiChatEnabled: {
				type: "boolean",
				required: false,
				defaultValue: true,
				input: true,
				validator: { input: z.boolean() },
			},
			// Vai trò (EXAM-02): get-session trả về để web ẩn/hiện menu Quản trị.
			// input: false → sign-up / update-user không đặt được; đổi bằng script cli/setUserRole.ts.
			role: {
				type: "string",
				required: false,
				defaultValue: DEFAULT_ROLE,
				input: false,
			},
		},
	},
	// Thư báo khi người dùng tự liên kết Google (AUTH-33); đăng ký mới / tự gộp không có state.link nên không gửi
	databaseHooks: { account: { create: { after: (created) => notifyManualGoogleLink(created) } } },
	// freshAge: 0 tắt kiểm tra "phiên vừa đăng nhập" của Better Auth để /list-sessions luôn dùng được (AUTH-19).
	// Thao tác nhạy cảm tự kiểm tra bằng requireFreshSession / isSessionFresh (common/middleware/requireSession.ts).
	// Hệ quả: /unlink-account của Better Auth không còn đòi phiên fresh; before hook (hooks.ts) chặn cả /link-social và
	// /unlink-account khi phiên tạo từ 10 phút trở lên (AUTH-33).
	// expiresIn (7 ngày) và updateAge (1 ngày) giữ mặc định.
	session: { freshAge: 0 },
	// Lỗi OAuth trước khi có state (không có errorCallbackURL) cũng về trang đăng nhập của web
	onAPIError: { errorURL: `${env.CORS_ORIGIN}/login` },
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
			"/sign-in/social": { window: 60, max: 20 },
			// Thay mặc định của Better Auth: người dùng có thể đăng xuất vài thiết bị liên tiếp trong trang Bảo mật
			"/revoke-session": { window: 60, max: 30 },
			"/revoke-other-sessions": { window: 60, max: 30 },
			// Thay mặc định 3 lần/10 giây: người dùng thử lại sau lỗi (email Google khác, phải đăng nhập lại) (AUTH-33)
			"/link-social": { window: 60, max: 10 },
			"/unlink-account": { window: 60, max: 10 },
			// Passkey: Conditional UI gọi generate-authenticate-options mỗi lần mở /login (lớp học dùng chung IP);
			// verify-authentication tương đương /sign-in/email; đăng ký giống /link-social; sửa/xóa thoải mái hơn
			"/passkey/generate-authenticate-options": { window: 60, max: 60 },
			"/passkey/verify-authentication": { window: 60, max: 20 },
			"/passkey/generate-register-options": { window: 60, max: 10 },
			"/passkey/verify-registration": { window: 60, max: 10 },
			"/passkey/update-passkey": { window: 60, max: 30 },
			"/passkey/delete-passkey": { window: 60, max: 30 },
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
		// Passkey (AUTH-40); passkeyUsage thêm cột last_used_at (ghi giá trị ở after hook)
		passkey(passkeyOptions(env)),
		passkeyUsage(),
	],
});
