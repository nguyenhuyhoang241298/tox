import request from "supertest";
import type { MockInstance } from "vitest";
import {
	changePassword,
	credentialHash,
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
const OLD_PASSWORD = "mat khau cu rat dai";
const NEW_PASSWORD = "mat khau moi rat dai";
const WRONG_PASSWORD = "khong phai mat khau";
const CHANGED_SUBJECT = "Mật khẩu TOX của bạn vừa được thay đổi";

let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

/** Tạo user đã xác minh rồi đăng nhập; trả cookie phiên. */
async function signedInUser(ip: string, email: string): Promise<string> {
	await signUp(ip, { name: "An", email, password: OLD_PASSWORD });
	await markVerified(email);
	const res = await signIn(ip, { email, password: OLD_PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

async function sessionOf(cookie: string) {
	const { app } = await import("@/server");
	return request(app).get(GET_SESSION).set("Origin", ORIGIN).set("Cookie", cookie);
}

describe("đổi mật khẩu", () => {
	it("đổi thành công: mật khẩu mới dùng được, mật khẩu cũ không, có thư báo", async () => {
		const ip = "203.0.113.61";
		const email = "cp-ok@example.com";
		const cookie = await signedInUser(ip, email);

		const res = await changePassword(ip, cookie, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect((await signIn(ip, { email, password: NEW_PASSWORD })).status).toBe(200);
		expect((await signIn(ip, { email, password: OLD_PASSWORD })).status).toBe(401);
		await vi.waitFor(() => {
			expect(mailsTo(send, email).map((m) => m.subject)).toContain(CHANGED_SUBJECT);
		});
	});

	it("thu hồi phiên khác, phiên hiện tại vẫn dùng được", async () => {
		const ip = "203.0.113.62";
		const email = "cp-revoke@example.com";
		const cookieA = await signedInUser(ip, email);
		const cookieB = sessionCookie(await signIn(ip, { email, password: OLD_PASSWORD }));

		const res = await changePassword(ip, cookieA, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		const newCookie = sessionCookie(res);
		expect((await sessionOf(newCookie)).body?.user?.email).toBe(email);
		expect((await sessionOf(cookieB)).body).toBeNull();
	});

	it("gửi revokeOtherSessions false vẫn thu hồi phiên khác", async () => {
		const ip = "203.0.113.63";
		const email = "cp-force-revoke@example.com";
		const cookieA = await signedInUser(ip, email);
		const cookieB = sessionCookie(await signIn(ip, { email, password: OLD_PASSWORD }));

		const res = await changePassword(ip, cookieA, {
			currentPassword: OLD_PASSWORD,
			newPassword: NEW_PASSWORD,
			revokeOtherSessions: false,
		});

		expect(res.status).toBe(200);
		expect((await sessionOf(cookieB)).body).toBeNull();
	});

	it("mật khẩu hiện tại sai: 400 INVALID_PASSWORD, không gửi thư", async () => {
		const ip = "203.0.113.64";
		const email = "cp-wrong@example.com";
		const cookie = await signedInUser(ip, email);

		const res = await changePassword(ip, cookie, { currentPassword: WRONG_PASSWORD, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_PASSWORD");
		// Thư gửi nền: chờ một nhịp rồi mới khẳng định không có
		await new Promise((r) => setTimeout(r, 50));
		expect(mailsTo(send, email).map((m) => m.subject)).not.toContain(CHANGED_SUBJECT);
	});

	it.each([
		["có chữ tox", "cp-policy-word@example.com", "day la mat khau tox rat dai", "PASSWORD_CONTAINS_BLOCKED_WORD"],
		["trùng email", "cp-policy-email@example.com", "cp-policy-email@example.com", "PASSWORD_MATCHES_EMAIL"],
	])("mật khẩu mới %s thì 400 đúng mã và mật khẩu không đổi", async (_, email, newPassword, code) => {
		const ip = "203.0.113.65";
		const cookie = await signedInUser(ip, email);
		const before = await credentialHash(email);

		const res = await changePassword(ip, cookie, { currentPassword: OLD_PASSWORD, newPassword });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe(code);
		expect(await credentialHash(email)).toBe(before);
	});

	it("sai 5 lần thì lần thứ 6 bị 429 kể cả đúng mật khẩu", async () => {
		const email = "cp-throttle@example.com";
		const cookie = await signedInUser("203.0.113.66", email);
		// Mỗi request một IP: không chạm rate limit theo IP
		for (let i = 0; i < 5; i++) {
			const res = await changePassword(`198.51.100.${i + 1}`, cookie, {
				currentPassword: WRONG_PASSWORD,
				newPassword: NEW_PASSWORD,
			});
			expect(res.status).toBe(400);
		}

		const blocked = await changePassword("198.51.100.10", cookie, {
			currentPassword: OLD_PASSWORD,
			newPassword: NEW_PASSWORD,
		});

		expect(blocked.status).toBe(429);
		expect(blocked.body.code).toBe("CHANGE_PASSWORD_THROTTLED");
		expect(blocked.body.retryAfter).toBeGreaterThan(0);
		expect(Number(blocked.headers["retry-after"])).toBe(blocked.body.retryAfter);

		const otherCookie = await signedInUser("203.0.113.67", "cp-throttle-other@example.com");
		const other = await changePassword("198.51.100.11", otherCookie, {
			currentPassword: OLD_PASSWORD,
			newPassword: NEW_PASSWORD,
		});
		expect(other.status).toBe(200);
	});

	it("6 request sai gửi song song: tối đa 5 lần được so mật khẩu", async () => {
		const email = "cp-parallel@example.com";
		const cookie = await signedInUser("203.0.113.70", email);

		const responses = await Promise.all(
			Array.from({ length: 6 }, (_, i) =>
				changePassword(`198.51.100.${i + 40}`, cookie, {
					currentPassword: WRONG_PASSWORD,
					newPassword: NEW_PASSWORD,
				}),
			),
		);

		const statuses = responses.map((r) => r.status);
		expect(statuses.filter((s) => s === 400).length).toBeLessThanOrEqual(5);
		expect(statuses).toContain(429);
	});

	it("không gửi revokeOtherSessions vẫn thu hồi phiên khác", async () => {
		const ip = "203.0.113.71";
		const email = "cp-omit-revoke@example.com";
		const cookieA = await signedInUser(ip, email);
		const cookieB = sessionCookie(await signIn(ip, { email, password: OLD_PASSWORD }));

		const res = await changePassword(ip, cookieA, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

		expect(res.status).toBe(200);
		expect((await sessionOf(cookieB)).body).toBeNull();
	});

	it("vi phạm chính sách không tính là sai", async () => {
		const email = "cp-policy-count@example.com";
		const cookie = await signedInUser("203.0.113.68", email);
		for (let i = 0; i < 6; i++) {
			const res = await changePassword(`198.51.100.${i + 20}`, cookie, {
				currentPassword: OLD_PASSWORD,
				newPassword: "mat khau co chu toeic dai",
			});
			expect(res.status).toBe(400);
		}

		const ok = await changePassword("198.51.100.30", cookie, {
			currentPassword: OLD_PASSWORD,
			newPassword: NEW_PASSWORD,
		});
		expect(ok.status).toBe(200);
	});

	it("không có phiên thì 401", async () => {
		const res = await changePassword("203.0.113.69", null, {
			currentPassword: OLD_PASSWORD,
			newPassword: NEW_PASSWORD,
		});
		expect(res.status).toBe(401);
	});
});
