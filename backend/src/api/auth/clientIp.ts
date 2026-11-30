import type { RequestHandler } from "express";

export const CLIENT_IP_HEADER = "x-tox-client-ip";

/**
 * Better Auth đọc IP (cho rate limit) chỉ từ header này. Xóa giá trị client gửi lên
 * rồi đặt lại bằng `req.ip` (đã qua cơ chế `trust proxy` của Express) để không giả được.
 */
export const clientIp: RequestHandler = (req, _res, next) => {
	delete req.headers[CLIENT_IP_HEADER];
	if (req.ip) {
		req.headers[CLIENT_IP_HEADER] = req.ip;
	}
	next();
};
