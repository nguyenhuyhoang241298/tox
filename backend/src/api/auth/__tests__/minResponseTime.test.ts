import express from "express";
import request from "supertest";
import { minResponseTime } from "@/api/auth/minResponseTime";

const PATH = "/api/v1/auth/sign-up/email";

function makeApp(floor: number, handlerDelayMs = 0, status = 200) {
	const app = express();
	app.use(minResponseTime({ [PATH]: floor }));
	const handler: express.RequestHandler = (_req, res) => {
		setTimeout(() => res.status(status).json({ ok: status === 200 }), handlerDelayMs);
	};
	app.post(PATH, handler);
	app.get(PATH, handler);
	app.post("/other", handler);
	return app;
}

async function timed(fn: () => PromiseLike<request.Response>) {
	const t0 = performance.now();
	const res = await fn();
	return { res, ms: performance.now() - t0 };
}

describe("minResponseTime", () => {
	it("delays a fast response to the floor", async () => {
		const { res, ms } = await timed(() => request(makeApp(200)).post(PATH));
		expect(ms).toBeGreaterThanOrEqual(195);
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ ok: true });
	});

	it("applies to error responses too", async () => {
		const { res, ms } = await timed(() => request(makeApp(200, 0, 429)).post(PATH));
		expect(ms).toBeGreaterThanOrEqual(195);
		expect(res.status).toBe(429);
	});

	it("does not delay beyond a slow handler", async () => {
		const { ms } = await timed(() => request(makeApp(100, 300)).post(PATH));
		expect(ms).toBeGreaterThanOrEqual(295);
		expect(ms).toBeLessThan(400);
	});

	it("ignores other paths and GET", async () => {
		const app = makeApp(500);
		const get = await timed(() => request(app).get(PATH));
		const other = await timed(() => request(app).post("/other"));
		expect(get.ms).toBeLessThan(50);
		expect(other.ms).toBeLessThan(50);
	});
});
