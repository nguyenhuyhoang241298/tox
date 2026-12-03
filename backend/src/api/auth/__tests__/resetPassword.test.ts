import { and, eq, like } from "drizzle-orm";
import request from "supertest";
import type { MockInstance } from "vitest";
import {
	insertGoogleAccount,
	isEmailVerified,
	latestResetToken,
	mailsTo,
	markVerified,
	ORIGIN,
	RESET,
	RESET_LINK,
	requestReset,
	resetPassword,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { hashPassword } from "@/api/auth/password";
import {
	hashResetIdentifier,
	markVerifiedAfterReset,
	RESET_PASSWORD_PREFIX,
	resetRequestLimiter,
} from "@/api/auth/resetPassword";
import { type Mailer, mailer } from "@/common/mailer";
import { account, user } from "@/db/schema";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const GET_SESSION = "/api/v1/auth/get-session";
const OLD_PASSWORD = "mat khau cu rat dai";
const NEW_PASSWORD = "mat khau moi rat dai";

let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

async function verifiedUser(ip: string, email: string) {
	await signUp(ip, { name: "An", email, password: OLD_PASSWORD });
	await markVerified(email);
}

describe("đặt lại mật khẩu", () => {
	it("email có và không có tài khoản trả cùng status và body", async () => {
		const ip = "203.0.113.41";
		await verifiedUser(ip, "r-same@example.com");

		const known = await requestReset(ip, "r-same@example.com");
		const unknown = await requestReset(ip, "r-same-khong-co@example.com");

		expect(known.status).toBe(200);
		expect(unknown.status).toBe(200);
		expect(known.body).toEqual(unknown.body);
	});

	it("link trong thư đúng dạng và token không lưu rõ trong DB", async () => {
		const ip = "203.0.113.42";
		const email = "r-link@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);

		const token = await latestResetToken(send, email);

		expect(mailsToText(email)).toMatch(RESET_LINK);
		const { db } = await import("@/db");
		const { verification } = await import("@/db/schema");
		const { auth } = await import("@/api/auth/auth");
		const found = await (await auth.$context).internalAdapter.findUserByEmail(email);
		// Các test khác trong file dùng chung DB, nên chỉ xét dòng của user này (value = id user)
		const rows = (await db.select().from(verification)).filter((r) => r.value === found?.user.id);
		expect(rows.filter((r) => r.identifier.includes(token))).toHaveLength(0);
		expect(rows.filter((r) => r.identifier.startsWith("reset-password:"))).toHaveLength(1);
		// Việc xóa link cũ dựa vào đúng định dạng này
		expect(rows.find((r) => r.identifier.startsWith("reset-password:"))?.identifier).toBe(
			await hashResetIdentifier(RESET_PASSWORD_PREFIX + token),
		);
	});

	it("đặt lại xong đăng nhập bằng mật khẩu mới, không bằng mật khẩu cũ, không có cookie session", async () => {
		const ip = "203.0.113.43";
		const email = "r-ok@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect(String(res.headers["set-cookie"] ?? "")).not.toContain("session_token=");
		expect((await signIn(ip, { email, password: NEW_PASSWORD })).status).toBe(200);
		expect((await signIn(ip, { email, password: OLD_PASSWORD })).status).toBe(401);
	});

	it("đặt lại thu hồi mọi phiên cũ", async () => {
		const ip = "203.0.113.44";
		const email = "r-revoke@example.com";
		await verifiedUser(ip, email);
		const cookie = sessionCookie(await signIn(ip, { email, password: OLD_PASSWORD }));
		const { app } = await import("@/server");
		const before = await request(app).get(GET_SESSION).set("Cookie", cookie);
		expect(before.body?.user?.email).toBe(email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		const after = await request(app).get(GET_SESSION).set("Cookie", cookie);
		expect(after.body).toBeNull();
	});

	it("token dùng lần hai trả INVALID_TOKEN", async () => {
		const ip = "203.0.113.45";
		const email = "r-twice@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);
		expect((await resetPassword(ip, { token, newPassword: NEW_PASSWORD })).status).toBe(200);

		const again = await resetPassword(ip, { token, newPassword: "mat khau moi thu hai" });

		expect(again.status).toBe(400);
		expect(again.body.code).toBe("INVALID_TOKEN");
	});

	it("token hết hạn trả INVALID_TOKEN", async () => {
		const ip = "203.0.113.46";
		const email = "r-expired@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);
		const { db } = await import("@/db");
		const { verification } = await import("@/db/schema");
		const { auth } = await import("@/api/auth/auth");
		const found = await (await auth.$context).internalAdapter.findUserByEmail(email);
		// Chỉ hết hạn dòng của user này (DB dùng chung giữa các test trong file)
		await db
			.update(verification)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(and(like(verification.identifier, "reset-password:%"), eq(verification.value, found?.user.id ?? "")));

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_TOKEN");
	});

	it("tài khoản chưa có mật khẩu đặt được mật khẩu lần đầu", async () => {
		const ip = "203.0.113.47";
		const email = "r-nopass@example.com";
		// Chèn thẳng vào DB: internalAdapter.createUser ngoài request bị validateUserInfo (googleLinking.ts) chặn
		const { db } = await import("@/db");
		await db.insert(user).values({ name: "Binh", email, emailVerified: true });
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect((await signIn(ip, { email, password: NEW_PASSWORD })).status).toBe(200);
	});

	it("GET reset-password/:token trả 404", async () => {
		const { app } = await import("@/server");
		const res = await request(app).get("/api/v1/auth/reset-password/abc?callbackURL=/");
		expect(res.status).toBe(404);
	});

	it.each([
		"/api/v1/auth/x/../reset-password/abc",
		"/api/v1/auth/%2e/reset-password/abc",
		"/api/v1/auth/./reset-password/abc",
	])("GET reset-password/:token không vượt được bằng dấu chấm: %s", async (path) => {
		const { app } = await import("@/server");
		const res = await request(app).get(`${path}?callbackURL=/`);
		expect(res.status).toBe(404);
		expect(res.headers.location ?? "").not.toContain("token");
	});

	it("IP xin link lần thứ 11 trong giờ bị 429", async () => {
		const ip = "198.51.100.41";
		for (let i = 0; i < 10; i++) {
			expect((await requestReset(ip, `r-limit-${i}@example.com`)).status).toBe(200);
		}
		expect((await requestReset(ip, "r-limit-10@example.com")).status).toBe(429);
	});

	it("cùng email lần 4 trong giờ vẫn trả 200 cùng body nhưng không gửi thư", async () => {
		const email = "r-email-limit@example.com";
		await verifiedUser("203.0.113.51", email);

		const first = await requestReset("203.0.113.52", email);
		await requestReset("203.0.113.53", email);
		await requestReset("203.0.113.54", email);
		const fourth = await requestReset("203.0.113.55", email);

		expect(fourth.status).toBe(200);
		expect(fourth.body).toEqual(first.body);
		await latestResetToken(send, email, 3);
		// Cho thư thứ 4 (nếu có lỗi) đủ thời gian để xuất hiện
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(send.mock.calls.filter(([m]) => m.to === email && RESET_LINK.test(m.text))).toHaveLength(3);
	});

	it("chuỗi không thể là email (thiếu @ hoặc quá 254 ký tự) không vào bộ đếm email, để Better Auth tự xử lý", async () => {
		const allow = vi.spyOn(resetRequestLimiter, "allow");
		try {
			// Thiếu @: Better Auth trả 400 cả 4 lần (nếu bộ đếm có xét thì lần 4 sẽ thành 200 im lặng)
			for (let n = 0; n < 4; n++) {
				const res = await requestReset("203.0.113.70", "khong-co-a-cong");
				expect(res.status).toBe(400);
				expect(res.body.code).toBe("VALIDATION_ERROR");
			}
			// Quá 254 ký tự: Better Auth không chặn độ dài nên trả body thành công như email không có tài khoản
			const tooLong = `${"a".repeat(250)}@example.com`;
			expect((await requestReset("203.0.113.71", tooLong)).status).toBe(200);
			expect(allow).not.toHaveBeenCalled();
		} finally {
			allow.mockRestore();
		}
	});

	it("xin link hai lần: link 1 hết hiệu lực, link 2 dùng được", async () => {
		const email = "r-two-links@example.com";
		await verifiedUser("203.0.113.56", email);
		await requestReset("203.0.113.57", email);
		const token1 = await latestResetToken(send, email);
		await requestReset("203.0.113.58", email);
		const token2 = await latestResetToken(send, email, 2);
		// Xóa link cũ chạy nền, đợi đến khi chỉ còn một dòng của user này
		const { db } = await import("@/db");
		const { verification } = await import("@/db/schema");
		const { auth } = await import("@/api/auth/auth");
		const found = await (await auth.$context).internalAdapter.findUserByEmail(email);
		await vi.waitFor(async () => {
			const rows = await db
				.select()
				.from(verification)
				.where(and(like(verification.identifier, "reset-password:%"), eq(verification.value, found?.user.id ?? "")));
			expect(rows).toHaveLength(1);
		});

		const old = await resetPassword("203.0.113.59", { token: token1, newPassword: NEW_PASSWORD });
		const fresh = await resetPassword("203.0.113.59", { token: token2, newPassword: NEW_PASSWORD });

		expect(old.status).toBe(400);
		expect(old.body.code).toBe("INVALID_TOKEN");
		expect(fresh.status).toBe(200);
	});

	it('mật khẩu mới chứa "tox" trả PASSWORD_CONTAINS_BLOCKED_WORD và token vẫn dùng được', async () => {
		const ip = "203.0.113.60";
		const email = "r-policy@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const blocked = await resetPassword(ip, { token, newPassword: "mat khau tox rat dai" });
		const ok = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(blocked.status).toBe(400);
		expect(blocked.body.code).toBe("PASSWORD_CONTAINS_BLOCKED_WORD");
		expect(ok.status).toBe(200);
	});

	it("mật khẩu mới trùng email trả PASSWORD_MATCHES_EMAIL", async () => {
		const ip = "203.0.113.61";
		const email = "r-matches@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: email });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("PASSWORD_MATCHES_EMAIL");
	});

	it("token chỉ nằm trong query hoặc body token rỗng vẫn bị kiểm tra chính sách, token dùng lại được", async () => {
		const ip = "203.0.113.62";
		const email = "r-query@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);
		const { app } = await import("@/server");
		const post = (body: object) =>
			request(app).post(`${RESET}?token=${token}`).set("Origin", ORIGIN).set("X-Forwarded-For", ip).send(body);

		const onlyQuery = await post({ newPassword: "mat khau tox rat dai" });
		const emptyBody = await post({ token: "", newPassword: "mat khau tox rat dai" });
		const ok = await post({ newPassword: NEW_PASSWORD });

		expect(onlyQuery.status).toBe(400);
		expect(onlyQuery.body.code).toBe("PASSWORD_CONTAINS_BLOCKED_WORD");
		expect(emptyBody.status).toBe(400);
		expect(emptyBody.body.code).toBe("PASSWORD_CONTAINS_BLOCKED_WORD");
		expect(ok.status).toBe(200);
	});

	it("tài khoản chưa xác minh đặt lại xong thì đã xác minh và đăng nhập được", async () => {
		const ip = "203.0.113.63";
		const email = "r-unverified@example.com";
		await signUp(ip, { name: "An", email, password: OLD_PASSWORD });
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect(await isEmailVerified(email)).toBe(true);
		expect((await signIn(ip, { email, password: NEW_PASSWORD })).status).toBe(200);
	});

	it("đặt lại gửi thư mật khẩu đã thay đổi", async () => {
		const ip = "203.0.113.64";
		const email = "r-changed-mail@example.com";
		await verifiedUser(ip, email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		await vi.waitFor(() => {
			expect(mailsTo(send, email).filter((m) => m.subject === "Mật khẩu TOX của bạn vừa được thay đổi")).toHaveLength(
				1,
			);
		});
	});

	it('markVerifiedAfterReset trả "changed" và không đánh dấu khi mật khẩu đang lưu đã bị thay', async () => {
		const ip = "203.0.113.65";
		const email = "r-race@example.com";
		await signUp(ip, { name: "An", email, password: OLD_PASSWORD });
		const { db } = await import("@/db");
		const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
		const userId = row?.id ?? "";
		await db
			.update(account)
			.set({ password: await hashPassword("mat khau ke khac dai") })
			.where(eq(account.userId, userId));

		const result = await markVerifiedAfterReset(userId, "mat khau chu that dai");

		expect(result).toBe("changed");
		expect(await isEmailVerified(email)).toBe(false);
	});

	it("user chỉ có Google đặt được mật khẩu lần đầu", async () => {
		const ip = "203.0.113.66";
		const email = "r-google-only@example.com";
		const { db } = await import("@/db");
		await db.insert(user).values({ name: "An", email, emailVerified: true });
		await insertGoogleAccount(email);
		await requestReset(ip, email);
		const token = await latestResetToken(send, email);

		const res = await resetPassword(ip, { token, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
		const providers = (
			await db
				.select({ providerId: account.providerId })
				.from(account)
				.where(eq(account.userId, row?.id ?? ""))
		)
			.map((a) => a.providerId)
			.sort();
		expect(providers).toEqual(["credential", "google"]);
		expect((await signIn(ip, { email, password: NEW_PASSWORD })).status).toBe(200);
	});

	function mailsToText(email: string): string {
		return send.mock.calls
			.map(([m]) => m)
			.filter((m) => m.to === email)
			.map((m) => m.text)
			.join("\n");
	}
});
