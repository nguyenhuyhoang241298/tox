import { and, eq } from "drizzle-orm";
import request from "supertest";
import type { MockInstance } from "vitest";
import {
	credentialHash,
	markVerified,
	ORIGIN,
	signIn,
	signUp,
	userRow,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { type Mailer, mailer } from "@/common/mailer";
import { account, user } from "@/db/schema";
import { type GoogleClaims, stubGoogleToken } from "@/test/googleStub";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const SIGN_IN_SOCIAL = "/api/v1/auth/sign-in/social";
const CALLBACK = "/api/v1/auth/callback/google";
const GET_SESSION = "/api/v1/auth/get-session";
const CLIENT_ID = "test-client-id.apps.googleusercontent.com";
const PASSWORD = "một cụm từ đủ dài để qua";
const CALLBACK_URL = `${ORIGIN}/history`;
const ERROR_URL = `${ORIGIN}/login`;

let send: MockInstance<Mailer["send"]>;

beforeEach(() => {
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

function cookiesOf(res: request.Response): string[] {
	return ((res.headers["set-cookie"] as unknown as string[] | undefined) ?? []).map((c) => c.split(";")[0] ?? "");
}

async function startGoogle(ip: string, body: Record<string, unknown> = {}) {
	const { app } = await import("@/server");
	return request(app)
		.post(SIGN_IN_SOCIAL)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.send({ provider: "google", callbackURL: CALLBACK_URL, errorCallbackURL: ERROR_URL, ...body });
}

/** Chạy trọn luồng: bắt đầu ở TOX, "Google" trả `claims`, gọi callback. Trả response của callback. */
async function googleFlow(ip: string, claims: GoogleClaims, opts: { state?: string } = {}) {
	const { app } = await import("@/server");
	const started = await startGoogle(ip);
	expect(started.status).toBe(200);
	const authUrl = new URL(started.body.url);
	const state = opts.state ?? authUrl.searchParams.get("state") ?? "";
	const calls = stubGoogleToken(claims, CLIENT_ID);
	const res = await request(app)
		.get(CALLBACK)
		.query({ code: "google-code", state })
		.set("X-Forwarded-For", ip)
		.set("Cookie", cookiesOf(started).join("; "));
	return { res, calls };
}

function hasSession(res: request.Response): boolean {
	return cookiesOf(res).some((c) => c.includes("session_token=") && !c.endsWith("session_token="));
}

function sessionCookieOf(res: request.Response): string {
	const cookie = cookiesOf(res).find((c) => c.includes("session_token="));
	if (!cookie) throw new Error("Không có cookie session");
	return cookie;
}

async function sessionEmail(cookie: string): Promise<string | undefined> {
	const { app } = await import("@/server");
	const res = await request(app).get(GET_SESSION).set("Cookie", cookie);
	return res.body?.user?.email;
}

async function googleAccounts(email: string) {
	const { db } = await import("@/db");
	return db
		.select({
			accountId: account.accountId,
			accessToken: account.accessToken,
			refreshToken: account.refreshToken,
			idToken: account.idToken,
		})
		.from(account)
		.innerJoin(user, eq(account.userId, user.id))
		.where(and(eq(user.email, email.toLowerCase()), eq(account.providerId, "google")));
}

async function userCount(email: string): Promise<number> {
	const { db } = await import("@/db");
	const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email.toLowerCase()));
	return rows.length;
}

async function createUser(ip: string, email: string, verified: boolean) {
	const res = await signUp(ip, { name: "Lan", email, password: PASSWORD });
	expect(res.status).toBe(200);
	if (verified) await markVerified(email);
}

function expectError(res: request.Response, code: string) {
	expect(res.status).toBe(302);
	const location = new URL(res.headers.location ?? "");
	expect(location.origin + location.pathname).toBe(ERROR_URL);
	expect(location.searchParams.get("error")).toBe(code);
	expect(hasSession(res)).toBe(false);
}

describe("bắt đầu đăng nhập Google", () => {
	test("chuyển tới Google với PKCE S256, state và scope openid email profile", async () => {
		const res = await startGoogle("10.40.0.1");
		expect(res.status).toBe(200);
		const url = new URL(res.body.url);
		expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
		expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
		expect(url.searchParams.get("state")).toBeTruthy();
		expect(url.searchParams.get("prompt")).toBe("select_account");
		expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
		expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:8080/api/v1/auth/callback/google");
	});

	test("callbackURL hoặc errorCallbackURL ngoài TOX bị từ chối (open redirect)", async () => {
		const external = await startGoogle("10.40.0.2", { callbackURL: "https://evil.example/steal" });
		expect(external.status).toBe(403);
		const externalError = await startGoogle("10.40.0.2", { errorCallbackURL: "https://evil.example/" });
		expect(externalError.status).toBe(403);
	});

	test("30 lần/phút/IP (lớp học dùng chung IP), lần thứ 31 bị 429", async () => {
		const ip = "10.40.0.3";
		for (let i = 0; i < 30; i++) {
			expect((await startGoogle(ip)).status).toBe(200);
		}
		expect((await startGoogle(ip)).status).toBe(429);
	});
});

describe("đăng ký bằng Google", () => {
	test("email mới đã được Google xác minh: tạo user đã xác minh, có phiên, về callbackURL, không lưu token", async () => {
		const email = "g-new@gmail.com";
		const { res, calls } = await googleFlow("10.40.1.1", {
			sub: "google-new-1",
			email,
			email_verified: true,
			name: "Lan\nNguyễn",
		});
		expect(res.status).toBe(302);
		expect(res.headers.location).toBe(CALLBACK_URL);
		expect(await sessionEmail(sessionCookieOf(res))).toBe(email);
		expect(calls[0]?.get("code_verifier")).toBeTruthy();
		const row = await userRow(email);
		expect(row.emailVerified).toBe(true);
		expect(row.name).toBe("LanNguyễn");
		expect(await googleAccounts(email)).toEqual([
			{ accountId: "google-new-1", accessToken: null, refreshToken: null, idToken: null },
		]);
		// Không gửi link xác minh (Google đã xác minh)
		expect(send).not.toHaveBeenCalled();
	});

	test("Google chưa xác minh email: không tạo tài khoản", async () => {
		const email = "g-unverified@example.com";
		const { res } = await googleFlow("10.40.1.2", { sub: "google-new-2", email, email_verified: false });
		expectError(res, "google_email_not_verified");
		expect(await userCount(email)).toBe(0);
		expect(send).not.toHaveBeenCalled();
	});

	test("state sai: về trang đăng nhập của web với mã lỗi, không tạo phiên", async () => {
		const { res } = await googleFlow(
			"10.40.1.3",
			{ sub: "google-new-3", email: "g-state@gmail.com", email_verified: true },
			{ state: "state-gia-mao" },
		);
		expect(res.status).toBe(302);
		expect(res.headers.location).toMatch(new RegExp(`^${ERROR_URL}\\?error=`));
		expect(hasSession(res)).toBe(false);
		expect(await userCount("g-state@gmail.com")).toBe(0);
	});
});

describe("tự liên kết vào tài khoản TOX có sẵn", () => {
	test("@gmail.com, cả hai bên đã xác minh: liên kết và đăng nhập, mật khẩu cũ vẫn dùng được", async () => {
		const ip = "10.40.2.1";
		const email = "g-link@gmail.com";
		await createUser(ip, email, true);
		const { res } = await googleFlow(ip, { sub: "google-link-1", email, email_verified: true, name: "Khác" });
		expect(res.status).toBe(302);
		expect(res.headers.location).toBe(CALLBACK_URL);
		expect(await sessionEmail(sessionCookieOf(res))).toBe(email);
		expect(await googleAccounts(email)).toHaveLength(1);
		// Không ghi đè tên khi liên kết
		expect((await userRow(email)).name).toBe("Lan");
		expect((await signIn(ip, { email, password: PASSWORD })).status).toBe(200);
	});

	test("email Google Workspace (có hd): liên kết", async () => {
		const ip = "10.40.2.2";
		const email = "g-hd@congty.vn";
		await createUser(ip, email, true);
		const { res } = await googleFlow(ip, { sub: "google-hd-1", email, email_verified: true, hd: "congty.vn" });
		expect(res.headers.location).toBe(CALLBACK_URL);
		expect(await googleAccounts(email)).toHaveLength(1);
	});

	test("email đuôi khác, không có hd: không tự liên kết", async () => {
		const ip = "10.40.2.3";
		const email = "g-other@congty.vn";
		await createUser(ip, email, true);
		const { res } = await googleFlow(ip, { sub: "google-other-1", email, email_verified: true });
		expectError(res, "account_not_linked");
		expect(await googleAccounts(email)).toEqual([]);
	});

	test("pre-account hijacking: tài khoản TOX chưa xác minh không bị liên kết, mật khẩu của kẻ xấu không bị kích hoạt", async () => {
		const ip = "10.40.2.4";
		const email = "g-victim@gmail.com";
		await createUser(ip, email, false);
		const hashBefore = await credentialHash(email);
		const { res } = await googleFlow(ip, { sub: "google-victim-1", email, email_verified: true });
		expectError(res, "account_not_linked");
		expect(await googleAccounts(email)).toEqual([]);
		expect((await userRow(email)).emailVerified).toBe(false);
		expect(await credentialHash(email)).toBe(hashBefore);
	});

	test("Google trả email_verified=false cho email đã có tài khoản: không liên kết", async () => {
		const ip = "10.40.2.5";
		const email = "g-noverify@gmail.com";
		await createUser(ip, email, true);
		const { res } = await googleFlow(ip, { sub: "google-noverify-1", email, email_verified: false });
		expectError(res, "account_not_linked");
		expect(await googleAccounts(email)).toEqual([]);
	});

	test("đã liên kết: đăng nhập lại bằng cùng sub được", async () => {
		const ip = "10.40.2.6";
		const email = "g-again@congty.vn";
		await createUser(ip, email, true);
		const first = await googleFlow(ip, { sub: "google-again-1", email, email_verified: true, hd: "congty.vn" });
		expect(first.res.headers.location).toBe(CALLBACK_URL);
		// Lần sau không còn hd (vd. rời Workspace) vẫn đăng nhập được: tài khoản đã gắn theo sub
		const again = await googleFlow(ip, { sub: "google-again-1", email, email_verified: true });
		expect(again.res.headers.location).toBe(CALLBACK_URL);
		expect(await sessionEmail(sessionCookieOf(again.res))).toBe(email);
	});
});

describe("liên kết thủ công khi đã đăng nhập (đường AUTH-33 sẽ dùng)", () => {
	test("email đuôi khác, không có hd: liên kết được vì người dùng đã đăng nhập TOX", async () => {
		const { app } = await import("@/server");
		const ip = "10.40.3.1";
		const email = "g-manual@congty.vn";
		await createUser(ip, email, true);
		const signedIn = await signIn(ip, { email, password: PASSWORD });
		const session = cookiesOf(signedIn).find((c) => c.includes("session_token=")) ?? "";
		const started = await request(app)
			.post("/api/v1/auth/link-social")
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", ip)
			.set("Cookie", session)
			.send({ provider: "google", callbackURL: CALLBACK_URL, errorCallbackURL: ERROR_URL });
		expect(started.status).toBe(200);
		const state = new URL(started.body.url).searchParams.get("state") ?? "";
		stubGoogleToken({ sub: "google-manual-1", email, email_verified: true }, CLIENT_ID);
		const res = await request(app)
			.get(CALLBACK)
			.query({ code: "google-code", state })
			.set("X-Forwarded-For", ip)
			.set("Cookie", [session, ...cookiesOf(started)].join("; "));
		expect(res.headers.location).toBe(CALLBACK_URL);
		expect(await googleAccounts(email)).toHaveLength(1);
	});
});
