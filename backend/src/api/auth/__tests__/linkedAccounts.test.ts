import { and, eq } from "drizzle-orm";
import {
	ageSessions,
	mailsTo,
	markVerified,
	ORIGIN,
	post,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { mailer } from "@/common/mailer";
import { account, user } from "@/db/schema";

// env được đọc lúc import server, nên đặt biến Google trước mọi import động
vi.hoisted(() => {
	process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
	process.env.GOOGLE_CLIENT_SECRET = "test-secret";
});

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const LINK = "/api/v1/auth/link-social";
const UNLINK = "/api/v1/auth/unlink-account";
const PASSWORD = "mat khau rat dai cho test";
const LINK_BODY = { provider: "google", callbackURL: `${ORIGIN}/settings/security` };

/** Tạo user đã xác minh, đăng nhập, trả cookie phiên. */
async function signedInUser(ip: string, email: string): Promise<string> {
	await signUp(ip, { name: "An", email, password: PASSWORD });
	await markVerified(email);
	const res = await signIn(ip, { email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

async function userId(email: string): Promise<string> {
	const { db } = await import("@/db");
	const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
	if (!row) throw new Error(`Không có user ${email}`);
	return row.id;
}

/** Chèn tài khoản Google cho user, trả id (cột `account.id`). */
async function insertGoogleAccount(email: string): Promise<string> {
	const { db } = await import("@/db");
	const [row] = await db
		.insert(account)
		.values({ accountId: `g-${email}`, providerId: "google", userId: await userId(email) })
		.returning({ id: account.id });
	if (!row) throw new Error("Không chèn được tài khoản Google");
	return row.id;
}

async function accountIdOf(email: string, providerId: string): Promise<string | undefined> {
	const { db } = await import("@/db");
	const [row] = await db
		.select({ id: account.id })
		.from(account)
		.where(and(eq(account.userId, await userId(email)), eq(account.providerId, providerId)));
	return row?.id;
}

describe("/link-social cần phiên fresh", () => {
	it("phiên tạo hơn 10 phút trước thì 403 SESSION_NOT_FRESH", async () => {
		const email = "la-link-old@example.com";
		const cookie = await signedInUser("203.0.113.101", email);
		await ageSessions(email, 11 * 60);

		const res = await post(LINK, cookie, LINK_BODY, "203.0.113.101");

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
	});

	it("phiên vừa đăng nhập thì trả URL Google", async () => {
		const cookie = await signedInUser("203.0.113.102", "la-link-new@example.com");

		const res = await post(LINK, cookie, LINK_BODY, "203.0.113.102");

		expect(res.status).toBe(200);
		expect(new URL(res.body.url).origin).toBe("https://accounts.google.com");
	});

	it("liên kết thẳng bằng idToken (không qua Google, không thư báo) bị từ chối", async () => {
		const email = "la-link-idtoken@example.com";
		const cookie = await signedInUser("203.0.113.116", email);

		const res = await post(LINK, cookie, { provider: "google", idToken: { token: "x.y.z" } }, "203.0.113.116");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("ID_TOKEN_LINK_DISABLED");
		expect(await accountIdOf(email, "google")).toBeUndefined();
	});

	it("chưa đăng nhập thì 401", async () => {
		const res = await post(LINK, null, LINK_BODY, "203.0.113.103");
		expect(res.status).toBe(401);
	});
});

describe("/unlink-account", () => {
	it("phiên tạo hơn 10 phút trước thì 403 SESSION_NOT_FRESH", async () => {
		const email = "la-unlink-old@example.com";
		const cookie = await signedInUser("203.0.113.104", email);
		const googleId = await insertGoogleAccount(email);
		await ageSessions(email, 11 * 60);

		const res = await post(UNLINK, cookie, { accountId: googleId }, "203.0.113.104");

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
		expect(await accountIdOf(email, "google")).toBe(googleId);
	});

	it("không hủy được mật khẩu (credential)", async () => {
		const email = "la-unlink-cred@example.com";
		const cookie = await signedInUser("203.0.113.105", email);
		await insertGoogleAccount(email);
		const credentialId = await accountIdOf(email, "credential");

		const res = await post(UNLINK, cookie, { accountId: credentialId }, "203.0.113.105");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("CANNOT_UNLINK_PASSWORD");
		expect(await accountIdOf(email, "credential")).toBe(credentialId);
	});

	it("hủy Google khi còn mật khẩu", async () => {
		const email = "la-unlink-ok@example.com";
		const cookie = await signedInUser("203.0.113.106", email);
		const googleId = await insertGoogleAccount(email);

		const res = await post(UNLINK, cookie, { accountId: googleId }, "203.0.113.106");

		expect(res.status).toBe(200);
		expect(await accountIdOf(email, "google")).toBeUndefined();
	});

	it("không hủy được cách đăng nhập cuối cùng", async () => {
		const email = "la-unlink-last@example.com";
		const cookie = await signedInUser("203.0.113.107", email);
		const googleId = await insertGoogleAccount(email);
		const { db } = await import("@/db");
		await db.delete(account).where(eq(account.id, (await accountIdOf(email, "credential")) as string));

		const res = await post(UNLINK, cookie, { accountId: googleId }, "203.0.113.107");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("FAILED_TO_UNLINK_LAST_ACCOUNT");
		expect(await accountIdOf(email, "google")).toBe(googleId);
	});

	it("accountId Google của user khác thì 400 ACCOUNT_NOT_FOUND, không xóa gì", async () => {
		const cookieA = await signedInUser("203.0.113.108", "la-other-a@example.com");
		await insertGoogleAccount("la-other-a@example.com");
		await signedInUser("203.0.113.108", "la-other-b@example.com");
		const googleB = await insertGoogleAccount("la-other-b@example.com");

		const res = await post(UNLINK, cookieA, { accountId: googleB }, "203.0.113.108");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("ACCOUNT_NOT_FOUND");
		expect(await accountIdOf("la-other-b@example.com", "google")).toBe(googleB);
	});

	it("accountId mật khẩu của user khác cũng chỉ ra ACCOUNT_NOT_FOUND", async () => {
		const cookieA = await signedInUser("203.0.113.109", "la-othercred-a@example.com");
		await insertGoogleAccount("la-othercred-a@example.com");
		await signedInUser("203.0.113.109", "la-othercred-b@example.com");
		const credentialB = await accountIdOf("la-othercred-b@example.com", "credential");

		const res = await post(UNLINK, cookieA, { accountId: credentialB }, "203.0.113.109");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("ACCOUNT_NOT_FOUND");
		expect(await accountIdOf("la-othercred-b@example.com", "credential")).toBe(credentialB);
	});
});

describe("rate limit liên kết / hủy liên kết: 10 lần/phút/IP", () => {
	it("/link-social lần thứ 11 thì 429", async () => {
		const cookie = await signedInUser("203.0.113.110", "la-rl-link@example.com");
		const statuses: number[] = [];
		for (let i = 0; i < 11; i++) statuses.push((await post(LINK, cookie, LINK_BODY, "203.0.113.111")).status);
		expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
		expect(statuses[10]).toBe(429);
	});

	it("/unlink-account lần thứ 11 thì 429", async () => {
		const cookie = await signedInUser("203.0.113.112", "la-rl-unlink@example.com");
		const statuses: number[] = [];
		for (let i = 0; i < 11; i++)
			statuses.push((await post(UNLINK, cookie, { accountId: "x" }, "203.0.113.113")).status);
		expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
		expect(statuses[10]).toBe(429);
	});
});

describe("thư báo hủy liên kết Google", () => {
	const SUBJECT = "Tài khoản Google vừa được hủy liên kết khỏi TOX";

	it("hủy Google thành công thì gửi thư đã hủy liên kết", async () => {
		const email = "la-mail-ok@example.com";
		const cookie = await signedInUser("203.0.113.114", email);
		const googleId = await insertGoogleAccount(email);

		expect((await post(UNLINK, cookie, { accountId: googleId }, "203.0.113.114")).status).toBe(200);

		await vi.waitFor(() => {
			expect(mailsTo(vi.mocked(mailer.send), email).map((m) => m.subject)).toContain(SUBJECT);
		});
	});

	it("hủy thất bại (mật khẩu, cách cuối cùng) thì không gửi thư", async () => {
		const email = "la-mail-fail@example.com";
		const cookie = await signedInUser("203.0.113.115", email);
		const googleId = await insertGoogleAccount(email);
		const credentialId = await accountIdOf(email, "credential");
		expect((await post(UNLINK, cookie, { accountId: credentialId }, "203.0.113.115")).status).toBe(400);
		const { db } = await import("@/db");
		await db.delete(account).where(eq(account.id, credentialId as string));
		expect((await post(UNLINK, cookie, { accountId: googleId }, "203.0.113.115")).status).toBe(400);

		await new Promise((r) => setTimeout(r, 100));
		expect(mailsTo(vi.mocked(mailer.send), email).map((m) => m.subject)).not.toContain(SUBJECT);
	});
});
