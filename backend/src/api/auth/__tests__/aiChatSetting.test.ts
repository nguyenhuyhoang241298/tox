import request from "supertest";
import {
	markVerified,
	ORIGIN,
	post,
	SIGN_IN,
	sessionCookie,
	signUp,
	TEST_CAPTCHA_TOKEN,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import { mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const GET_SESSION = "/api/v1/auth/get-session";
const UPDATE_USER = "/api/v1/auth/update-user";
const PASSWORD = "mat khau rat dai cho test";
const IP = "203.0.113.41";

async function signedInCookie(email: string): Promise<string> {
	await signUp(IP, { name: "An", email, password: PASSWORD });
	await markVerified(email);
	const { app } = await import("@/server");
	const res = await request(app)
		.post(SIGN_IN)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", IP)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.send({ email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

async function aiChatEnabled(cookie: string): Promise<unknown> {
	const { app } = await import("@/server");
	const res = await request(app).get(GET_SESSION).set("Cookie", cookie).set("X-Forwarded-For", IP);
	expect(res.status).toBe(200);
	return res.body.user.aiChatEnabled;
}

describe("cài đặt aiChatEnabled", () => {
	it("mặc định bật cho tài khoản mới", async () => {
		const cookie = await signedInCookie("ai-default@example.com");
		expect(await aiChatEnabled(cookie)).toBe(true);
	});

	it("tắt được qua update-user", async () => {
		const cookie = await signedInCookie("ai-off@example.com");
		const res = await post(UPDATE_USER, cookie, { aiChatEnabled: false }, IP);
		expect(res.status).toBe(200);
		expect(await aiChatEnabled(cookie)).toBe(false);
	});

	it("từ chối giá trị không phải boolean và giữ nguyên giá trị cũ", async () => {
		const cookie = await signedInCookie("ai-bad@example.com");
		const res = await post(UPDATE_USER, cookie, { aiChatEnabled: "no" }, IP);
		expect(res.status).toBe(400);
		expect(await aiChatEnabled(cookie)).toBe(true);
	});
});
