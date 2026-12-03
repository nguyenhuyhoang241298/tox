import { eq, sql } from "drizzle-orm";
import request from "supertest";
import type { MockInstance } from "vitest";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import type { Mailer } from "@/common/mailer";
import { account, session, user } from "@/db/schema";

// Dùng chung cho test tích hợp auth. File test phải tự `vi.mock("@/db", ...)` (vi.mock được hoist theo file).

export const ORIGIN = "http://localhost:5173";
export const SIGN_UP = "/api/v1/auth/sign-up/email";
export const SIGN_IN = "/api/v1/auth/sign-in/email";
export const REQUEST_RESET = "/api/v1/auth/request-password-reset";
export const RESET = "/api/v1/auth/reset-password";
/** Token CAPTCHA giả; siteverify bị stub (src/test/captchaStub.ts) nên giá trị nào cũng được. */
export const TEST_CAPTCHA_TOKEN = "test-captcha-token";
export const RESET_LINK = /http:\/\/localhost:5173\/reset-password#token=([\w-]+)/;
export const VERIFY_LINK = /http:\/\/localhost:5173\/verify-email#token=[\w.-]+/;

// Lần import đầu của server (Better Auth, React Email, PGlite + migration) mất vài giây trên runner CI.
// Gọi trong beforeAll để thời gian này tính vào hook (timeout riêng), không vào test đầu tiên của file.
export const WARM_UP_TIMEOUT_MS = 30_000;

export async function warmUpServer(): Promise<void> {
	await import("@/server");
}

export async function signUp(ip: string, body: { name: string; email: string; password: string; image?: string }) {
	const { app } = await import("@/server");
	return request(app)
		.post(SIGN_UP)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.send(body);
}

export async function signIn(ip: string, body: { email: string; password: string }) {
	const { app } = await import("@/server");
	return request(app)
		.post(SIGN_IN)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.send(body);
}

export function sessionCookie(res: request.Response): string {
	const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
	const cookie = raw?.find((c) => c.includes("session_token="));
	if (!cookie) throw new Error("Không có cookie session");
	return cookie.split(";")[0] ?? "";
}

export async function credentialHash(email: string): Promise<string> {
	const { db } = await import("@/db");
	const rows = await db
		.select({ password: account.password })
		.from(account)
		.innerJoin(user, eq(account.userId, user.id))
		.where(eq(user.email, email.toLowerCase()));
	const hash = rows[0]?.password;
	if (!hash) throw new Error(`Không có hash cho ${email}`);
	return hash;
}

export async function markVerified(email: string) {
	const { db } = await import("@/db");
	await db.update(user).set({ emailVerified: true }).where(eq(user.email, email));
}

export async function isEmailVerified(email: string): Promise<boolean> {
	const { db } = await import("@/db");
	const rows = await db.select({ emailVerified: user.emailVerified }).from(user).where(eq(user.email, email));
	const row = rows[0];
	if (!row) throw new Error(`Không có user ${email}`);
	return row.emailVerified;
}

export function mailsTo(send: MockInstance<Mailer["send"]>, email: string) {
	return send.mock.calls.map(([message]) => message).filter((message) => message.to === email);
}

export async function userRow(email: string) {
	const { db } = await import("@/db");
	const rows = await db
		.select({ name: user.name, image: user.image, emailVerified: user.emailVerified })
		.from(user)
		.where(eq(user.email, email.toLowerCase()));
	const row = rows[0];
	if (!row) throw new Error(`Không có user ${email}`);
	return row;
}

export async function requestReset(ip: string, email: string) {
	const { app } = await import("@/server");
	return request(app)
		.post(REQUEST_RESET)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
		.send({ email });
}

export async function resetPassword(ip: string, body: { token: string; newPassword: string }) {
	const { app } = await import("@/server");
	return request(app).post(RESET).set("Origin", ORIGIN).set("X-Forwarded-For", ip).send(body);
}

/** Đợi đủ `count` thư đặt lại mật khẩu gửi tới `email` rồi trả token của thư mới nhất. */
export async function latestResetToken(send: MockInstance<Mailer["send"]>, email: string, count = 1): Promise<string> {
	const resetMails = () => mailsTo(send, email).filter((m) => RESET_LINK.test(m.text));
	await vi.waitFor(() => {
		expect(resetMails()).toHaveLength(count);
	});
	const token = resetMails().at(-1)?.text.match(RESET_LINK)?.[1];
	if (!token) throw new Error(`Không có token đặt lại cho ${email}`);
	return token;
}

export const CHANGE_PASSWORD = "/api/v1/auth/change-password";

/** Đổi mật khẩu khi đang đăng nhập (`cookie` = cookie phiên, `null` = không đăng nhập). Không cần CAPTCHA. */
export async function changePassword(ip: string, cookie: string | null, body: Record<string, unknown>) {
	const { app } = await import("@/server");
	const req = request(app).post(CHANGE_PASSWORD).set("Origin", ORIGIN).set("X-Forwarded-For", ip);
	if (cookie) req.set("Cookie", cookie);
	return req.send(body);
}

/** POST tới API auth kèm cookie phiên (`null` = không đăng nhập). */
export async function post(path: string, cookie: string | null, body: object = {}, ip = "203.0.113.90") {
	const req = request((await import("@/server")).app)
		.post(path)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip);
	return (cookie ? req.set("Cookie", cookie) : req).send(body);
}

/** Lùi `createdAt` mọi phiên của user `seconds` giây (thử phiên không còn fresh). */
export async function ageSessions(email: string, seconds: number) {
	const { db } = await import("@/db");
	const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
	if (!row) throw new Error(`Không có user ${email}`);
	await db
		.update(session)
		.set({ createdAt: sql`now() - make_interval(secs => ${seconds})` })
		.where(eq(session.userId, row.id));
}

export async function userId(email: string): Promise<string> {
	const { db } = await import("@/db");
	const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
	if (!row) throw new Error(`Không có user ${email}`);
	return row.id;
}

/** Chèn tài khoản Google cho user, trả id (cột `account.id`). */
export async function insertGoogleAccount(email: string): Promise<string> {
	const { db } = await import("@/db");
	const [row] = await db
		.insert(account)
		.values({ accountId: `g-${email}`, providerId: "google", userId: await userId(email) })
		.returning({ id: account.id });
	if (!row) throw new Error("Không chèn được tài khoản Google");
	return row.id;
}
