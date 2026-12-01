import { describe, expect, it } from "vitest";
import { signupAttemptMessage, verifyEmailMessage } from "@/api/auth/emails";

// JWT thật dài ~300 ký tự; bộ chuyển HTML → text không được ngắt dòng giữa link
const url = `http://localhost:5173/verify-email#token=${"a".repeat(320)}.b-c_d`;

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
		const name = `Ngọc <a href="https://evil.test">bấm</a> & co`;
		const m = await verifyEmailMessage({ email: "x@example.com", name }, url);
		expect(m.html).toContain("Ngọc");
		expect(m.html).not.toContain('<a href="https://evil.test"');
		expect(m.html).toContain("&lt;a href=");
		expect(m.subject).not.toContain("Ngọc");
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
