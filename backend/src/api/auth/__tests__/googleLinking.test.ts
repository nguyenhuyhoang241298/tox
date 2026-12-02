import { googleUserInfoGate } from "@/api/auth/googleLinking";

const base = { method: "oauth", providerId: "google", manualLink: false } as const;

describe("googleUserInfoGate: tạo tài khoản mới từ Google", () => {
	it("email_verified=true thì cho qua (đuôi nào cũng được)", () => {
		expect(
			googleUserInfoGate({ ...base, action: "create-user", email: "a@yahoo.com", profile: { email_verified: true } }),
		).toBeUndefined();
	});

	it("email_verified=false thì từ chối", () => {
		expect(
			googleUserInfoGate({ ...base, action: "create-user", email: "a@gmail.com", profile: { email_verified: false } })
				?.error,
		).toBe("google_email_not_verified");
	});

	it("thiếu email_verified thì từ chối", () => {
		expect(googleUserInfoGate({ ...base, action: "create-user", email: "a@gmail.com", profile: {} })?.error).toBe(
			"google_email_not_verified",
		);
	});

	it('email_verified là chuỗi "true" thì từ chối', () => {
		expect(
			googleUserInfoGate({ ...base, action: "create-user", email: "a@gmail.com", profile: { email_verified: "true" } })
				?.error,
		).toBe("google_email_not_verified");
	});
});

describe("googleUserInfoGate: tự gộp vào tài khoản TOX có sẵn", () => {
	const link = { ...base, action: "link-account" } as const;

	it("@gmail.com đã xác minh thì cho qua (không phân biệt hoa thường)", () => {
		expect(googleUserInfoGate({ ...link, email: "A@Gmail.com", profile: { email_verified: true } })).toBeUndefined();
	});

	it("có hd (Google Workspace) thì cho qua", () => {
		expect(
			googleUserInfoGate({
				...link,
				email: "a@truong.edu.vn",
				profile: { email_verified: true, hd: "truong.edu.vn" },
			}),
		).toBeUndefined();
	});

	it("đuôi khác, không hd thì từ chối", () => {
		expect(googleUserInfoGate({ ...link, email: "a@yahoo.com", profile: { email_verified: true } })?.error).toBe(
			"account_not_linked",
		);
	});

	it("hd rỗng coi như không có", () => {
		expect(
			googleUserInfoGate({ ...link, email: "a@yahoo.com", profile: { email_verified: true, hd: "" } })?.error,
		).toBe("account_not_linked");
	});

	it("email_verified=false thì từ chối kể cả @gmail.com", () => {
		expect(googleUserInfoGate({ ...link, email: "a@gmail.com", profile: { email_verified: false } })?.error).toBe(
			"account_not_linked",
		);
	});

	it("đuôi giống gmail nhưng khác domain thì từ chối", () => {
		expect(googleUserInfoGate({ ...link, email: "a@notgmail.com", profile: { email_verified: true } })?.error).toBe(
			"account_not_linked",
		);
	});
});

describe("googleUserInfoGate: các trường hợp không áp quy tắc", () => {
	it("liên kết thủ công (AUTH-33) với đuôi khác thì cho qua", () => {
		expect(
			googleUserInfoGate({
				...base,
				manualLink: true,
				action: "link-account",
				email: "a@yahoo.com",
				profile: { email_verified: true },
			}),
		).toBeUndefined();
	});

	it("đăng nhập lại bằng Google đã liên kết thì cho qua", () => {
		expect(
			googleUserInfoGate({ ...base, action: "sign-in", email: "a@yahoo.com", profile: { email_verified: false } }),
		).toBeUndefined();
	});

	it("provider khác Google thì cho qua", () => {
		expect(
			googleUserInfoGate({ ...base, providerId: "github", action: "create-user", email: "a@x.com", profile: {} }),
		).toBeUndefined();
	});

	it("đăng ký email + mật khẩu thì cho qua", () => {
		expect(
			googleUserInfoGate({ method: "email-password", manualLink: false, action: "create-user", email: "a@x.com" }),
		).toBeUndefined();
	});
});
