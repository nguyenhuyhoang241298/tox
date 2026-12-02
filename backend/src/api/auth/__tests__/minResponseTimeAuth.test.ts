import { toNodeHandler } from "better-auth/node";
import express from "express";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	REQUEST_RESET,
	requestReset,
	SIGN_UP,
	signUp,
	TEST_CAPTCHA_TOKEN,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { auth } from "@/api/auth/auth";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import { clientIp } from "@/api/auth/clientIp";
import { minResponseTime } from "@/api/auth/minResponseTime";
import { mailer } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const FLOOR_MS = 300;
const PASSWORD = "mot cum tu rat dai";

// server.ts tắt ngưỡng khi test, nên dựng app riêng với ngưỡng khác 0, cùng thứ tự middleware trước Better Auth
function flooredApp() {
	const app = express();
	app.set("trust proxy", env.TRUST_PROXY);
	app.use(clientIp);
	app.use(minResponseTime({ [SIGN_UP]: FLOOR_MS, [REQUEST_RESET]: FLOOR_MS }));
	app.all("/api/v1/auth/*splat", toNodeHandler(auth));
	return app;
}

async function timedPost(path: string, ip: string, body: object) {
	const t0 = performance.now();
	const res = await request(flooredApp())
		.post(path)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.send(body);
	return { res, ms: performance.now() - t0 };
}

describe("thời gian phản hồi tối thiểu qua Better Auth thật", () => {
	it("sign-up: new and existing verified email both take at least the floor, same response shape", async () => {
		const ip = "198.51.100.61";
		await signUp(ip, { name: "Hoa", email: "floor-existing@example.com", password: PASSWORD });
		await markVerified("floor-existing@example.com");

		const fresh = await timedPost(SIGN_UP, ip, { name: "Moi", email: "floor-new@example.com", password: PASSWORD });
		const existing = await timedPost(SIGN_UP, ip, {
			name: "Hoa",
			email: "floor-existing@example.com",
			password: PASSWORD,
		});

		expect(fresh.ms).toBeGreaterThanOrEqual(FLOOR_MS - 5);
		expect(existing.ms).toBeGreaterThanOrEqual(FLOOR_MS - 5);
		expect(fresh.res.status).toBe(200);
		expect(existing.res.status).toBe(200);
		expect(existing.res.body.token).toBeNull();
		expect(Object.keys(existing.res.body).sort()).toEqual(Object.keys(fresh.res.body).sort());
		expect(Object.keys(existing.res.body.user).sort()).toEqual(Object.keys(fresh.res.body.user).sort());
	});

	it("request-password-reset: existing and unknown email both take at least the floor, same response", async () => {
		const ip = "198.51.100.62";
		await signUp(ip, { name: "Hoa", email: "floor-reset@example.com", password: PASSWORD });
		await markVerified("floor-reset@example.com");
		const unfloored = await requestReset(ip, "floor-reset-khong-co@example.com");

		const known = await timedPost(REQUEST_RESET, ip, { email: "floor-reset@example.com" });
		const unknown = await timedPost(REQUEST_RESET, ip, { email: "floor-reset-khong-co@example.com" });

		expect(known.ms).toBeGreaterThanOrEqual(FLOOR_MS - 5);
		expect(unknown.ms).toBeGreaterThanOrEqual(FLOOR_MS - 5);
		expect(known.res.status).toBe(200);
		expect({ status: unknown.res.status, body: unknown.res.body }).toEqual({
			status: unfloored.status,
			body: unfloored.body,
		});
		expect(known.res.body).toEqual(unknown.res.body);
	});
});
