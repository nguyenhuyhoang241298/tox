import type { RequestHandler, Response } from "express";

/**
 * Đường dẫn (POST) -> thời gian phản hồi tối thiểu (ms) = p95 nhánh chậm nhất, làm tròn lên 100 ms
 * (đo 30 lần mỗi nhánh trên PGlite; đăng ký cộng 300 ms cho lần gọi HIBP vì lúc đo không có mạng).
 */
export const AUTH_RESPONSE_FLOORS_MS: Record<string, number> = {
	"/api/v1/auth/request-password-reset": 100,
	"/api/v1/auth/sign-up/email": 400,
};

type Call = { method: "writeHead" | "write" | "end"; args: unknown[] };

/**
 * Giữ phản hồi lại tới khi đủ `floor` ms kể từ lúc nhận request, để nhánh "email đã có tài khoản"
 * và "chưa có" không phân biệt được qua thời gian. Better Auth (`toNodeHandler`) gọi
 * `setHeader`, `writeHead`, `write`, `end` trực tiếp trên `res`; `setHeader` chưa gửi gì nên
 * chỉ cần giữ ba hàm còn lại rồi phát lại theo thứ tự khi đủ thời gian.
 */
export function minResponseTime(floors: Record<string, number>, now: () => number = Date.now): RequestHandler {
	return (req, res, next) => {
		const floor = req.method === "POST" ? (floors[req.path] ?? 0) : 0;
		if (floor <= 0) {
			next();
			return;
		}

		const start = now();
		const { writeHead, write, end } = res;
		const queue: Call[] = [];

		const replay = (target: Response) => {
			target.writeHead = writeHead;
			target.write = write;
			target.end = end;
			for (const call of queue) {
				(target[call.method] as (...a: unknown[]) => unknown).apply(target, call.args);
			}
		};

		res.writeHead = ((...args: unknown[]) => {
			queue.push({ method: "writeHead", args });
			return res;
		}) as Response["writeHead"];
		res.write = ((...args: unknown[]) => {
			queue.push({ method: "write", args });
			return true;
		}) as Response["write"];
		res.end = ((...args: unknown[]) => {
			queue.push({ method: "end", args });
			setTimeout(() => replay(res), Math.max(0, start + floor - now()));
			return res;
		}) as Response["end"];

		next();
	};
}
