import request from "supertest";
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
import { createSoftAuthenticator, type SoftAuthenticator } from "@/test/softAuthenticator";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const REGISTER_OPTIONS = "/api/v1/auth/passkey/generate-register-options";
const LIST = "/api/v1/auth/passkey/list-user-passkeys";
const VERIFY_REGISTRATION = "/api/v1/auth/passkey/verify-registration";
const AUTHENTICATE_OPTIONS = "/api/v1/auth/passkey/generate-authenticate-options";
const VERIFY_AUTHENTICATION = "/api/v1/auth/passkey/verify-authentication";
const UPDATE = "/api/v1/auth/passkey/update-passkey";
const DELETE = "/api/v1/auth/passkey/delete-passkey";
/** Quá ngưỡng phiên fresh (10 phút). */
const STALE_SECONDS = 11 * 60;
const PASSWORD = "mat khau rat dai cho test";

async function signedInUser(ip: string, email: string): Promise<string> {
	await signUp(ip, { name: "An", email, password: PASSWORD });
	await markVerified(email);
	const res = await signIn(ip, { email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

/** Cookie challenge (`better-auth-passkey`) mà endpoint options đặt, dạng `tên=giá trị`. */
function challengeCookie(res: request.Response): string {
	const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
	const cookie = raw?.find((c) => c.includes("better-auth-passkey="));
	if (!cookie) throw new Error("Không có cookie challenge passkey");
	return cookie.split(";")[0] ?? "";
}

/** GET tới API auth kèm cookie (`null` = không đăng nhập). */
async function get(path: string, cookie: string | null, ip: string) {
	const req = request((await import("@/server")).app)
		.get(path)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip);
	return cookie ? req.set("Cookie", cookie) : req;
}

/** Lấy options đăng ký, cho authenticator ký; trả cookie (phiên + challenge) và body để gửi verify-registration. */
async function prepareRegistration(cookie: string, auth: SoftAuthenticator, ip: string) {
	const options = await get(REGISTER_OPTIONS, cookie, ip);
	expect(options.status).toBe(200);
	return { cookie: `${cookie}; ${challengeCookie(options)}`, response: auth.register(options.body) };
}

/** Đăng ký passkey đầy đủ (options → authenticator → verify-registration). */
async function registerPasskey(cookie: string, auth: SoftAuthenticator, name?: string, ip = "203.0.113.210") {
	const prepared = await prepareRegistration(cookie, auth, ip);
	return post(VERIFY_REGISTRATION, prepared.cookie, { response: prepared.response, name }, ip);
}

/** Đăng nhập bằng passkey (không có phiên): options → authenticator → verify-authentication. */
async function signInWithPasskey(auth: SoftAuthenticator, ip = "203.0.113.211") {
	const options = await get(AUTHENTICATE_OPTIONS, null, ip);
	expect(options.status).toBe(200);
	return post(VERIFY_AUTHENTICATION, challengeCookie(options), { response: auth.authenticate(options.body) }, ip);
}

async function listPasskeys(cookie: string, ip = "203.0.113.212") {
	const res = await get(LIST, cookie, ip);
	expect(res.status).toBe(200);
	return res.body as { id: string; name: string | null; lastUsedAt: string | null }[];
}

/** User đã đăng nhập và có một passkey tên `name`. */
async function userWithPasskey(ip: string, email: string, name = "Laptop") {
	const cookie = await signedInUser(ip, email);
	const auth = createSoftAuthenticator();
	const res = await registerPasskey(cookie, auth, name, ip);
	expect(res.status).toBe(200);
	const [passkey] = await listPasskeys(cookie, ip);
	if (!passkey) throw new Error("Không có passkey");
	return { cookie, auth, passkey };
}

describe("cấu hình plugin passkey", () => {
	it("generate-register-options bắt buộc discoverable credential và không lộ email", async () => {
		const email = "pk-options@example.com";
		const cookie = await signedInUser("203.0.113.201", email);
		const { app } = await import("@/server");

		const res = await request(app)
			.get(REGISTER_OPTIONS)
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", "203.0.113.201")
			.set("Cookie", cookie);

		expect(res.status).toBe(200);
		expect(res.body.authenticatorSelection.residentKey).toBe("required");
		expect(res.body.rp).toEqual({ id: "localhost", name: "TOX" });
		expect(res.body.user.id).not.toContain(email);
	});

	it("list-user-passkeys của user mới trả mảng rỗng", async () => {
		const cookie = await signedInUser("203.0.113.202", "pk-list@example.com");
		const { app } = await import("@/server");

		const res = await request(app)
			.get(LIST)
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", "203.0.113.202")
			.set("Cookie", cookie);

		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});
});

describe("đăng ký và đăng nhập bằng passkey", () => {
	it("đăng ký passkey đầy đủ", async () => {
		const cookie = await signedInUser("203.0.113.203", "pk-register@example.com");

		const res = await registerPasskey(cookie, createSoftAuthenticator(), "Laptop", "203.0.113.203");

		expect(res.status).toBe(200);
		const list = await listPasskeys(cookie);
		expect(list).toHaveLength(1);
		expect(list[0]?.name).toBe("Laptop");
		expect(list[0]?.lastUsedAt).toBeNull();
	});

	it("đăng nhập bằng passkey tạo phiên và ghi lastUsedAt", async () => {
		const { cookie, auth } = await userWithPasskey("203.0.113.204", "pk-signin@example.com");

		const res = await signInWithPasskey(auth, "203.0.113.204");

		expect(res.status).toBe(200);
		expect(sessionCookie(res)).toMatch(/session_token=/);
		const [passkey] = await listPasskeys(cookie);
		expect(passkey?.lastUsedAt).not.toBeNull();
		expect(Date.now() - new Date(passkey?.lastUsedAt ?? 0).getTime()).toBeLessThan(60_000);
	});

	it("ghi lastUsedAt lỗi thì vẫn đăng nhập được", async () => {
		const { cookie, auth } = await userWithPasskey("203.0.113.218", "pk-last-used-error@example.com");
		const { db } = await import("@/db");
		const realUpdate = db.update.bind(db);
		// Chỉ lệnh ghi lastUsedAt lỗi; lệnh cập nhật counter của plugin vẫn chạy thật
		vi.spyOn(db, "update").mockImplementation((table) => {
			const builder = realUpdate(table);
			const realSet = builder.set.bind(builder);
			builder.set = (values) => {
				if ("lastUsedAt" in values) throw new Error("DB lỗi");
				return realSet(values);
			};
			return builder;
		});

		const res = await signInWithPasskey(auth, "203.0.113.218");

		expect(res.status).toBe(200);
		expect(sessionCookie(res)).toMatch(/session_token=/);
		vi.mocked(db.update).mockRestore();
		expect((await listPasskeys(cookie))[0]?.lastUsedAt).toBeNull();
	});

	it("passkey đã xóa không đăng nhập được", async () => {
		const { cookie, auth, passkey } = await userWithPasskey("203.0.113.205", "pk-deleted@example.com");
		expect((await post(DELETE, cookie, { id: passkey.id }, "203.0.113.205")).status).toBe(200);

		const res = await signInWithPasskey(auth, "203.0.113.205");

		expect(res.status).toBeGreaterThanOrEqual(400);
		expect(res.headers["set-cookie"]?.toString() ?? "").not.toContain("session_token=");
	});
});

describe("passkey cần phiên vừa đăng nhập", () => {
	it("phiên cũ hơn 10 phút không lấy được options", async () => {
		const email = "pk-stale-options@example.com";
		const cookie = await signedInUser("203.0.113.206", email);
		await ageSessions(email, STALE_SECONDS);

		const res = await get(REGISTER_OPTIONS, cookie, "203.0.113.206");

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
	});

	it("phiên cũ gọi thẳng verify-registration", async () => {
		const email = "pk-stale-verify@example.com";
		const cookie = await signedInUser("203.0.113.207", email);
		const prepared = await prepareRegistration(cookie, createSoftAuthenticator(), "203.0.113.207");
		await ageSessions(email, STALE_SECONDS);

		const res = await post(VERIFY_REGISTRATION, prepared.cookie, { response: prepared.response }, "203.0.113.207");

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
		expect(await listPasskeys(cookie)).toEqual([]);
	});

	it("phiên cũ không xóa được passkey", async () => {
		const email = "pk-stale-delete@example.com";
		const { cookie, passkey } = await userWithPasskey("203.0.113.208", email);
		await ageSessions(email, STALE_SECONDS);

		const res = await post(DELETE, cookie, { id: passkey.id }, "203.0.113.208");

		expect(res.status).toBe(403);
		expect(res.body.code).toBe("SESSION_NOT_FRESH");
		expect(await listPasskeys(cookie)).toHaveLength(1);
	});

	it("phiên cũ vẫn đổi tên được", async () => {
		const email = "pk-stale-rename@example.com";
		const { cookie, passkey } = await userWithPasskey("203.0.113.209", email);
		await ageSessions(email, STALE_SECONDS);

		const res = await post(UPDATE, cookie, { id: passkey.id, name: "Điện thoại" }, "203.0.113.209");

		expect(res.status).toBe(200);
		expect((await listPasskeys(cookie))[0]?.name).toBe("Điện thoại");
	});
});

describe("ràng buộc của TOX trên endpoint passkey", () => {
	it("createSession bị chặn", async () => {
		const cookie = await signedInUser("203.0.113.213", "pk-create-session@example.com");
		const prepared = await prepareRegistration(cookie, createSoftAuthenticator(), "203.0.113.213");

		const res = await post(
			VERIFY_REGISTRATION,
			prepared.cookie,
			{ response: prepared.response, createSession: true },
			"203.0.113.213",
		);

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("CREATE_SESSION_DISABLED");
		expect(await listPasskeys(cookie)).toEqual([]);
	});

	it.each([
		["rỗng", "", 1],
		["chỉ khoảng trắng", "   ", 2],
		["51 ký tự", "a".repeat(51), 3],
		["có xuống dòng", "a\nb", 4],
		["không phải chuỗi", 42, 5],
	])("tên không hợp lệ (%s) khi đổi tên", async (_label, name, n) => {
		const ip = `203.0.114.${n}`;
		const { cookie, passkey } = await userWithPasskey(ip, `pk-bad-name-${n}@example.com`);

		const res = await post(UPDATE, cookie, { id: passkey.id, name }, ip);

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_PASSKEY_NAME");
		expect((await listPasskeys(cookie))[0]?.name).toBe("Laptop");
	});

	it("tên không hợp lệ khi đăng ký", async () => {
		const cookie = await signedInUser("203.0.113.215", "pk-bad-register-name@example.com");

		const res = await registerPasskey(cookie, createSoftAuthenticator(), "   ", "203.0.113.215");

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("INVALID_PASSKEY_NAME");
		expect(await listPasskeys(cookie)).toEqual([]);
	});

	it("tên được trim trước khi lưu, 50 ký tự vẫn hợp lệ", async () => {
		const cookie = await signedInUser("203.0.113.216", "pk-trim-name@example.com");
		const res = await registerPasskey(cookie, createSoftAuthenticator(), "  Laptop  ", "203.0.113.216");
		expect(res.status).toBe(200);
		const [passkey] = await listPasskeys(cookie);
		expect(passkey?.name).toBe("Laptop");

		const longName = "b".repeat(50);
		const renamed = await post(UPDATE, cookie, { id: passkey?.id, name: `  ${longName} ` }, "203.0.113.216");

		expect(renamed.status).toBe(200);
		expect((await listPasskeys(cookie))[0]?.name).toBe(longName);
	});

	it("không đổi tên/xóa được passkey của người khác", async () => {
		const owner = await userWithPasskey("203.0.113.217", "pk-owner@example.com");
		const other = await signedInUser("203.0.113.217", "pk-other@example.com");

		const renamed = await post(UPDATE, other, { id: owner.passkey.id, name: "Của tôi" }, "203.0.113.217");
		const deleted = await post(DELETE, other, { id: owner.passkey.id }, "203.0.113.217");

		expect(renamed.status).toBeGreaterThanOrEqual(400);
		expect(deleted.status).toBeGreaterThanOrEqual(400);
		const list = await listPasskeys(owner.cookie);
		expect(list).toHaveLength(1);
		expect(list[0]?.name).toBe("Laptop");
	});
});

describe("thư báo thêm/xóa passkey", () => {
	const ADDED = "Tài khoản TOX vừa được thêm passkey";
	const REMOVED = "Một passkey đã bị xóa khỏi tài khoản TOX";
	const sent = (email: string, subject: string) =>
		mailsTo(vi.mocked(mailer.send), email).filter((m) => m.subject === subject);
	/** Chờ thư nền (nếu có) được gửi trước khi khẳng định không có thư. */
	const settle = () => new Promise((r) => setTimeout(r, 100));

	it("đăng ký passkey gửi đúng một thư thêm có tên passkey", async () => {
		const email = "pk-mail-add@example.com";
		const cookie = await signedInUser("203.0.113.220", email);

		const res = await registerPasskey(cookie, createSoftAuthenticator(), "Laptop", "203.0.113.220");

		expect(res.status).toBe(200);
		await vi.waitFor(() => expect(sent(email, ADDED)).toHaveLength(1));
		await settle();
		expect(sent(email, ADDED)).toHaveLength(1);
		expect(sent(email, ADDED)[0]?.text).toContain("Laptop");
		expect(sent(email, ADDED)[0]?.text).toContain("Địa chỉ IP: 203.0.113.220");
		expect(sent(email, ADDED)[0]?.text).toMatch(/\d{2}:\d{2} ngày \d{2}\/\d{2}\/\d{4}/);
		expect(sent(email, REMOVED)).toHaveLength(0);
	});

	it("passkey không tên: thư vẫn đọc được", async () => {
		const email = "pk-mail-noname@example.com";
		const cookie = await signedInUser("203.0.113.221", email);

		const res = await registerPasskey(cookie, createSoftAuthenticator(), undefined, "203.0.113.221");

		expect(res.status).toBe(200);
		await vi.waitFor(() => expect(sent(email, ADDED)).toHaveLength(1));
		expect(sent(email, ADDED)[0]?.text).toContain("không tên");
	});

	it("đăng ký thất bại không gửi thư", async () => {
		const email = "pk-mail-add-fail@example.com";
		const cookie = await signedInUser("203.0.113.222", email);
		const prepared = await prepareRegistration(cookie, createSoftAuthenticator(), "203.0.113.222");
		await ageSessions(email, STALE_SECONDS);

		const res = await post(VERIFY_REGISTRATION, prepared.cookie, { response: prepared.response }, "203.0.113.222");

		expect(res.status).toBe(403);
		await settle();
		expect(sent(email, ADDED)).toHaveLength(0);
	});

	it("xóa passkey gửi đúng một thư xóa có tên passkey", async () => {
		const email = "pk-mail-remove@example.com";
		const { cookie, passkey } = await userWithPasskey("203.0.113.223", email, "Điện thoại");

		const res = await post(DELETE, cookie, { id: passkey.id }, "203.0.113.223");

		expect(res.status).toBe(200);
		await vi.waitFor(() => expect(sent(email, REMOVED)).toHaveLength(1));
		await settle();
		expect(sent(email, REMOVED)).toHaveLength(1);
		expect(sent(email, REMOVED)[0]?.text).toContain("Điện thoại");
	});

	it("xóa thất bại (phiên cũ) không gửi thư xóa", async () => {
		const email = "pk-mail-remove-stale@example.com";
		const { cookie, passkey } = await userWithPasskey("203.0.113.224", email);
		await ageSessions(email, STALE_SECONDS);

		const res = await post(DELETE, cookie, { id: passkey.id }, "203.0.113.224");

		expect(res.status).toBe(403);
		await settle();
		expect(sent(email, REMOVED)).toHaveLength(0);
	});

	it("xóa passkey của người khác không gửi thư cho ai", async () => {
		const ownerEmail = "pk-mail-owner@example.com";
		const otherEmail = "pk-mail-other@example.com";
		const owner = await userWithPasskey("203.0.113.225", ownerEmail);
		const other = await signedInUser("203.0.113.225", otherEmail);

		const res = await post(DELETE, other, { id: owner.passkey.id }, "203.0.113.225");

		expect(res.status).toBeGreaterThanOrEqual(400);
		await settle();
		expect(sent(ownerEmail, REMOVED)).toHaveLength(0);
		expect(sent(otherEmail, REMOVED)).toHaveLength(0);
	});
});
