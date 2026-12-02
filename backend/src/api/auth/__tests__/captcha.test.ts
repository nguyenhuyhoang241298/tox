import request from "supertest";
import type { MockInstance } from "vitest";
import {
	markVerified,
	ORIGIN,
	REQUEST_RESET,
	SIGN_IN,
	SIGN_UP,
	signUp,
	TEST_CAPTCHA_TOKEN,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { type Mailer, mailer } from "@/common/mailer";
import { captchaStub } from "@/test/captchaStub";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const PASSWORD = "một cụm từ đủ dài để qua";

let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

/** Gửi POST như trình duyệt; `token` undefined thì không gắn header CAPTCHA. */
async function post(path: string, ip: string, body: object, token?: string) {
	const { app } = await import("@/server");
	const req = request(app).post(path).set("Origin", ORIGIN).set("X-Forwarded-For", ip);
	if (token !== undefined) req.set("x-captcha-response", token);
	return req.send(body);
}

let ipSeq = 0;
/** Mỗi test một IP để không đụng rate limit của nhau. */
const nextIp = () => `10.40.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

describe.each([
	["sign-up", SIGN_UP, { name: "Lan", email: "cap-up@example.com", password: PASSWORD }],
	["sign-in", SIGN_IN, { email: "cap-in@example.com", password: PASSWORD }],
	["request-password-reset", REQUEST_RESET, { email: "cap-reset@example.com" }],
])("captcha trên %s", (_name, path, body) => {
	test("missing header → 400 MISSING_RESPONSE, siteverify not called", async () => {
		const res = await post(path, nextIp(), body);
		expect(res.status).toBe(400);
		expect(res.body.code).toBe("MISSING_RESPONSE");
		expect(captchaStub.calls).toHaveLength(0);
	});

	test("rejected token → 403 VERIFICATION_FAILED", async () => {
		captchaStub.mode = "fail";
		const res = await post(path, nextIp(), body, TEST_CAPTCHA_TOKEN);
		expect(res.status).toBe(403);
		expect(res.body.code).toBe("VERIFICATION_FAILED");
	});

	test("Cloudflare unreachable → 500 UNKNOWN_ERROR (fail-closed)", async () => {
		captchaStub.mode = "error";
		const res = await post(path, nextIp(), body, TEST_CAPTCHA_TOKEN);
		expect(res.status).toBe(500);
		expect(res.body.code).toBe("UNKNOWN_ERROR");
		expect(send).not.toHaveBeenCalled();
	});

	test("valid token is forwarded with the client IP", async () => {
		const ip = nextIp();
		const res = await post(path, ip, body, TEST_CAPTCHA_TOKEN);
		expect([400, 403, 500]).not.toContain(res.status);
		expect(captchaStub.calls).toEqual([{ secret: expect.any(String), response: TEST_CAPTCHA_TOKEN, remoteip: ip }]);
	});
});

test("failed captcha does not count as a wrong password", async () => {
	const ip = nextIp();
	const email = "cap-count@example.com";
	expect((await signUp(ip, { name: "Lan", email, password: PASSWORD })).status).toBe(200);
	await markVerified(email);

	captchaStub.mode = "fail";
	for (let i = 0; i < 10; i++) {
		const res = await post(SIGN_IN, ip, { email, password: "sai mật khẩu rồi nhé" }, TEST_CAPTCHA_TOKEN);
		expect(res.status).toBe(403);
	}

	captchaStub.mode = "pass";
	const ok = await post(SIGN_IN, ip, { email, password: PASSWORD }, TEST_CAPTCHA_TOKEN);
	expect(ok.status).toBe(200);
});

test("rate limit by IP runs before siteverify", async () => {
	const ip = nextIp();
	const body = { email: "cap-rl@example.com", password: PASSWORD };
	for (let i = 0; i < 20; i++) {
		expect((await post(SIGN_IN, ip, body)).status).toBe(400);
	}
	expect((await post(SIGN_IN, ip, body, TEST_CAPTCHA_TOKEN)).status).toBe(429);
	expect(captchaStub.calls).toHaveLength(0);
});
