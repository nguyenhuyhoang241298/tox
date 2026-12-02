import { canAutoLinkGoogle, googleSocialProviders, normalizeGoogleName, stripGoogleTokens } from "@/api/auth/google";

describe("canAutoLinkGoogle", () => {
	test("@gmail.com đã xác minh thì được, không phân biệt hoa thường", () => {
		expect(canAutoLinkGoogle({ email: "Lan@Gmail.com", email_verified: true })).toBe(true);
	});

	test("có hd (Google Workspace) thì được", () => {
		expect(canAutoLinkGoogle({ email: "lan@congty.vn", email_verified: true, hd: "congty.vn" })).toBe(true);
	});

	test("email đuôi khác không có hd, hoặc hd rỗng, thì không", () => {
		expect(canAutoLinkGoogle({ email: "lan@congty.vn", email_verified: true })).toBe(false);
		expect(canAutoLinkGoogle({ email: "lan@congty.vn", email_verified: true, hd: "" })).toBe(false);
		// Đuôi giống gmail nhưng không phải gmail.com
		expect(canAutoLinkGoogle({ email: "lan@notgmail.com", email_verified: true })).toBe(false);
		expect(canAutoLinkGoogle({ email: "lan@gmail.com.vn", email_verified: true })).toBe(false);
	});

	test('Google chưa xác minh (kể cả chuỗi "true") thì không', () => {
		expect(canAutoLinkGoogle({ email: "lan@gmail.com", email_verified: false })).toBe(false);
		expect(canAutoLinkGoogle({ email: "lan@gmail.com", email_verified: "true" })).toBe(false);
		expect(canAutoLinkGoogle({ email: "lan@gmail.com", hd: "gmail.com" })).toBe(false);
	});
});

describe("normalizeGoogleName", () => {
	test("bỏ ký tự điều khiển và khoảng trắng thừa", () => {
		expect(normalizeGoogleName("  Lan\r\nNguyễn\t ", "lan@gmail.com")).toBe("LanNguyễn");
	});

	test("rỗng hoặc thiếu thì lấy phần trước @ của email", () => {
		expect(normalizeGoogleName("   ", "lan.nguyen@gmail.com")).toBe("lan.nguyen");
		expect(normalizeGoogleName(undefined, "lan@gmail.com")).toBe("lan");
	});

	test("cắt còn 100 ký tự (theo ký tự, không cắt đôi emoji)", () => {
		expect(normalizeGoogleName("a".repeat(150), "x@gmail.com")).toHaveLength(100);
		expect(Array.from(normalizeGoogleName("😀".repeat(150), "x@gmail.com"))).toHaveLength(100);
	});
});

describe("googleSocialProviders", () => {
	test("thiếu client ID hoặc secret thì không bật Google", () => {
		expect(googleSocialProviders({})).toEqual({});
		expect(googleSocialProviders({ GOOGLE_CLIENT_ID: "id" })).toEqual({});
	});

	test("đủ thì bật, luôn cho chọn tài khoản", () => {
		const providers = googleSocialProviders({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" });
		expect(providers.google).toMatchObject({ clientId: "id", clientSecret: "secret", prompt: "select_account" });
	});
});

describe("stripGoogleTokens", () => {
	test("xóa token của account Google, giữ account khác", async () => {
		const google = { providerId: "google", accountId: "1", accessToken: "a", refreshToken: "r", idToken: "i" };
		expect(await stripGoogleTokens(google)).toEqual({
			data: { providerId: "google", accountId: "1", accessToken: null, refreshToken: null, idToken: null },
		});
		const credential = { providerId: "credential", password: "hash" };
		expect(await stripGoogleTokens(credential)).toEqual({ data: credential });
	});
});
