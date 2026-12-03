import { describe, expect, it } from "vitest";
import {
	googleLinkedMessage,
	googleUnlinkedMessage,
	passkeyAddedMessage,
	passkeyRemovedMessage,
	passwordChangedMessage,
	resetPasswordMessage,
	signupAttemptMessage,
	verifyEmailMessage,
} from "@/api/auth/emails";

// JWT thật dài ~300 ký tự; bộ chuyển HTML → text không được ngắt dòng giữa link
const url = `http://localhost:5173/verify-email#token=${"a".repeat(320)}.b-c_d`;

const resetUrl = `http://localhost:5173/reset-password#token=${"a".repeat(32)}`;

describe("thư đặt lại mật khẩu", () => {
	it("có link nguyên vẹn trong html, trên một dòng trong text", async () => {
		const m = await resetPasswordMessage({ email: "an@example.com", name: "An" }, resetUrl);
		expect(m.subject).toBe("Đặt lại mật khẩu TOX");
		expect(m.html).toContain(`href="${resetUrl}"`);
		expect(m.text.split("\n").some((line) => line.includes(resetUrl))).toBe(true);
		expect(m.text).toContain("30 phút");
		expect(m.text).toContain("Chào An");
	});

	it("có câu bỏ qua nếu không yêu cầu", async () => {
		const m = await resetPasswordMessage({ email: "an@example.com", name: "An" }, resetUrl);
		expect(m.text).toContain("tài khoản của bạn không thay đổi");
	});
});

describe("thư mật khẩu đã thay đổi", () => {
	it("có link quên mật khẩu, không có token, không có liên hệ", async () => {
		const m = await passwordChangedMessage({ email: "an@example.com", name: "An" });
		expect(m.subject).toBe("Mật khẩu TOX của bạn vừa được thay đổi");
		expect(m.html).toContain('href="http://localhost:5173/forgot-password"');
		expect(m.text).toContain("đăng xuất");
		expect(m.text).not.toContain("#token");
		expect(m.text).not.toContain("liên hệ");
	});
});

describe("thư kích hoạt", () => {
	it("có link nguyên vẹn trong html và trên một dòng trong text", async () => {
		const m = await verifyEmailMessage({ email: "an@example.com", name: "An" }, url);
		expect(m.subject).toBe("Kích hoạt tài khoản TOX");
		expect(m.html).toContain(`href="${url}"`);
		expect(m.text.split("\n").some((line) => line.includes(url))).toBe(true);
		expect(m.text).toContain("24 giờ");
		expect(m.text).toContain("Chào An");
	});

	it("escape tên có thẻ HTML, giữ dấu tiếng Việt, không đưa tên vào tiêu đề", async () => {
		const name = `Ngọc <b onclick="x"> & co`;
		const m = await verifyEmailMessage({ email: "x@example.com", name }, url);
		expect(m.html).toContain("Ngọc");
		expect(m.html).not.toContain("<b onclick");
		expect(m.html).toContain("&lt;b onclick=");
		expect(m.subject).not.toContain("Ngọc");
	});
});

describe("tên giống link không được in vào thư", () => {
	// Ai cũng đăng ký được bằng email người khác; Gmail/Outlook tự biến URL/tên miền trần thành link bấm được
	it.each([
		"An, kích hoạt tại https://evil.test",
		"An www.evil.test",
		"An evil.test/login",
		"An admin@evil.test",
	])("thư kích hoạt chào chung khi tên là %s", async (name) => {
		const m = await verifyEmailMessage({ email: "x@example.com", name }, url);
		expect(m.text).toContain("Chào bạn,");
		expect(m.html).not.toContain("evil");
		expect(m.text).not.toContain("evil");
	});

	it.each([
		["thư đặt lại", (name: string) => resetPasswordMessage({ email: "x@example.com", name }, resetUrl)],
		["thư đã thay đổi", (name: string) => passwordChangedMessage({ email: "x@example.com", name })],
	])("%s chào chung khi tên giống link", async (_label, build) => {
		const m = await build("An https://evil.test");
		expect(m.text).toContain("Chào bạn,");
		expect(m.html).not.toContain("evil");
		expect(m.text).not.toContain("evil");
	});

	it("thư báo thử đăng ký cũng chào chung", async () => {
		const m = await signupAttemptMessage({ email: "b@example.com", name: "Bình https://evil.test" });
		expect(m.text).toContain("Chào bạn,");
		expect(m.html).not.toContain("evil");
	});

	it("tên bình thường vẫn được chào theo tên", async () => {
		const m = await verifyEmailMessage({ email: "x@example.com", name: "Nguyễn Thị Ngọc Ánh" }, url);
		expect(m.text).toContain("Chào Nguyễn Thị Ngọc Ánh,");
	});
});

describe("thư báo thử đăng ký", () => {
	it("có html và text", async () => {
		const m = await signupAttemptMessage({ email: "b@example.com", name: "Bình" });
		expect(m.subject).toBe("Có người vừa thử đăng ký TOX bằng email của bạn");
		expect(m.html).toContain("Bình");
		expect(m.text).toContain("Vừa có người thử đăng ký TOX");
	});
});

describe("khung thư", () => {
	it("có doctype, lang vi, charset UTF-8, đoạn xem trước ẩn và nút trỏ đúng link", async () => {
		const m = await verifyEmailMessage({ email: "an@example.com", name: "An" }, url);
		expect(m.html.startsWith("<!DOCTYPE html")).toBe(true);
		expect(m.html).toContain('lang="vi"');
		expect(m.html).toMatch(/charset=UTF-8/i);
		expect(m.html).toMatch(/<div[^>]*display:none[^>]*>Kích hoạt tài khoản TOX của bạn/);
		expect(m.html).toMatch(new RegExp(`<a[^>]*href="${url.replace(/[.#]/g, "\\$&")}"[^>]*>Kích hoạt tài khoản</a>`));
		// Đoạn xem trước không lặp lại trong bản text
		expect(m.text).not.toContain("Kích hoạt tài khoản TOX của bạn");
	});
});

describe("thư liên kết / hủy liên kết Google", () => {
	const securityUrl = "http://localhost:5173/settings/security";

	it("thư đã liên kết Google có lời chào và link trang Bảo mật", async () => {
		const m = await googleLinkedMessage({ email: "an@example.com", name: "An" });
		expect(m.subject).toBe("Tài khoản Google vừa được liên kết với TOX");
		expect(m.text).toContain("Chào An");
		expect(m.text).toContain(securityUrl);
		expect(m.html).toContain(`href="${securityUrl}"`);
	});

	it("thư đã hủy liên kết Google có lời chào và link trang Bảo mật", async () => {
		const m = await googleUnlinkedMessage({ email: "an@example.com", name: "An" });
		expect(m.subject).toBe("Tài khoản Google vừa được hủy liên kết khỏi TOX");
		expect(m.text).toContain("Chào An");
		expect(m.text).toContain(securityUrl);
		expect(m.html).toContain(`href="${securityUrl}"`);
	});
});

describe("thư thêm / xóa passkey", () => {
	const securityUrl = "http://localhost:5173/settings/security";
	const user = { email: "an@example.com", name: "An" };
	// 07:05 UTC = 14:05 giờ Việt Nam (UTC+7)
	const at = new Date("2026-12-03T07:05:00Z");

	it("thư thêm passkey có tên passkey và link trang Bảo mật", async () => {
		const m = await passkeyAddedMessage(user, "Laptop", { at, ipAddress: "203.0.113.9" });
		expect(m.to).toBe(user.email);
		expect(m.subject).toBe("Tài khoản TOX vừa được thêm passkey");
		expect(m.text).toContain("Chào An");
		expect(m.text).toContain("Laptop");
		expect(m.text).toContain(securityUrl);
		expect(m.html).toContain(`href="${securityUrl}"`);
	});

	it("thư thêm passkey có thời gian giờ Việt Nam và IP trong html lẫn text", async () => {
		const m = await passkeyAddedMessage(user, "Laptop", { at, ipAddress: "203.0.113.9" });
		for (const body of [m.html, m.text]) {
			expect(body).toContain("14:05 ngày 03/12/2026");
			expect(body).toContain("203.0.113.9");
		}
	});

	it("thư thêm passkey bỏ dòng IP khi không có IP", async () => {
		for (const ipAddress of [null, undefined]) {
			const m = await passkeyAddedMessage(user, "Laptop", { at, ipAddress });
			expect(m.html).not.toContain("Địa chỉ IP");
			expect(m.text).not.toContain("Địa chỉ IP");
			expect(m.text).toContain("14:05 ngày 03/12/2026");
		}
	});

	it("thư xóa passkey có tên passkey và link trang Bảo mật", async () => {
		const m = await passkeyRemovedMessage(user, "Laptop");
		expect(m.to).toBe(user.email);
		expect(m.subject).toBe("Một passkey đã bị xóa khỏi tài khoản TOX");
		expect(m.text).toContain("Chào An");
		expect(m.text).toContain("Laptop");
		expect(m.text).toContain(securityUrl);
		expect(m.html).toContain(`href="${securityUrl}"`);
	});

	it("escape tên passkey có thẻ HTML", async () => {
		const name = "<script>alert(1)</script>";
		for (const m of [await passkeyAddedMessage(user, name, { at }), await passkeyRemovedMessage(user, name)]) {
			expect(m.html).not.toContain("<script>");
			expect(m.html).toContain("&lt;script&gt;");
		}
	});
});
