import request from "supertest";
import type { MockInstance } from "vitest";
import {
	latestResetToken,
	markVerified,
	ORIGIN,
	requestReset,
	resetPassword,
	SIGN_IN,
	signIn,
	signUp,
	TEST_CAPTCHA_TOKEN,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import { type Mailer, mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const PASSWORD = "một cụm từ đủ dài để qua";
const WRONG_PASSWORD = "sai mật khẩu rồi nhé";
const NEW_PASSWORD = "cụm từ mới cũng đủ dài nhé";

// restoreMocks: true trong vite.config gỡ spy sau mỗi test, nên tạo lại trong beforeEach
let send: MockInstance<Mailer["send"]>;
// Đồng hồ giả: bộ đếm đọc Date.now() lúc gọi, nên tiến `offset` là tiến thời gian của bộ đếm
let offset: number;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
	offset = 0;
	const base = Date.now();
	vi.spyOn(Date, "now").mockImplementation(() => base + offset);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

/** Tạo tài khoản (đã hoặc chưa xác minh). Mỗi test dùng IP và email riêng. */
async function createUser(ip: string, email: string, verified: boolean) {
	const res = await signUp(ip, { name: "Lan", email, password: PASSWORD });
	expect(res.status).toBe(200);
	if (verified) await markVerified(email);
}

/** Gửi `n` lần sai mật khẩu, tiến đồng hồ 20 giây trước mỗi lần (qua mọi thời gian chờ ≤ 16 giây). */
async function failTimes(ip: string, email: string, n: number): Promise<request.Response[]> {
	const responses: request.Response[] = [];
	for (let i = 0; i < n; i++) {
		offset += 20_000;
		responses.push(await signIn(ip, { email, password: WRONG_PASSWORD }));
	}
	return responses;
}

function hasSessionCookie(res: request.Response): boolean {
	const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
	return Boolean(raw?.some((c) => c.includes("session_token=") && !c.includes("session_token=;")));
}

function summary(res: request.Response) {
	return [res.status, res.body?.code, res.body?.retryAfter];
}

describe("khóa tạm khi đăng nhập sai", () => {
	test("locks after 10 failures, even with the right password", async () => {
		const ip = "10.21.0.1";
		const email = "lock-ten@example.com";
		await createUser(ip, email, true);

		const failures = await failTimes(ip, email, 10);
		const res = await signIn(ip, { email, password: PASSWORD });

		expect(failures.map((r) => r.status)).toEqual(Array(10).fill(401));
		expect(res.status).toBe(429);
		expect(res.body.code).toBe("ACCOUNT_LOCKED");
		expect(res.body.retryAfter).toBe(900);
		expect(res.headers["retry-after"]).toBe("900");
		expect(hasSessionCookie(res)).toBe(false);
	});

	test("throttles the 6th attempt right after the 5th failure", async () => {
		const ip = "10.21.0.2";
		const email = "lock-sixth@example.com";
		await createUser(ip, email, true);

		await failTimes(ip, email, 5);
		const res = await signIn(ip, { email, password: PASSWORD });

		expect(res.status).toBe(429);
		expect(res.body.code).toBe("SIGN_IN_THROTTLED");
		expect(res.body.retryAfter).toBe(1);
		expect(res.headers["retry-after"]).toBe("1");
	});

	test("unknown email gets the same sequence", async () => {
		const known = "lock-known@example.com";
		await createUser("10.21.0.3", known, true);

		// Mỗi chuỗi một IP: hai chuỗi cộng lại vượt giới hạn 20 request/phút theo IP của Better Auth
		async function sequence(ip: string, email: string) {
			const steps = await failTimes(ip, email, 5);
			// Thử ngay sau lần sai thứ 5: phải chờ
			steps.push(await signIn(ip, { email, password: WRONG_PASSWORD }));
			steps.push(...(await failTimes(ip, email, 5)));
			// Thử ngay sau lần sai thứ 10: đang khóa
			steps.push(await signIn(ip, { email, password: WRONG_PASSWORD }));
			return steps.map(summary);
		}

		const knownSteps = await sequence("10.21.0.3", known);
		const unknownSteps = await sequence("10.21.0.10", "lock-nobody@example.com");

		expect(knownSteps.at(5)).toEqual([429, "SIGN_IN_THROTTLED", 1]);
		expect(knownSteps.at(-1)).toEqual([429, "ACCOUNT_LOCKED", 900]);
		expect(unknownSteps).toEqual(knownSteps);
	});

	test("blocked attempt does not verify the password", async () => {
		const ip = "10.21.0.4";
		const email = "lock-noverify@example.com";
		await createUser(ip, email, true);
		// Better Auth giữ tham chiếu tới hàm băm/kiểm tra từ lúc cấu hình, nên spy trên module `@/api/auth/password`
		// không bắt được. Spy trên context dùng chung của Better Auth: mỗi request copy nông context này, nên
		// `password` và `internalAdapter` là cùng object mà endpoint gọi.
		const { auth } = await import("@/api/auth/auth");
		const context = await auth.$context;
		const verify = vi.spyOn(context.password, "verify");
		const hash = vi.spyOn(context.password, "hash");
		const findUser = vi.spyOn(context.internalAdapter, "findUserByEmail");

		await failTimes(ip, email, 10);
		// Đối chứng: các lần chưa bị chặn đi qua đúng những hàm đang spy
		expect(verify).toHaveBeenCalledTimes(10);
		verify.mockClear();
		hash.mockClear();
		findUser.mockClear();

		const res = await signIn(ip, { email, password: PASSWORD });

		expect(res.status).toBe(429);
		expect(verify).not.toHaveBeenCalled();
		expect(hash).not.toHaveBeenCalled();
		expect(findUser).not.toHaveBeenCalled();
	});

	test("password reset unlocks", async () => {
		const ip = "10.21.0.5";
		const email = "lock-reset@example.com";
		await createUser(ip, email, true);
		await failTimes(ip, email, 10);
		expect((await signIn(ip, { email, password: PASSWORD })).status).toBe(429);

		expect((await requestReset(ip, email)).status).toBe(200);
		const token = await latestResetToken(send, email);
		expect((await resetPassword(ip, { token, newPassword: NEW_PASSWORD })).status).toBe(200);

		const res = await signIn(ip, { email, password: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect(hasSessionCookie(res)).toBe(true);
	});

	test("right password on unverified account clears the counter", async () => {
		const ip = "10.21.0.6";
		const email = "lock-unverified@example.com";
		await createUser(ip, email, false);

		await failTimes(ip, email, 9);
		offset += 20_000;
		const right = await signIn(ip, { email, password: PASSWORD });
		const after = await failTimes(ip, email, 4);

		expect(right.status).toBe(403);
		expect(right.body.code).toBe("EMAIL_NOT_VERIFIED");
		expect(after.map((r) => r.status)).toEqual(Array(4).fill(401));
	});

	test("success clears the counter", async () => {
		const ip = "10.21.0.7";
		const email = "lock-success@example.com";
		await createUser(ip, email, true);

		await failTimes(ip, email, 9);
		offset += 20_000;
		const right = await signIn(ip, { email, password: PASSWORD });
		const after = await failTimes(ip, email, 4);

		expect(right.status).toBe(200);
		expect(after.map((r) => r.status)).toEqual(Array(4).fill(401));
	});

	test("normalized email shares the counter", async () => {
		const ip = "10.21.0.8";
		const email = "in-case@example.com";
		await createUser(ip, email, true);

		// Email có khoảng trắng bị Better Auth trả 400 INVALID_EMAIL (không kiểm tra mật khẩu, không tính là sai),
		// nên khóa bằng chữ hoa rồi kiểm tra cả hai biến thể đều bị chặn chung một bộ đếm.
		const failures = await failTimes(ip, "In-Case@Example.com", 10);
		const lower = await signIn(ip, { email, password: PASSWORD });
		const padded = await signIn(ip, { email: " In-Case@Example.com ", password: PASSWORD });

		expect(failures.map((r) => r.status)).toEqual(Array(10).fill(401));
		expect(summary(lower)).toEqual([429, "ACCOUNT_LOCKED", 900]);
		expect(summary(padded)).toEqual([429, "ACCOUNT_LOCKED", 900]);
	});

	test("malformed body is not counted", async () => {
		const ip = "10.21.0.9";
		const email = "lock-malformed@example.com";
		await createUser(ip, email, true);
		const { app } = await import("@/server");

		for (let i = 0; i < 12; i++) {
			const res = await request(app)
				.post(SIGN_IN)
				.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
				.set("Origin", ORIGIN)
				.set("X-Forwarded-For", ip)
				.send({ email, password: 123 });
			expect(res.status).toBe(400);
		}
		const res = await signIn(ip, { email, password: PASSWORD });

		expect(res.status).toBe(200);
	});
});
