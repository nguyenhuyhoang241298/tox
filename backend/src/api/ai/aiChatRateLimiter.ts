import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { StatusCodes } from "http-status-codes";

/** Body lỗi theo định dạng của Anthropic để client SDK (@anthropic-ai/sdk) đọc được. */
export function anthropicErrorBody(type: string, message: string) {
	return { type: "error" as const, error: { type, message } };
}

const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function limiter(limit: number, windowMs: number): RequestHandler {
	return rateLimit({
		windowMs,
		limit,
		standardHeaders: true,
		legacyHeaders: false,
		// Khóa theo người dùng đã đăng nhập (requireSession chạy trước), không theo IP.
		keyGenerator: (_req, res) => res.locals.session.user.id,
		// Khóa không phải IP nên bỏ cảnh báo IPv6 của express-rate-limit.
		validate: { keyGeneratorIpFallback: false },
		handler: (_req, res) => {
			res
				.status(StatusCodes.TOO_MANY_REQUESTS)
				.json(anthropicErrorBody("rate_limit_error", "Bạn đã gửi quá nhiều tin nhắn, hãy thử lại sau ít phút."));
		},
	});
}

/** Hai giới hạn theo người dùng: mỗi 10 phút và mỗi 24 giờ. */
export function createAiChatRateLimiters(opts: { per10Min: number; daily: number }): RequestHandler[] {
	return [limiter(opts.per10Min, TEN_MINUTES_MS), limiter(opts.daily, ONE_DAY_MS)];
}
