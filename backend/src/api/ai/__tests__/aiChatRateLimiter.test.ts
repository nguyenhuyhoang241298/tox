import express from "express";
import request from "supertest";
import { createAiChatRateLimiters } from "@/api/ai/aiChatRateLimiter";

function appWith(opts: { per10Min: number; daily: number }) {
	const app = express();
	app.use((req, res, next) => {
		res.locals.session = { user: { id: String(req.headers["x-test-user"]) } } as typeof res.locals.session;
		next();
	});
	app.post("/chat", ...createAiChatRateLimiters(opts), (_req, res) => {
		res.json({ ok: true });
	});
	return app;
}

const LIMITED = {
	type: "error",
	error: {
		type: "rate_limit_error",
		message: "Bạn đã gửi quá nhiều tin nhắn, hãy thử lại sau ít phút.",
	},
};

describe("createAiChatRateLimiters", () => {
	it("giới hạn theo người dùng trong 10 phút", async () => {
		const app = appWith({ per10Min: 2, daily: 100 });
		const send = (id: string) => request(app).post("/chat").set("x-test-user", id);
		expect((await send("a")).status).toBe(200);
		expect((await send("a")).status).toBe(200);
		const third = await send("a");
		expect(third.status).toBe(429);
		expect(third.body).toEqual(LIMITED);
		expect((await send("b")).status).toBe(200);
	});

	it("giới hạn theo ngày", async () => {
		const app = appWith({ per10Min: 100, daily: 3 });
		const send = () => request(app).post("/chat").set("x-test-user", "a");
		for (let i = 0; i < 3; i++) expect((await send()).status).toBe(200);
		const res = await send();
		expect(res.status).toBe(429);
		expect(res.body).toEqual(LIMITED);
	});
});
