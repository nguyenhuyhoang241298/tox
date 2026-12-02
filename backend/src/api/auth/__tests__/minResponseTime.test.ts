import http from "node:http";
import type { AddressInfo } from "node:net";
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

	it("holds headers written by writeHead + write until the floor, body intact", async () => {
		const app = express();
		app.use(minResponseTime({ [PATH]: 200 }));
		// Cách better-call (Better Auth) ghi phản hồi: writeHead, write rồi end
		app.post(PATH, (_req, res) => {
			res.writeHead(201, { "content-type": "text/plain" });
			res.write("xin ");
			res.end("chào");
		});
		const server = app.listen(0);
		try {
			const { port } = server.address() as AddressInfo;
			const t0 = performance.now();
			const { status, headersMs, body } = await new Promise<{ status?: number; headersMs: number; body: string }>(
				(resolve, reject) => {
					const req = http.request({ port, path: PATH, method: "POST" }, (res) => {
						const headersMs = performance.now() - t0;
						let body = "";
						res.setEncoding("utf8");
						res.on("data", (chunk: string) => {
							body += chunk;
						});
						res.on("end", () => resolve({ status: res.statusCode, headersMs, body }));
					});
					req.on("error", reject);
					req.end();
				},
			);
			expect(headersMs).toBeGreaterThanOrEqual(195);
			expect(status).toBe(201);
			expect(body).toBe("xin chào");
		} finally {
			await new Promise((resolve) => server.close(resolve));
		}
	});

	it("a second end does not replay the response again", async () => {
		const realEnd = vi.spyOn(http.ServerResponse.prototype, "end");
		let target: unknown;
		const app = express();
		app.use(minResponseTime({ [PATH]: 100 }));
		app.post(PATH, (_req, res) => {
			target = res;
			res.writeHead(200, { "content-type": "text/plain" });
			res.end("một");
			res.end("hai");
		});

		const res = await request(app).post(PATH);
		// Chờ quá ngưỡng để lần phát lại thứ hai (nếu có) kịp chạy
		await new Promise((resolve) => setTimeout(resolve, 150));

		expect(res.status).toBe(200);
		expect(res.text).toBe("một");
		expect(realEnd.mock.contexts.filter((ctx) => ctx === target)).toHaveLength(1);
	});
});
