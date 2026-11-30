import { APIError, createAuthMiddleware, createEmailVerificationToken, isAPIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { buildVerifyUrl, verifyEmailMessage } from "@/api/auth/emails";
import { checkPasswordPolicy, hashPassword, isPwnedPassword } from "@/api/auth/password";
import { sendInBackground } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { db } from "@/db";
import { account, user } from "@/db/schema";

const SIGN_UP_PATH = "/sign-up/email";
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
// Link xác minh hết hạn sau 24 giờ
export const VERIFY_EMAIL_EXPIRES_IN = 86400;

interface PendingPasswordReplace {
	userId: string;
	email: string;
	name: string;
	hash: string;
}

/**
 * Dữ liệu chuyển từ before hook sang after hook của cùng một request.
 * Khóa là `ctx.context`: Better Auth tạo object này mới cho mỗi request (dispatchAuthEndpoint:
 * `context: { ...input.context, returned, responseHeaders, session }`) và truyền nguyên tham chiếu
 * cho before hook, endpoint và after hook. Nếu vì lý do nào đó không khớp thì after hook không làm gì
 * (an toàn: không đổi mật khẩu).
 */
const pendingReplaces = new WeakMap<object, PendingPasswordReplace>();

/**
 * Chạy trước `/sign-up/email`:
 * - Kiểm tra chính sách mật khẩu (+ HIBP) giống hệt nhau cho email mới và email đã có.
 * - Luôn băm mật khẩu đúng một lần ở mọi nhánh để thời gian phản hồi không lộ email đã tồn tại.
 * - KHÔNG ghi gì vào DB: lúc này body chưa được Better Auth kiểm tra (schema, origin/CSRF chạy
 *   bên trong endpoint, sau before hook). Chỉ ghi nhớ hash để after hook dùng.
 */
export const signUpBeforeHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== SIGN_UP_PATH) return;

	const { email, password } = (ctx.body ?? {}) as { email?: unknown; password?: unknown };
	// Dữ liệu sai kiểu hoặc độ dài ngoài 12–128: để Better Auth tự trả lỗi chuẩn (PASSWORD_TOO_SHORT/LONG...)
	if (typeof email !== "string" || typeof password !== "string") return;
	if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) return;

	const policyCode = checkPasswordPolicy(password, email);
	if (policyCode) {
		throw new APIError("BAD_REQUEST", { code: policyCode, message: "Mật khẩu không đạt yêu cầu" });
	}
	if (env.HIBP_ENABLED && (await isPwnedPassword(password))) {
		throw new APIError("BAD_REQUEST", {
			code: "PASSWORD_COMPROMISED",
			message: "Mật khẩu đã xuất hiện trong các vụ lộ dữ liệu",
		});
	}

	const hash = await hashPassword(password);
	// Chuẩn hóa email giống Better Auth trước khi tra cứu (chỉ đọc)
	const existing = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
	if (existing?.user && existing.user.emailVerified === false) {
		pendingReplaces.set(ctx.context, {
			userId: existing.user.id,
			email: existing.user.email,
			name: existing.user.name,
			hash,
		});
	}
});

/**
 * Chống chiếm trước tài khoản: đăng ký lại email đã có nhưng chưa xác minh thì thay mật khẩu
 * và gửi link xác minh mới cho chủ hộp thư.
 * Ghi ở after hook vì after hook chỉ chạy sau khi endpoint đã kiểm tra body và origin; endpoint lỗi
 * thì `ctx.context.returned` là APIError và ta bỏ qua, nên request không hợp lệ không đổi được mật khẩu.
 * Link mới chỉ gửi sau khi đã cập nhật mật khẩu xong, và chỉ khi lúc ghi tài khoản vẫn chưa xác minh.
 */
export const signUpAfterHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== SIGN_UP_PATH) return;
	const pending = pendingReplaces.get(ctx.context);
	if (!pending) return;
	pendingReplaces.delete(ctx.context);

	const returned = ctx.context.returned;
	if (!returned || isAPIError(returned) || returned instanceof Response) return;

	// Chủ thật có thể vừa xác minh giữa before hook và lúc này: khi đó không ghi, không gửi link
	if (!(await replacePasswordIfUnverified(pending.userId, pending.hash))) return;
	// Token gắn userId giống Better Auth để bước xác minh đối chiếu đúng user
	const token = await createEmailVerificationToken(
		env.BETTER_AUTH_SECRET,
		pending.email,
		undefined,
		VERIFY_EMAIL_EXPIRES_IN,
		{ userId: pending.userId },
	);
	sendInBackground(verifyEmailMessage(pending, buildVerifyUrl(token)));
});

/**
 * Thay mật khẩu credential của user chỉ khi user vẫn chưa xác minh tại thời điểm ghi.
 * Khóa dòng user (FOR UPDATE) trong cùng transaction để không lọt giữa lúc kiểm tra và lúc ghi;
 * bước xác minh (verifyEmailPlugin) cũng khóa dòng này trước khi đặt emailVerified, nên hai việc
 * chạy tuần tự. Trả về `true` nếu đã ghi.
 */
export async function replacePasswordIfUnverified(userId: string, hash: string): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.select({ emailVerified: user.emailVerified })
			.from(user)
			.where(eq(user.id, userId))
			.for("update");
		if (!row || row.emailVerified) return false;
		// Cùng điều kiện với internalAdapter.updatePassword của Better Auth
		const updated = await tx
			.update(account)
			.set({ password: hash })
			.where(and(eq(account.userId, userId), eq(account.providerId, "credential"), eq(account.accountId, userId)))
			.returning({ id: account.id });
		return updated.length > 0;
	});
}
