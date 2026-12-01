import { SignJWT } from "jose";
import request from "supertest";
import type { MockInstance } from "vitest";
import {
	credentialHash,
	isEmailVerified,
	mailsTo,
	ORIGIN,
	signUp,
	VERIFY_LINK,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { hashPassword } from "@/api/auth/password";
import { type Mailer, mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const VERIFY = "/api/v1/auth/verify-email-with-password";
const SIGN_IN = "/api/v1/auth/sign-in/email";
const GET_SESSION = "/api/v1/auth/get-session";
const TOKEN_IN_LINK = /#token=([\w.-]+)/;
const SECRET = "test-secret-test-secret-test-secret-123";

// restoreMocks: true trong vite.config gỡ spy sau mỗi test, nên tạo lại trong beforeEach
let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

/** Đợi đủ `count` email xác minh rồi trả token của email mới nhất. */
async function latestToken(email: string, count = 1): Promise<string> {
	await vi.waitFor(() => {
		expect(mailsTo(send, email).filter((m) => VERIFY_LINK.test(m.text))).toHaveLength(count);
	});
	const links = mailsTo(send, email).filter((m) => VERIFY_LINK.test(m.text));
	const token = links.at(-1)?.text.match(TOKEN_IN_LINK)?.[1];
	if (!token) throw new Error(`Không có token cho ${email}`);
	return token;
}

async function verify(ip: string, body: { token: string; password: string }) {
	const { app } = await import("@/server");
	return request(app).post(VERIFY).set("Origin", ORIGIN).set("X-Forwarded-For", ip).send(body);
}

async function signIn(ip: string, body: { email: string; password: string }) {
	const { app } = await import("@/server");
	return request(app).post(SIGN_IN).set("Origin", ORIGIN).set("X-Forwarded-For", ip).send(body);
}

function sessionCookie(res: request.Response): string {
	const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
	const cookie = raw?.find((c) => c.includes("session_token="));
	if (!cookie) throw new Error("Không có cookie session");
	return cookie.split(";")[0] ?? "";
}

async function userIdOf(email: string): Promise<string> {
	const { auth } = await import("@/api/auth/auth");
	const { internalAdapter } = await auth.$context;
	const found = await internalAdapter.findUserByEmail(email);
	if (!found) throw new Error(`Không có user ${email}`);
	return found.user.id;
}

function signToken(payload: Record<string, unknown>, exp: number) {
	return new SignJWT(payload)
		.setProtectedHeader({ alg: "HS256" })
		.setIssuedAt()
		.setExpirationTime(exp)
		.sign(new TextEncoder().encode(SECRET));
}

describe("xác minh email kèm mật khẩu", () => {
	it("correct password verifies, logs in, and a second call reports already verified", async () => {
		const ip = "203.0.113.21";
		const password = "mat khau chu that dai";
		await signUp(ip, { name: "An", email: "v-an@example.com", password });
		const token = await latestToken("v-an@example.com");

		const res = await verify(ip, { token, password });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ status: true, alreadyVerified: false });
		const cookie = sessionCookie(res);
		expect(res.headers["set-cookie"]?.[0]).toMatch(/HttpOnly/i);
		expect(res.headers["set-cookie"]?.[0]).toMatch(/SameSite=Lax/i);

		const { app } = await import("@/server");
		const session = await request(app).get(GET_SESSION).set("Cookie", cookie);
		expect(session.status).toBe(200);
		expect(session.body.user.email).toBe("v-an@example.com");
		expect(session.body.user.emailVerified).toBe(true);

		const again = await verify(ip, { token, password });
		expect(again.status).toBe(200);
		expect(again.body).toEqual({ status: true, alreadyVerified: true });
		expect(again.headers["set-cookie"]).toBeUndefined();
	});

	it("wrong password is rejected and email stays unverified", async () => {
		const ip = "203.0.113.22";
		await signUp(ip, { name: "Binh", email: "v-binh@example.com", password: "mat khau chu that dai" });
		const token = await latestToken("v-binh@example.com");

		const res = await verify(ip, { token, password: "mat khau sai nhung dai" });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_PASSWORD");
		expect(res.headers["set-cookie"]).toBeUndefined();
		expect(await isEmailVerified("v-binh@example.com")).toBe(false);
	});

	it("tampered, expired and mismatched tokens are rejected", async () => {
		const ip = "203.0.113.23";
		const password = "mat khau chu that dai";
		await signUp(ip, { name: "Cuong", email: "v-cuong@example.com", password });
		const token = await latestToken("v-cuong@example.com");
		const userId = await userIdOf("v-cuong@example.com");

		// Sửa ký tự đầu của phần chữ ký
		const [header, payload, signature = ""] = token.split(".");
		const flipped = signature[0] === "A" ? "B" : "A";
		const tampered = await verify(ip, { token: `${header}.${payload}.${flipped}${signature.slice(1)}`, password });
		expect(tampered.status).toBe(400);
		expect(tampered.body.code).toBe("INVALID_TOKEN");

		const past = Math.floor(Date.now() / 1000) - 1;
		const expired = await verify(ip, {
			token: await signToken({ email: "v-cuong@example.com", userId }, past),
			password,
		});
		expect(expired.status).toBe(400);
		expect(expired.body.code).toBe("TOKEN_EXPIRED");

		const future = Math.floor(Date.now() / 1000) + 3600;
		const cases = [
			{ email: "v-cuong@example.com" },
			{ email: "v-cuong@example.com", userId: "00000000-0000-4000-8000-000000000000" },
			{ email: "khong-co@example.com", userId },
		];
		for (const claims of cases) {
			const res = await verify(ip, { token: await signToken(claims, future), password });
			expect(res.status).toBe(400);
			expect(res.body.code).toBe("INVALID_TOKEN");
		}
		expect(await isEmailVerified("v-cuong@example.com")).toBe(false);
	});

	it("GET /verify-email is disabled", async () => {
		const { app } = await import("@/server");
		const ip = "203.0.113.24";
		await signUp(ip, { name: "Dung", email: "v-dung@example.com", password: "mat khau chu that dai" });
		const token = await latestToken("v-dung@example.com");

		const res = await request(app).get(`/api/v1/auth/verify-email?token=${token}`).set("X-Forwarded-For", ip);

		expect(res.status).toBe(404);
		expect(await isEmailVerified("v-dung@example.com")).toBe(false);
	});

	it("pre-registration hijack: only the latest password verifies and signs in", async () => {
		const ip = "203.0.113.25";
		const p1 = "mat khau ke gian dai";
		const p2 = "mat khau chu that dai";
		await signUp(ip, { name: "X", email: "v-x@example.com", password: p1 });
		await signUp(ip, { name: "X", email: "v-x@example.com", password: p2 });
		const token = await latestToken("v-x@example.com", 2);

		const withP1 = await verify(ip, { token, password: p1 });
		expect(withP1.status).toBe(400);
		expect(withP1.body.code).toBe("INVALID_PASSWORD");

		const withP2 = await verify(ip, { token, password: p2 });
		expect(withP2.status).toBe(200);
		expect(withP2.body).toEqual({ status: true, alreadyVerified: false });

		const signInP1 = await signIn(ip, { email: "v-x@example.com", password: p1 });
		expect(signInP1.status).not.toBe(200);
		const signInP2 = await signIn(ip, { email: "v-x@example.com", password: p2 });
		expect(signInP2.status).toBe(200);
	});

	it("sign in before verification is refused", async () => {
		const ip = "203.0.113.26";
		const password = "mat khau chu that dai";
		await signUp(ip, { name: "Em", email: "v-em@example.com", password });

		const res = await signIn(ip, { email: "v-em@example.com", password });

		expect(res.status).not.toBe(200);
		expect(res.headers["set-cookie"]).toBeUndefined();
	});

	it("password replaced during verification is not accepted", async () => {
		const { auth } = await import("@/api/auth/auth");
		const { replacePasswordIfUnverified } = await import("@/api/auth/hooks");
		const context = await auth.$context;
		const ip = "203.0.113.27";
		const p1 = "mat khau thu nhat dai";
		await signUp(ip, { name: "Giang", email: "v-giang@example.com", password: p1 });
		const token = await latestToken("v-giang@example.com");
		const userId = await userIdOf("v-giang@example.com");
		const before = await credentialHash("v-giang@example.com");

		// Ngay sau khi so mật khẩu xong, một lần đăng ký lại đã thay mật khẩu
		const originalVerify = context.password.verify;
		vi.spyOn(context.password, "verify").mockImplementation(async (input) => {
			const ok = await originalVerify(input);
			await replacePasswordIfUnverified(userId, await hashPassword("mat khau thu hai dai"), "Giang");
			return ok;
		});

		const res = await verify(ip, { token, password: p1 });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_PASSWORD");
		expect(await credentialHash("v-giang@example.com")).not.toBe(before);
		expect(await isEmailVerified("v-giang@example.com")).toBe(false);
	});

	it("rate limits by trusted IP", async () => {
		const ip = "198.51.100.30";
		for (let i = 0; i < 10; i++) {
			const res = await verify(ip, { token: "x", password: "y" });
			expect(res.status).toBe(400);
		}
		const blocked = await verify(ip, { token: "x", password: "y" });
		expect(blocked.status).toBe(429);
	});
});
