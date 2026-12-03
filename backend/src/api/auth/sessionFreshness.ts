// "Phiên vừa đăng nhập" (fresh) cho thao tác nhạy cảm. TOX đặt `session.freshAge: 0` của Better Auth (AUTH-19) nên
// tự kiểm tra ở đây; dùng chung cho requireFreshSession (common/middleware) và before hook (hooks.ts).
// File không import auth.ts để hooks.ts dùng được mà không vòng import.

export const SESSION_NOT_FRESH = "SESSION_NOT_FRESH";
export const FRESH_SESSION_MAX_AGE_SECONDS = 10 * 60;

/** Phiên tạo chưa quá `maxAgeSeconds` giây tính tới `now`. */
export function isSessionFresh(createdAt: Date, maxAgeSeconds: number, now: Date = new Date()): boolean {
	return now.getTime() - createdAt.getTime() < maxAgeSeconds * 1000;
}
