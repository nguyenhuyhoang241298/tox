import { createHash } from "node:crypto";
import { and, eq, like, lt } from "drizzle-orm";
import pino from "pino";
import { createEmailLimiter } from "@/api/auth/emailLimiter";
import { buildResetPasswordUrl, resetPasswordMessage } from "@/api/auth/emails";
import { sendInBackground } from "@/common/mailer";
import { db } from "@/db";
import { verification } from "@/db/schema";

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
