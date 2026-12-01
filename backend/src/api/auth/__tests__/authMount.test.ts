import express from "express";
import request from "supertest";
import { WARM_UP_TIMEOUT_MS, warmUpServer } from "@/api/auth/__tests__/helpers";
import { clientIp } from "@/api/auth/clientIp";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

describe("mount Better Auth", () => {
	it("GET /api/v1/auth/ok trả 200 { ok: true }", async () => {
		const { app } = await import("@/server");
		const res = await request(app).get("/api/v1/auth/ok");
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ ok: true });
	});

	it("GET /api/v1/health-check vẫn 200", async () => {
		const { app } = await import("@/server");
		const res = await request(app).get("/api/v1/health-check");
		expect(res.status).toBe(200);
	});
});

describe("clientIp", () => {
	it("ghi đè header x-tox-client-ip bằng req.ip, bỏ giá trị client gửi", async () => {
		const app = express();
		app.set("trust proxy", 1);
		app.use(clientIp);
		app.get("/", (req, res) => {
			res.json({ ip: req.headers["x-tox-client-ip"] });
		});

		const res = await request(app).get("/").set("X-Forwarded-For", "203.0.113.7").set("x-tox-client-ip", "1.1.1.1");
		expect(res.body.ip).toBe("203.0.113.7");
	});
});
