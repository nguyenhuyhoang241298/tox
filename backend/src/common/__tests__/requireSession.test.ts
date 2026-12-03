import { eq, sql } from "drizzle-orm";
import express, { type Express } from "express";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { mailer } from "@/common/mailer";
import {
	isSessionFresh,
	requireFreshSession,
	requireSession,
	SESSION_NOT_FRESH,
} from "@/common/middleware/requireSession";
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

const PASSWORD = "mat khau rat dai cho test";

/** App nhỏ chỉ để thử middleware: chưa route thật nào dùng chúng. */
function testApp(): Express {
	const app = express();
	app.get("/me", requireSession, (_req, res) => {
		res.json({ userId: res.locals.session.user.id });
	});
	app.get("/fresh", requireFreshSession(), (_req, res) => {
		res.json({ ok: true });
	});
	app.get("/fresh-60", requireFreshSession({ maxAgeSeconds: 60 }), (_req, res) => {
		res.json({ ok: true });
	});
	return app;
}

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

/** Đổi một ký tự trong phần chữ ký (sau dấu chấm) của cookie phiên. */
function tamperSignature(cookie: string): string {
	const eqAt = cookie.indexOf("=");
	const value = decodeURIComponent(cookie.slice(eqAt + 1));
	const dot = value.indexOf(".");
	const flipped = value[dot + 1] === "A" ? "B" : "A";
	const tampered = `${value.slice(0, dot + 1)}${flipped}${value.slice(dot + 2)}`;
	return `${cookie.slice(0, eqAt + 1)}${encodeURIComponent(tampered)}`;
}

/** Lùi thời điểm tạo mọi phiên của user để giả lập phiên cũ. */
async function ageSessions(email: string, seconds: number) {
	const { db } = await import("@/db");
	await db
		.update(session)
		.set({ createdAt: sql`now() - make_interval(secs => ${seconds})` })
		.where(eq(session.userId, await userId(email)));
}

describe("requireSession", () => {
	it("401 khi không có cookie", async () => {
		const res = await request(testApp()).get("/me");
		expect(res.status).toBe(401);
		expect(res.body).toMatchObject({ success: false, statusCode: 401 });
	});

	it("401 khi cookie bị sửa chữ ký", async () => {
		const cookie = await signedInUser("203.0.113.71", "rs-tampered@example.com");
		const res = await request(testApp()).get("/me").set("Cookie", tamperSignature(cookie));
		expect(res.status).toBe(401);
	});

	it("401 khi phiên đã đăng xuất", async () => {
		const cookie = await signedInUser("203.0.113.72", "rs-signed-out@example.com");
		const { app } = await import("@/server");
		const out = await request(app).post("/api/v1/auth/sign-out").set("Origin", ORIGIN).set("Cookie", cookie);
		expect(out.status).toBe(200);
		const res = await request(testApp()).get("/me").set("Cookie", cookie);
		expect(res.status).toBe(401);
	});

	it("trả đúng user khi phiên hợp lệ", async () => {
		const email = "rs-ok@example.com";
		const cookie = await signedInUser("203.0.113.73", email);
		const res = await request(testApp()).get("/me").set("Cookie", cookie);
		expect(res.status).toBe(200);
		expect(res.body.userId).toBe(await userId(email));
	});
});

describe("requireFreshSession", () => {
	it("phiên vừa đăng nhập thì qua", async () => {
		const cookie = await signedInUser("203.0.113.74", "rf-new@example.com");
		const res = await request(testApp()).get("/fresh").set("Cookie", cookie);
		expect(res.status).toBe(200);
	});

	it("phiên tạo 11 phút trước thì 403 SESSION_NOT_FRESH", async () => {
		const email = "rf-old@example.com";
		const cookie = await signedInUser("203.0.113.75", email);
		await ageSessions(email, 11 * 60);
		const res = await request(testApp()).get("/fresh").set("Cookie", cookie);
		expect(res.status).toBe(403);
		expect(res.body).toMatchObject({ success: false, responseObject: { code: SESSION_NOT_FRESH } });
	});

	it("chưa đăng nhập thì 401, không phải 403", async () => {
		const res = await request(testApp()).get("/fresh");
		expect(res.status).toBe(401);
	});

	it("tôn trọng maxAgeSeconds tùy chỉnh", async () => {
		const email = "rf-custom@example.com";
		const cookie = await signedInUser("203.0.113.76", email);
		await ageSessions(email, 120);
		expect((await request(testApp()).get("/fresh").set("Cookie", cookie)).status).toBe(200);
		expect((await request(testApp()).get("/fresh-60").set("Cookie", cookie)).status).toBe(403);
	});
});

describe("isSessionFresh", () => {
	const now = new Date("2026-12-03T10:00:00Z");
	const ago = (s: number) => new Date(now.getTime() - s * 1000);

	it.each([
		[599, true],
		[600, false],
		[-30, true],
	])("tạo cách %i giây, ngưỡng 600 → %s", (seconds, expected) => {
		expect(isSessionFresh(ago(seconds), 600, now)).toBe(expected);
	});
});
