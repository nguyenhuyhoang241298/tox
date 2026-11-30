import { checkPasswordPolicy, hashPassword, isPwnedPassword, verifyPassword } from "@/api/auth/password";

describe("hashPassword / verifyPassword", () => {
	it("băm và xác minh đúng/sai, dùng Argon2id với tham số OWASP", async () => {
		const hash = await hashPassword("một cụm từ dài");
		expect(hash.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
		expect(await verifyPassword({ hash, password: "một cụm từ dài" })).toBe(true);
		expect(await verifyPassword({ hash, password: "một cụm từ dài " })).toBe(false);
	});

	it("trả false khi hash hỏng thay vì ném lỗi", async () => {
		expect(await verifyPassword({ hash: "không-phải-hash", password: "abc" })).toBe(false);
	});
});

describe("checkPasswordPolicy", () => {
	it("chặn mật khẩu phổ biến", () => {
		expect(checkPasswordPolicy("password1234", "a@x.com")).toBe("PASSWORD_TOO_COMMON");
		expect(checkPasswordPolicy("PassWord1234", "a@x.com")).toBe("PASSWORD_TOO_COMMON");
	});

	it("chặn từ cấm", () => {
		expect(checkPasswordPolicy("hocTOEICmoingay", "a@x.com")).toBe("PASSWORD_CONTAINS_BLOCKED_WORD");
		expect(checkPasswordPolicy("xyzTox2026abcd", "a@x.com")).toBe("PASSWORD_CONTAINS_BLOCKED_WORD");
	});

	it("chặn mật khẩu chứa phần trước @ (>= 4 ký tự) hoặc trùng email", () => {
		expect(checkPasswordPolicy("nguyenvana2026!", "nguyenvana@gmail.com")).toBe("PASSWORD_MATCHES_EMAIL");
		expect(checkPasswordPolicy("ab@x.com", "ab@x.com")).toBe("PASSWORD_MATCHES_EMAIL");
	});

	it("không chặn phần trước @ ngắn hơn 4 ký tự", () => {
		expect(checkPasswordPolicy("xxabxxqqzzww", "ab@x.com")).toBeNull();
	});

	it("chấp nhận mật khẩu Unicode có khoảng trắng", () => {
		expect(checkPasswordPolicy("mật khẩu của tôi dài", "a@x.com")).toBeNull();
	});
});

describe("isPwnedPassword", () => {
	const okFetch = (body: string) =>
		vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(body)) as unknown as typeof fetch &
			ReturnType<typeof vi.fn>;

	it("trả true và gọi đúng URL/header khi hậu tố có trong kết quả", async () => {
		const fetchFn = okFetch("0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n");
		expect(await isPwnedPassword("password", { fetchFn })).toBe(true);
		const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
		expect(url).toBe("https://api.pwnedpasswords.com/range/5BAA6");
		expect(new Headers(init.headers).get("Add-Padding")).toBe("true");
	});

	it("trả false khi hậu tố không có", async () => {
		expect(await isPwnedPassword("password", { fetchFn: okFetch("0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n") })).toBe(
			false,
		);
	});

	it("bỏ qua mục padding có số lần 0", async () => {
		expect(await isPwnedPassword("password", { fetchFn: okFetch("1E4C9B93F3F0682250B6CF8331B7EE68FD8:0\r\n") })).toBe(
			false,
		);
	});

	it("trả false khi timeout", async () => {
		const fetchFn = (() => new Promise(() => {})) as unknown as typeof fetch;
		expect(await isPwnedPassword("password", { fetchFn, timeoutMs: 50 })).toBe(false);
	});

	it("trả false khi fetch lỗi hoặc HTTP không OK", async () => {
		const failing = (async () => {
			throw new Error("mạng lỗi");
		}) as unknown as typeof fetch;
		expect(await isPwnedPassword("password", { fetchFn: failing })).toBe(false);
		const notOk = (async () => new Response("x", { status: 503 })) as unknown as typeof fetch;
		expect(await isPwnedPassword("password", { fetchFn: notOk })).toBe(false);
	});
});
