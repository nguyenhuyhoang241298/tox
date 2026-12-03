import { eq, sql } from "drizzle-orm";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	SIGN_IN,
	sessionCookie,
	signUp,
	TEST_CAPTCHA_TOKEN,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import { mailer } from "@/common/mailer";
import { session, user } from "@/db/schema";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const LIST_SESSIONS = "/api/v1/auth/list-sessions";
const REVOKE_SESSION = "/api/v1/auth/revoke-session";
const REVOKE_OTHER_SESSIONS = "/api/v1/auth/revoke-other-sessions";
const GET_SESSION = "/api/v1/auth/get-session";
const PASSWORD = "mat khau rat dai cho test";
const CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPHONE =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

type SessionRow = { token: string; userAgent: string | null };

async function server() {
	return (await import("@/server")).app;
}

async function createUser(ip: string, email: string) {
	await signUp(ip, { name: "An", email, password: PASSWORD });
	await markVerified(email);
}

async function signInWith(ip: string, email: string, userAgent = CHROME): Promise<string> {
	const res = await request(await server())
		.post(SIGN_IN)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.set("User-Agent", userAgent)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.send({ email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

async function listSessions(cookie: string | null, ip = "203.0.113.90") {
	const req = request(await server())
		.get(LIST_SESSIONS)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip);
	return cookie ? req.set("Cookie", cookie) : req;
}

async function post(path: string, cookie: string | null, body: object = {}, ip = "203.0.113.90") {
	const req = request(await server())
		.post(path)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip);
	return (cookie ? req.set("Cookie", cookie) : req).send(body);
}

async function hasSession(cookie: string): Promise<boolean> {
	const res = await request(await server())
		.get(GET_SESSION)
		.set("Origin", ORIGIN)
		.set("Cookie", cookie);
	return res.body !== null && res.body?.session !== undefined;
}

async function tokenOf(cookie: string): Promise<string> {
	const res = await request(await server())
		.get(GET_SESSION)
		.set("Origin", ORIGIN)
		.set("Cookie", cookie);
	return res.body.session.token as string;
}

async function ageSessions(email: string, seconds: number) {
	const { db } = await import("@/db");
	const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
	if (!row) throw new Error(`Không có user ${email}`);
	await db
		.update(session)
		.set({ createdAt: sql`now() - make_interval(secs => ${seconds})` })
		.where(eq(session.userId, row.id));
}

describe("phiên đăng nhập", () => {
	it("liệt kê mọi phiên còn hạn của user", async () => {
		const email = "ss-list@example.com";
		await createUser("203.0.113.81", email);
		const a = await signInWith("203.0.113.81", email, CHROME);
		await signInWith("203.0.113.81", email, IPHONE);

		const res = await listSessions(a);

		expect(res.status).toBe(200);
		const agents = (res.body as SessionRow[]).map((s) => s.userAgent).sort();
		expect(agents).toEqual([CHROME, IPHONE].sort());
	});

	it("vẫn liệt kê được khi phiên đã hơn 1 ngày tuổi (freshAge: 0)", async () => {
		const email = "ss-old@example.com";
		await createUser("203.0.113.82", email);
		const a = await signInWith("203.0.113.82", email);
		await ageSessions(email, 2 * 24 * 60 * 60);

		const res = await listSessions(a);

		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(1);
	});

	it("đăng xuất một phiên khác, phiên hiện tại vẫn dùng được", async () => {
		const email = "ss-revoke@example.com";
		await createUser("203.0.113.83", email);
		const a = await signInWith("203.0.113.83", email, CHROME);
		const b = await signInWith("203.0.113.83", email, IPHONE);

		const res = await post(REVOKE_SESSION, a, { token: await tokenOf(b) });

		expect(res.status).toBe(200);
		expect(await hasSession(b)).toBe(false);
		expect(await hasSession(a)).toBe(true);
	});

	it("không đăng xuất được phiên của người khác", async () => {
		await createUser("203.0.113.84", "ss-owner@example.com");
		await createUser("203.0.113.84", "ss-victim@example.com");
		const attacker = await signInWith("203.0.113.84", "ss-owner@example.com");
		const victim = await signInWith("203.0.113.84", "ss-victim@example.com");

		await post(REVOKE_SESSION, attacker, { token: await tokenOf(victim) });

		expect(await hasSession(victim)).toBe(true);
	});

	it("đăng xuất mọi phiên khác, chỉ còn phiên hiện tại", async () => {
		const email = "ss-others@example.com";
		await createUser("203.0.113.85", email);
		const a = await signInWith("203.0.113.85", email);
		const b = await signInWith("203.0.113.85", email, IPHONE);
		const c = await signInWith("203.0.113.85", email, IPHONE);

		const res = await post(REVOKE_OTHER_SESSIONS, a);

		expect(res.status).toBe(200);
		expect(await hasSession(b)).toBe(false);
		expect(await hasSession(c)).toBe(false);
		const list = await listSessions(a);
		expect(list.body).toHaveLength(1);
		expect((list.body as SessionRow[])[0]?.token).toBe(await tokenOf(a));
	});

	it("chưa đăng nhập thì 401", async () => {
		expect((await listSessions(null)).status).toBe(401);
		expect((await post(REVOKE_SESSION, null, { token: "x" })).status).toBe(401);
		expect((await post(REVOKE_OTHER_SESSIONS, null)).status).toBe(401);
	});

	it("rate limit thu hồi phiên: 30 lần/phút/IP", async () => {
		const email = "ss-rate@example.com";
		const ip = "203.0.113.86";
		await createUser(ip, email);
		const a = await signInWith(ip, email);

		const statuses: number[] = [];
		for (let i = 0; i < 31; i++) {
			statuses.push((await post(REVOKE_OTHER_SESSIONS, a, {}, ip)).status);
		}

		expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
		expect(statuses[30]).toBe(429);
	});
});

describe("hủy liên kết tài khoản cần phiên fresh (freshAge: 0 nên TOX tự kiểm tra)", () => {
	const UNLINK = "/api/v1/auth/unlink-account";

	it("phiên tạo hơn 10 phút trước thì 403 SESSION_NOT_FRESH", async () => {
		const email = "ss-unlink-old@example.com";
		await createUser("203.0.113.87", email);
		const a = await signInWith("203.0.113.87", email);
		await ageSessions(email, 11 * 60);

		const res = await post(UNLINK, a, { providerId: "google" });

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
	});

	it("phiên vừa đăng nhập thì qua bước kiểm tra fresh", async () => {
		const email = "ss-unlink-new@example.com";
		await createUser("203.0.113.88", email);
		const a = await signInWith("203.0.113.88", email);

		const res = await post(UNLINK, a, { providerId: "google" });

		expect(res.body?.code).not.toBe("SESSION_NOT_FRESH");
	});
});
