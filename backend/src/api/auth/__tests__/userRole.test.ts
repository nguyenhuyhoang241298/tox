import express, { type Express } from "express";
import request from "supertest";
import {
	markVerified,
	ORIGIN,
	post,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { ADMIN_ROLES, CONTENT_ROLES, hasRole, isRole, REVIEW_ROLES, roleOf } from "@/api/auth/roles";
import { setUserRole } from "@/api/auth/userRole";
import { mailer } from "@/common/mailer";
import { requireRole } from "@/common/middleware/requireSession";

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
const IP = "203.0.113.52";

async function signedInCookie(email: string): Promise<string> {
	await signUp(IP, { name: "An", email, password: PASSWORD });
	await markVerified(email);
	const res = await signIn(IP, { email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

async function sessionRole(cookie: string): Promise<unknown> {
	const { app } = await import("@/server");
	const res = await request(app).get(GET_SESSION).set("Cookie", cookie).set("X-Forwarded-For", IP);
	expect(res.status).toBe(200);
	return res.body.user.role;
}

async function db() {
	return (await import("@/db")).db;
}

/** App nhỏ để thử requireRole. */
function testApp(): Express {
	const app = express();
	app.get("/content", requireRole(CONTENT_ROLES), (_req, res) => {
		res.json({ role: res.locals.session.user.role });
	});
	app.get("/admin", requireRole(ADMIN_ROLES), (_req, res) => {
		res.json({ ok: true });
	});
	return app;
}

describe("vai trò trong phiên", () => {
	it("tài khoản mới là student và get-session trả về role", async () => {
		const cookie = await signedInCookie("role-default@example.com");
		expect(await sessionRole(cookie)).toBe("student");
	});

	it("update-user không đổi được role", async () => {
		const cookie = await signedInCookie("role-self@example.com");
		const res = await post(UPDATE_USER, cookie, { role: "admin" }, IP);
		expect(res.status).toBe(400);
		expect(await sessionRole(cookie)).toBe("student");
	});

	it("đăng ký kèm role vẫn ra student", async () => {
		const email = "role-signup@example.com";
		const res = await signUp(IP, { name: "An", email, password: PASSWORD, role: "admin" } as never);
		expect(res.status).toBe(200);
		await markVerified(email);
		const login = await signIn(IP, { email, password: PASSWORD });
		expect(login.status).toBe(200);
		expect(await sessionRole(sessionCookie(login))).toBe("student");
	});
});

describe("setUserRole", () => {
	it("đổi vai trò theo email, không phân biệt hoa thường", async () => {
		const cookie = await signedInCookie("role-set@example.com");
		const result = await setUserRole(await db(), "  Role-Set@Example.com ", "editor");
		expect(result).toEqual({ ok: true, email: "role-set@example.com", previous: "student", role: "editor" });
		expect(await sessionRole(cookie)).toBe("editor");
	});

	it("từ chối vai trò lạ", async () => {
		const email = "role-bad@example.com";
		const cookie = await signedInCookie(email);
		const result = await setUserRole(await db(), email, "superadmin");
		expect(result.ok).toBe(false);
		expect(await sessionRole(cookie)).toBe("student");
	});

	it("từ chối tài khoản chưa xác minh email", async () => {
		const email = "role-unverified@example.com";
		await signUp(IP, { name: "An", email, password: PASSWORD });
		const result = await setUserRole(await db(), email, "admin");
		expect(result).toEqual({ ok: false, message: `Tài khoản ${email} chưa xác minh email` });
	});

	it("từ chối email không có tài khoản", async () => {
		const result = await setUserRole(await db(), "khong-co@example.com", "admin");
		expect(result).toEqual({ ok: false, message: "Không có tài khoản khong-co@example.com" });
	});
});

describe("requireRole", () => {
	it("401 khi chưa đăng nhập", async () => {
		const res = await request(testApp()).get("/content").set("Origin", ORIGIN);
		expect(res.status).toBe(401);
	});

	it("403 với học viên", async () => {
		const cookie = await signedInCookie("role-student@example.com");
		const res = await request(testApp()).get("/content").set("Cookie", cookie);
		expect(res.status).toBe(403);
		expect(res.body.message).toBe("Bạn không có quyền thực hiện thao tác này");
	});

	it("cho editor vào trang nội dung nhưng không vào trang admin", async () => {
		const email = "role-editor@example.com";
		const cookie = await signedInCookie(email);
		await setUserRole(await db(), email, "editor");
		const content = await request(testApp()).get("/content").set("Cookie", cookie);
		expect(content.status).toBe(200);
		expect(content.body.role).toBe("editor");
		const admin = await request(testApp()).get("/admin").set("Cookie", cookie);
		expect(admin.status).toBe(403);
	});

	it("cho admin vào cả hai", async () => {
		const email = "role-admin@example.com";
		const cookie = await signedInCookie(email);
		await setUserRole(await db(), email, "admin");
		expect((await request(testApp()).get("/content").set("Cookie", cookie)).status).toBe(200);
		expect((await request(testApp()).get("/admin").set("Cookie", cookie)).status).toBe(200);
	});
});

describe("roles", () => {
	it("nhận diện vai trò hợp lệ", () => {
		expect(isRole("reviewer")).toBe(true);
		expect(isRole("premium")).toBe(false);
		expect(isRole(undefined)).toBe(false);
	});

	it("giá trị lạ coi như student", () => {
		expect(roleOf({ role: "hacker" })).toBe("student");
		expect(roleOf({})).toBe("student");
	});

	it("phân quyền theo nhóm", () => {
		expect(hasRole({ role: "reviewer" }, REVIEW_ROLES)).toBe(true);
		expect(hasRole({ role: "editor" }, REVIEW_ROLES)).toBe(false);
		expect(hasRole({ role: "admin" }, CONTENT_ROLES)).toBe(true);
		expect(hasRole({ role: "student" }, CONTENT_ROLES)).toBe(false);
	});
});
