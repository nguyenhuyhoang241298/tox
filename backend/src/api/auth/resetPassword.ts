import { createHash } from "node:crypto";
import { and, eq, like, lt } from "drizzle-orm";
import pino from "pino";
import { createEmailLimiter } from "@/api/auth/emailLimiter";
import { buildResetPasswordUrl, passwordChangedMessage, resetPasswordMessage } from "@/api/auth/emails";
import { verifyPassword } from "@/api/auth/password";
import { signInThrottle } from "@/api/auth/signInThrottle";
import { sendInBackground } from "@/common/mailer";
import { db } from "@/db";
import { account, user, verification } from "@/db/schema";

const logger = pino({ name: "reset-password" });

/** Tiền tố identifier mà Better Auth lưu trong bảng `verification` cho token đặt lại mật khẩu. */
export const RESET_PASSWORD_PREFIX = "reset-password:";
/** Link đặt lại mật khẩu hết hạn sau 30 phút. */
export const RESET_PASSWORD_EXPIRES_IN = 1800;

/**
 * Mật khẩu mới đã qua chính sách, chuyển từ before hook sang `onPasswordReset` của cùng một request.
 * Khóa là `ctx.request`: Better Auth truyền nguyên tham chiếu `input.request` cho before hook, endpoint
 * và `onPasswordReset({ user }, ctx.request)`. Không có request (gọi nội bộ) thì không lưu.
 */
export const pendingResetPasswords = new WeakMap<Request, string>();

/** Lấy và xóa mật khẩu mới đã ghi nhớ của request (dùng một lần). */
export function takePendingResetPassword(request: Request | undefined): string | undefined {
	if (!request) return undefined;
	const password = pendingResetPasswords.get(request);
	pendingResetPasswords.delete(request);
	return password;
}

/** Mỗi email xin tối đa 3 link / giờ; vượt thì before hook trả 200 giả, không tạo token, không gửi thư. */
export const resetRequestLimiter = createEmailLimiter({ max: 3, windowMs: 3_600_000 });

/**
 * Băm identifier trước khi lưu: lộ bảng `verification` cũng không lộ token dùng được.
 * Giữ tiền tố để `storeIdentifier.overrides` và việc dọn dẹp theo tiền tố vẫn khớp.
 */
export async function hashResetIdentifier(identifier: string): Promise<string> {
	return RESET_PASSWORD_PREFIX + createHash("sha256").update(identifier).digest("base64url");
}

/** Gửi thư đặt lại mật khẩu. Bỏ qua `url` của Better Auth (trỏ về API); link trỏ về trang web. */
export async function sendResetPasswordEmail({
	user,
	token,
}: {
	user: { id: string; email: string; name: string };
	token: string;
}): Promise<void> {
	// Xóa link cũ chạy nền cùng lúc gửi thư; lỗi chỉ ghi log, không làm hỏng request
	void hashResetIdentifier(RESET_PASSWORD_PREFIX + token)
		.then((identifier) => deleteOlderResetTokens(user.id, identifier))
		.catch((err) => logger.error({ err }, "Xóa link đặt lại cũ thất bại"));
	sendInBackground(resetPasswordMessage(user, buildResetPasswordUrl(token)));
}

/**
 * Xóa các link đặt lại cũ của user (tạo trước link hiện tại) để chỉ link mới nhất dùng được.
 * Ghi thẳng bằng drizzle: databaseHooks KHÔNG chạy (giống hooks.ts/verifyEmailPlugin.ts).
 */
export async function deleteOlderResetTokens(userId: string, currentIdentifier: string): Promise<void> {
	const [current] = await db
		.select({ createdAt: verification.createdAt })
		.from(verification)
		.where(eq(verification.identifier, currentIdentifier));
	if (!current) return;
	await db
		.delete(verification)
		.where(
			and(
				eq(verification.value, userId),
				like(verification.identifier, `${RESET_PASSWORD_PREFIX}%`),
				lt(verification.createdAt, current.createdAt),
			),
		);
}

/**
 * Đặt lại mật khẩu xong thì coi email là đã xác minh (bấm được link trong hộp thư = sở hữu email).
 * Chạy sau transaction đổi mật khẩu của Better Auth, nên giữa hai bước một request đăng ký lại
 * (authAfterHook) có thể đã thay mật khẩu của tài khoản chưa xác minh. Khóa dòng user (FOR UPDATE,
 * giống `replacePasswordIfUnverified`) rồi so mật khẩu đang lưu với mật khẩu vừa đặt: chỉ đánh dấu khi
 * vẫn khớp, để kẻ đăng ký lại không nhận được tài khoản đã xác minh.
 */
export async function markVerifiedAfterReset(
	userId: string,
	newPassword: string,
): Promise<"verified" | "already" | "changed"> {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.select({ emailVerified: user.emailVerified })
			.from(user)
			.where(eq(user.id, userId))
			.for("update");
		if (!row) return "changed";
		if (row.emailVerified) return "already";
		const [credential] = await tx
			.select({ password: account.password })
			.from(account)
			.where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
		const hash = credential?.password;
		if (!hash || !(await verifyPassword({ hash, password: newPassword }))) {
			logger.warn({ userId }, "Mật khẩu đã bị thay sau khi đặt lại, không đánh dấu email đã xác minh");
			return "changed";
		}
		// Ghi thẳng bằng drizzle, KHÔNG qua internalAdapter.updateUser của Better Auth: databaseHooks
		// (user.update) và emailVerification.afterEmailVerification sẽ KHÔNG chạy. Nếu sau này cấu hình
		// các hook đó thì phải gọi tương ứng ở đây.
		await tx.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
		return "verified";
	});
}

/**
 * `emailAndPassword.onPasswordReset`: báo cho chủ hộp thư rằng mật khẩu vừa đổi, và đánh dấu email đã
 * xác minh nếu chưa. Lỗi khi đánh dấu chỉ ghi log: mật khẩu đã đổi thật nên request vẫn trả 200
 * (người dùng còn nút gửi lại link xác minh hoặc đặt lại lần nữa).
 */
export async function onPasswordReset(
	{ user: resetUser }: { user: { id: string; email: string; name: string; emailVerified: boolean } },
	request: Request | undefined,
): Promise<void> {
	// Chủ hộp thư vừa chứng minh sở hữu email: mở khóa đăng nhập ngay
	signInThrottle.clear(resetUser.email);
	// Lấy luôn (và xóa khỏi WeakMap) dù đã xác minh hay chưa: mật khẩu rõ không nằm lại trong bộ nhớ
	const newPassword = takePendingResetPassword(request);
	sendInBackground(passwordChangedMessage(resetUser));
	if (resetUser.emailVerified) return;
	if (!newPassword) {
		// Không xảy ra khi đi qua before hook; ghi lại để thấy nếu Better Auth đổi cách truyền request
		logger.warn({ userId: resetUser.id }, "Không có mật khẩu mới đã ghi nhớ, bỏ qua đánh dấu email đã xác minh");
		return;
	}
	try {
		await markVerifiedAfterReset(resetUser.id, newPassword);
	} catch (err) {
		logger.error({ err, userId: resetUser.id }, "Đánh dấu email đã xác minh sau khi đặt lại thất bại");
	}
}
