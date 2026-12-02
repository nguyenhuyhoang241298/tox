import request from "supertest";
import type { MockInstance } from "vitest";
import {
	credentialHash,
	mailsTo as mailsToFor,
	markVerified,
	ORIGIN,
	SIGN_UP,
	signUp,
	TEST_CAPTCHA_TOKEN,
	userRow,
	VERIFY_LINK,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { CAPTCHA_HEADER } from "@/api/auth/captcha";
import { verifyPassword } from "@/api/auth/password";
import { type Mailer, mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

const WARNING_SUBJECT = "Có người vừa thử đăng ký TOX bằng email của bạn";

// restoreMocks: true trong vite.config gỡ spy sau mỗi test, nên tạo lại trong beforeEach
let send: MockInstance<Mailer["send"]>;

function mailsTo(email: string) {
	return mailsToFor(send, email);
}

beforeEach(() => {
	// Không gọi ConsoleMailer thật để log test sạch (thư chứa link xác minh)
	send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

describe("đăng ký bằng email", () => {
	it("sign up new email sends verification link to web", async () => {
		const res = await signUp("203.0.113.1", { name: "An", email: "an@example.com", password: "mot cum tu rat dai" });

		expect(res.status).toBe(200);
		expect(res.body.token).toBeNull();
		await vi.waitFor(() => {
			expect(mailsTo("an@example.com")).toHaveLength(1);
		});
		const [mail] = mailsTo("an@example.com");
		expect(mail?.subject).toBe("Kích hoạt tài khoản TOX");
		expect(mail?.text).toMatch(VERIFY_LINK);
	});

	it("duplicate verified email gives same response", async () => {
		const ip = "203.0.113.2";
		const oldPassword = "mat khau cu rat dai";
		await signUp(ip, { name: "Binh", email: "binh@example.com", password: oldPassword });
		await markVerified("binh@example.com");

		const fresh = await signUp(ip, { name: "Moi", email: "moi@example.com", password: "mot cum tu rat dai" });
		const dup = await signUp(ip, { name: "Binh", email: "binh@example.com", password: "mat khau moi rat dai" });

		expect(dup.status).toBe(fresh.status);
		expect(Object.keys(dup.body).sort()).toEqual(Object.keys(fresh.body).sort());
		expect(Object.keys(dup.body.user).sort()).toEqual(Object.keys(fresh.body.user).sort());
		expect(dup.body.token).toBeNull();

		await vi.waitFor(() => {
			expect(mailsTo("binh@example.com").some((m) => m.subject === WARNING_SUBJECT)).toBe(true);
		});
		const hash = await credentialHash("binh@example.com");
		expect(await verifyPassword({ hash, password: oldPassword })).toBe(true);
	});

	it("re-sign-up unverified email replaces password and sends new link", async () => {
		const ip = "203.0.113.3";
		const p1 = "mat khau thu nhat dai";
		const p2 = "mat khau thu hai dai";
		await signUp(ip, { name: "X", email: "x@example.com", password: p1 });
		const res = await signUp(ip, { name: "X", email: "X@Example.com", password: p2 });

		expect(res.status).toBe(200);
		const hash = await credentialHash("x@example.com");
		expect(await verifyPassword({ hash, password: p2 })).toBe(true);
		expect(await verifyPassword({ hash, password: p1 })).toBe(false);
		await vi.waitFor(() => {
			const links = mailsTo("x@example.com").filter((m) => VERIFY_LINK.test(m.text));
			expect(links).toHaveLength(2);
		});
	});

	it("re-sign-up unverified email replaces name, clears image and greets new name", async () => {
		const ip = "203.0.113.11";
		await signUp(ip, {
			name: "Kẻ xấu",
			email: "chiem@example.com",
			password: "mat khau ke gian dai",
			image: "https://evil.example/a.png",
		});
		await vi.waitFor(() => {
			expect(mailsTo("chiem@example.com")).toHaveLength(1);
		});
		send.mockClear();

		const res = await signUp(ip, { name: "Chủ thật", email: "chiem@example.com", password: "mat khau chu that dai" });

		expect(res.status).toBe(200);
		const row = await userRow("chiem@example.com");
		expect(row.name).toBe("Chủ thật");
		expect(row.image).toBeNull();
		await vi.waitFor(() => {
			expect(mailsTo("chiem@example.com").filter((m) => VERIFY_LINK.test(m.text))).toHaveLength(1);
		});
		const [mail] = mailsTo("chiem@example.com");
		expect(mail?.text).toContain("Chào Chủ thật,");
		expect(mail?.text).not.toContain("Kẻ xấu");
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mailsTo("chiem@example.com").some((m) => m.subject === WARNING_SUBJECT)).toBe(false);
	});

	it("invalid name is rejected with INVALID_NAME for new and existing emails", async () => {
		const ip = "203.0.113.12";
		await signUp(ip, { name: "Lan", email: "lan@example.com", password: "mot cum tu rat dai" });
		const password = "mot cum tu rat dai";

		for (const name of ["", "   ", "a".repeat(101), "a\nb", "a\u0007b"]) {
			const fresh = await signUp(ip, { name, email: "lanmoi@example.com", password });
			const existing = await signUp(ip, { name, email: "lan@example.com", password });
			expect(fresh.status).toBe(400);
			expect(fresh.body.code).toBe("INVALID_NAME");
			expect(existing.body).toEqual(fresh.body);
			expect(existing.status).toBe(400);
		}
		expect((await userRow("lan@example.com")).name).toBe("Lan");

		const max = await signUp(ip, { name: "a".repeat(100), email: "lan100@example.com", password });
		expect(max.status).toBe(200);
	});

	it("owner verifying between hooks keeps owner password and sends no link", async () => {
		const { auth } = await import("@/api/auth/auth");
		const { internalAdapter } = await auth.$context;
		const ip = "203.0.113.8";
		const p1 = "mat khau chu that dai";
		await signUp(ip, { name: "Khoa", email: "khoa@example.com", password: p1 });
		await vi.waitFor(() => {
			expect(mailsTo("khoa@example.com")).toHaveLength(1);
		});
		send.mockClear();

		// Giả lập chủ thật xác minh ngay sau khi before hook đọc user (lúc đó còn chưa xác minh)
		const original = internalAdapter.findUserByEmail.bind(internalAdapter);
		let raced = false;
		vi.spyOn(internalAdapter, "findUserByEmail").mockImplementation(async (...args) => {
			const found = await original(...args);
			if (!raced && args[0] === "khoa@example.com") {
				raced = true;
				await markVerified("khoa@example.com");
			}
			return found;
		});

		const res = await signUp(ip, { name: "Khoa", email: "khoa@example.com", password: "mat khau ke gian dai" });

		expect(res.status).toBe(200);
		expect(raced).toBe(true);
		const hash = await credentialHash("khoa@example.com");
		expect(await verifyPassword({ hash, password: p1 })).toBe(true);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mailsTo("khoa@example.com").filter((m) => VERIFY_LINK.test(m.text))).toHaveLength(0);
	});

	it("invalid body for unverified email does not replace password", async () => {
		const { app } = await import("@/server");
		const ip = "203.0.113.6";
		const p1 = "mat khau chu that dai";
		await signUp(ip, { name: "Giang", email: "giang@example.com", password: p1 });
		await vi.waitFor(() => {
			expect(mailsTo("giang@example.com")).toHaveLength(1);
		});
		send.mockClear();

		const res = await request(app)
			.post(SIGN_UP)
			.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", ip)
			.send({ email: "giang@example.com", password: "mat khau ke gian dai" });

		expect(res.status).toBe(400);
		const hash = await credentialHash("giang@example.com");
		expect(await verifyPassword({ hash, password: p1 })).toBe(true);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mailsTo("giang@example.com")).toHaveLength(0);
	});

	it("untrusted origin for unverified email does not replace password", async () => {
		const { app } = await import("@/server");
		const ip = "203.0.113.7";
		const p1 = "mat khau chu that dai";
		await signUp(ip, { name: "Ha", email: "ha@example.com", password: p1 });
		await vi.waitFor(() => {
			expect(mailsTo("ha@example.com")).toHaveLength(1);
		});
		send.mockClear();

		const res = await request(app)
			.post(SIGN_UP)
			.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
			// Better Auth chỉ kiểm tra Origin khi request có cookie (trình duyệt), nên gửi kèm cookie
			.set("Origin", "https://evil.example")
			.set("Cookie", "foo=bar")
			.set("X-Forwarded-For", ip)
			.send({ name: "Ha", email: "ha@example.com", password: "mat khau ke gian dai" });

		expect(res.status).toBe(403);
		const hash = await credentialHash("ha@example.com");
		expect(await verifyPassword({ hash, password: p1 })).toBe(true);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mailsTo("ha@example.com")).toHaveLength(0);
	});

	it("policy errors are identical for existing and new emails", async () => {
		const ip = "203.0.113.4";
		await signUp(ip, { name: "Cuong", email: "cuong@example.com", password: "mot cum tu rat dai" });

		const existing = await signUp(ip, { name: "Cuong", email: "cuong@example.com", password: "password1234" });
		const fresh = await signUp(ip, { name: "Dung", email: "dung@example.com", password: "password1234" });

		expect(existing.status).toBe(400);
		expect(fresh.status).toBe(400);
		expect(existing.body.code).toBe("PASSWORD_TOO_COMMON");
		expect(fresh.body).toEqual(existing.body);
	});

	it("length limits", async () => {
		const ip = "203.0.113.5";
		const short = await signUp(ip, { name: "E", email: "e1@example.com", password: "a".repeat(11) });
		expect(short.status).toBe(400);
		expect(short.body.code).toBe("PASSWORD_TOO_SHORT");

		const long = await signUp(ip, { name: "E", email: "e2@example.com", password: "a".repeat(129) });
		expect(long.status).toBe(400);
		expect(long.body.code).toBe("PASSWORD_TOO_LONG");

		const max = await signUp(ip, { name: "E", email: "e3@example.com", password: "á".repeat(128) });
		expect(max.status).toBe(200);
	});

	it("rate limit by trusted IP", async () => {
		const { app } = await import("@/server");
		const attempt = (ip: string, i: number) =>
			request(app)
				.post(SIGN_UP)
				.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)
				.set("Origin", ORIGIN)
				.set("X-Forwarded-For", ip)
				.set("x-tox-client-ip", `10.0.0.${i}`)
				.send({ name: "R", email: `rl${ip.replaceAll(".", "-")}-${i}@example.com`, password: "mot cum tu rat dai" });

		for (let i = 0; i < 20; i++) {
			const res = await attempt("198.51.100.9", i);
			expect(res.status).toBe(200);
		}
		const blocked = await attempt("198.51.100.9", 20);
		expect(blocked.status).toBe(429);

		const other = await attempt("198.51.100.10", 0);
		expect(other.status).toBe(200);
	}, 60_000);
});
