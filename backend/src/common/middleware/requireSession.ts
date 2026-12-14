import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { StatusCodes } from "http-status-codes";
import { auth } from "@/api/auth/auth";
import { hasRole, type Role } from "@/api/auth/roles";
import { FRESH_SESSION_MAX_AGE_SECONDS, isSessionFresh, SESSION_NOT_FRESH } from "@/api/auth/sessionFreshness";
import { ServiceResponse } from "@/common/models/serviceResponse";

// Middleware cho các API ngoài /api/v1/auth (AUTH-06).
//
// requireFreshSession dùng ngưỡng RIÊNG (mặc định 10 phút), không dựa vào `session.freshAge` của Better Auth:
// TOX đặt freshAge: 0 để /list-sessions luôn dùng được (AUTH-19), nên kiểm tra "phiên vừa đăng nhập" cho thao tác
// nhạy cảm (hủy liên kết Google, xóa passkey…) nằm ở đây hoặc ở hook dùng isSessionFresh.
// Không bật cookie cache của Better Auth: getSession luôn đọc DB, phiên vừa bị thu hồi bị từ chối ngay.

export { FRESH_SESSION_MAX_AGE_SECONDS, isSessionFresh, SESSION_NOT_FRESH };

export type AuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

declare global {
	namespace Express {
		interface Locals {
			/** Có sau requireSession / requireFreshSession. */
			session: AuthSession;
		}
	}
}

const unauthorized = () => ServiceResponse.failure("Bạn cần đăng nhập", null, StatusCodes.UNAUTHORIZED);

/** Bắt buộc đăng nhập; gắn phiên vào `res.locals.session`. */
export const requireSession: RequestHandler = async (req, res, next) => {
	try {
		const current = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
		if (!current) {
			res.status(StatusCodes.UNAUTHORIZED).json(unauthorized());
			return;
		}
		res.locals.session = current;
		next();
	} catch (err) {
		next(err);
	}
};

/** Như requireSession, và phiên phải được tạo trong `maxAgeSeconds` giây gần đây (403 SESSION_NOT_FRESH). */
export function requireFreshSession({
	maxAgeSeconds = FRESH_SESSION_MAX_AGE_SECONDS,
}: {
	maxAgeSeconds?: number;
} = {}): RequestHandler {
	return (req, res, next) => {
		requireSession(req, res, (err?: unknown) => {
			if (err) {
				next(err);
				return;
			}
			if (!isSessionFresh(new Date(res.locals.session.session.createdAt), maxAgeSeconds)) {
				res
					.status(StatusCodes.FORBIDDEN)
					.json(
						ServiceResponse.failure(
							"Vì an toàn, hãy đăng nhập lại",
							{ code: SESSION_NOT_FRESH },
							StatusCodes.FORBIDDEN,
						),
					);
				return;
			}
			next();
		});
	};
}

/**
 * Như requireSession, và vai trò của tài khoản phải nằm trong `allowed` (EXAM-02).
 * Chưa đăng nhập: 401. Sai vai trò: 403, không nói tài nguyên có tồn tại hay không.
 */
export function requireRole(allowed: readonly Role[]): RequestHandler {
	return (req, res, next) => {
		requireSession(req, res, (err?: unknown) => {
			if (err) {
				next(err);
				return;
			}
			if (!hasRole(res.locals.session.user, allowed)) {
				res
					.status(StatusCodes.FORBIDDEN)
					.json(ServiceResponse.failure("Bạn không có quyền thực hiện thao tác này", null, StatusCodes.FORBIDDEN));
				return;
			}
			next();
		});
	};
}
