import { createHash } from "node:crypto";
import { buildResetPasswordUrl, resetPasswordMessage } from "@/api/auth/emails";
import { sendInBackground } from "@/common/mailer";

/** Tiền tố identifier mà Better Auth lưu trong bảng `verification` cho token đặt lại mật khẩu. */
export const RESET_PASSWORD_PREFIX = "reset-password:";
/** Link đặt lại mật khẩu hết hạn sau 30 phút. */
export const RESET_PASSWORD_EXPIRES_IN = 1800;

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
	sendInBackground(resetPasswordMessage(user, buildResetPasswordUrl(token)));
}
