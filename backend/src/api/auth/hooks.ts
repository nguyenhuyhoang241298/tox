import { APIError, createAuthMiddleware } from "better-auth/api";
import { checkPasswordPolicy, hashPassword, isPwnedPassword } from "@/api/auth/password";
import { env } from "@/common/utils/envConfig";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

/**
 * Chạy trước `/sign-up/email`:
 * - Kiểm tra chính sách mật khẩu (+ HIBP) giống hệt nhau cho email mới và email đã có.
 * - Luôn băm mật khẩu đúng một lần ở mọi nhánh để thời gian phản hồi không lộ email đã tồn tại.
 * - Chống chiếm trước tài khoản: nếu email đã có nhưng chưa xác minh, thay mật khẩu bằng mật khẩu mới
 *   (người sở hữu email thật sẽ nhận link xác minh mới qua onExistingUserSignUp).
 */
export const signUpHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== "/sign-up/email") return;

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
	// Chuẩn hóa email giống Better Auth trước khi tra cứu
	const existing = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
	if (existing?.user && existing.user.emailVerified === false) {
		await ctx.context.internalAdapter.updatePassword(existing.user.id, hash);
	}
});
