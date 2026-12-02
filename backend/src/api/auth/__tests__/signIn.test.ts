import request from "supertest";
import type { MockInstance } from "vitest";
import {
	mailsTo,
	markVerified,
	ORIGIN,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { type Mailer, mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const GET_SESSION = "/api/v1/auth/get-session";
const PASSWORD = "một cụm từ đủ dài để qua";

// restoreMocks: true trong vite.config gỡ spy sau mỗi test, nên tạo lại trong beforeEach
let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

/** Tạo tài khoản (đã hoặc chưa xác minh). Mỗi test dùng IP riêng để không đụng rate limit của nhau. */
async function createUser(ip: string, email: string, verified: boolean) {
	const res = await signUp(ip, { name: "Lan", email, password: PASSWORD });
	expect(res.status).toBe(200);
	if (verified) await markVerified(email);
}

function hasSessionCookie(res: request.Response): boolean {
	const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
	return Boolean(raw?.some((c) => c.includes("session_token=") && !c.includes("session_token=;")));
}

describe("đăng nhập bằng email", () => {
	test("wrong password and unknown email get the same response", async () => {
		const ip = "10.20.0.1";
		await createUser(ip, "in-same@example.com", true);

		const wrongPassword = await signIn(ip, { email: "in-same@example.com", password: "sai mật khẩu rồi nhé" });
		const unknownEmail = await signIn(ip, { email: "in-nobody@example.com", password: "sai mật khẩu rồi nhé" });

		expect(wrongPassword.status).toBe(401);
		expect(wrongPassword.body.code).toBe("INVALID_EMAIL_OR_PASSWORD");
		expect({ status: unknownEmail.status, body: unknownEmail.body }).toEqual({
			status: wrongPassword.status,
			body: wrongPassword.body,
		});
		expect(hasSessionCookie(wrongPassword)).toBe(false);
		expect(hasSessionCookie(unknownEmail)).toBe(false);
	});

	test("unverified account with the right password gets 403 EMAIL_NOT_VERIFIED and no mail", async () => {
		const ip = "10.20.0.2";
		const email = "in-unverified@example.com";
		await createUser(ip, email, false);
		await vi.waitFor(() => expect(mailsTo(send, email)).toHaveLength(1));

		const res = await signIn(ip, { email, password: PASSWORD });

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
		expect(hasSessionCookie(res)).toBe(false);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mailsTo(send, email)).toHaveLength(1);
	});

	test("verified account signs in and gets a session cookie", async () => {
		const ip = "10.20.0.3";
		const email = "in-ok@example.com";
		await createUser(ip, email, true);

		const res = await signIn(ip, { email, password: PASSWORD });

		expect(res.status).toBe(200);
		const { app } = await import("@/server");
		const session = await request(app).get(GET_SESSION).set("Origin", ORIGIN).set("Cookie", sessionCookie(res));
		expect(session.body.user.email).toBe(email);
	});

	test("email with capitals still signs in", async () => {
		const ip = "10.20.0.4";
		await createUser(ip, "in-case@example.com", true);

		const res = await signIn(ip, { email: "In-Case@Example.com", password: PASSWORD });

		expect(res.status).toBe(200);
	});

	test("21st sign-in in a minute from one IP gets 429", async () => {
		const ip = "10.20.0.5";
		// Mỗi request một email để chỉ đụng giới hạn theo IP, không đụng bộ đếm sai theo email (AUTH-16)
		const body = (i: number) => ({ email: `in-flood-${i}@example.com`, password: "sai mật khẩu rồi nhé" });
		for (let i = 0; i < 20; i++) {
			const res = await signIn(ip, body(i));
			expect(res.status).not.toBe(429);
		}

		const res = await signIn(ip, body(20));

		expect(res.status).toBe(429);
	});
});
