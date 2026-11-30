import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { and, eq } from "drizzle-orm";
import { jwtVerify } from "jose";
import { JWTExpired } from "jose/errors";
import { z } from "zod";
import { db } from "@/db";
import { account, user } from "@/db/schema";

const MAX_PASSWORD_LENGTH = 128;

// Token xác minh do Better Auth/signUpAfterHook ký: luôn có email và userId.
// Token đổi email (có updateTo/requestType) không dùng được ở đây.
const tokenPayloadSchema = z.object({
	email: z.string().min(1),
	userId: z.string().min(1),
	updateTo: z.undefined(),
	requestType: z.undefined(),
});

// Mọi lỗi về token (sai chữ ký, sai dạng, không có user, userId không khớp, không có mật khẩu)
// đều trả cùng một mã để không lộ thông tin tài khoản.
function invalidToken(): APIError {
	return new APIError("BAD_REQUEST", { code: "INVALID_TOKEN", message: "Liên kết không hợp lệ" });
}

function invalidPassword(): APIError {
	return new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Mật khẩu không đúng" });
}

/**
 * Đánh dấu đã xác minh nếu user vẫn chưa xác minh và mật khẩu chưa bị thay kể từ lúc so.
 * Khóa dòng user (FOR UPDATE) giống `replacePasswordIfUnverified` nên đăng ký lại và xác minh
 * không thể đan xen: không có tài khoản đã xác minh nào mang mật khẩu chủ hộp thư không biết.
 */
async function markVerifiedIfPasswordUnchanged(
	userId: string,
	checkedHash: string,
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
		if (credential?.password !== checkedHash) return "changed";
		// Ghi thẳng bằng drizzle, KHÔNG qua internalAdapter.updateUser của Better Auth: databaseHooks
		// (user.update) và emailVerification.afterEmailVerification sẽ KHÔNG chạy. Nếu sau này cấu hình
		// các hook đó thì phải gọi tương ứng ở đây.
		await tx.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
		return "verified";
	});
}

/**
 * Thay GET /verify-email của Better Auth (bị tắt bằng disabledPaths): người dùng phải nhập lại
 * mật khẩu khi xác minh, chống chiếm trước tài khoản (spec 4.3).
 */
export function verifyEmailWithPassword() {
	return {
		id: "verify-email-with-password",
		endpoints: {
			verifyEmailWithPassword: createAuthEndpoint(
				"/verify-email-with-password",
				{
					method: "POST",
					body: z.object({ token: z.string(), password: z.string() }),
				},
				async (ctx) => {
					const { token, password } = ctx.body;

					let payload: unknown;
					try {
						({ payload } = await jwtVerify(token, new TextEncoder().encode(ctx.context.secret), {
							algorithms: ["HS256"],
						}));
					} catch (error) {
						if (error instanceof JWTExpired) {
							throw new APIError("BAD_REQUEST", { code: "TOKEN_EXPIRED", message: "Liên kết đã hết hạn" });
						}
						throw invalidToken();
					}
					const parsed = tokenPayloadSchema.safeParse(payload);
					if (!parsed.success) throw invalidToken();
					const { email, userId } = parsed.data;

					const found = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
					if (!found || found.user.id !== userId) throw invalidToken();
					if (found.user.emailVerified) return ctx.json({ status: true, alreadyVerified: true });

					const accounts = await ctx.context.internalAdapter.findAccounts(userId);
					const hash = accounts.find((a) => a.providerId === "credential")?.password;
					if (!hash) throw invalidToken();
					// Chặn mật khẩu quá dài trước khi băm (giới hạn giống lúc đăng ký)
					if (password.length > MAX_PASSWORD_LENGTH) throw invalidPassword();
					if (!(await ctx.context.password.verify({ hash, password }))) throw invalidPassword();

					const result = await markVerifiedIfPasswordUnchanged(userId, hash);
					if (result === "changed") throw invalidPassword();
					if (result === "already") return ctx.json({ status: true, alreadyVerified: true });

					const session = await ctx.context.internalAdapter.createSession(userId);
					if (!session) {
						throw new APIError("INTERNAL_SERVER_ERROR", {
							code: "FAILED_TO_CREATE_SESSION",
							message: "Không tạo được phiên đăng nhập",
						});
					}
					await setSessionCookie(ctx, { session, user: { ...found.user, emailVerified: true } });
					return ctx.json({ status: true, alreadyVerified: false });
				},
			),
		},
	} satisfies BetterAuthPlugin;
}
