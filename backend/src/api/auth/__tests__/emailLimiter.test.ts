import { createEmailLimiter } from "@/api/auth/emailLimiter";

describe("createEmailLimiter", () => {
	it("cho 3 lần rồi chặn lần 4", () => {
		const limiter = createEmailLimiter({ max: 3, windowMs: 1000 });
		expect([1, 2, 3, 4].map(() => limiter.allow("a@example.com"))).toEqual([true, true, true, false]);
	});

	it("chuẩn hóa email: khác hoa thường và khoảng trắng vẫn chung bộ đếm", () => {
		const limiter = createEmailLimiter({ max: 3, windowMs: 1000 });
		limiter.allow(" Lan@Example.com ");
		limiter.allow("lan@example.com");
		limiter.allow("LAN@example.com");
		expect(limiter.allow("lan@example.com")).toBe(false);
	});

	it("email khác nhau có bộ đếm riêng", () => {
		const limiter = createEmailLimiter({ max: 1, windowMs: 1000 });
		expect(limiter.allow("a@example.com")).toBe(true);
		expect(limiter.allow("b@example.com")).toBe(true);
	});

	it("qua cửa sổ thì cho lại", () => {
		let t = 0;
		const limiter = createEmailLimiter({ max: 3, windowMs: 1000, now: () => t });
		for (let i = 0; i < 3; i++) limiter.allow("a@example.com");
		expect(limiter.allow("a@example.com")).toBe(false);
		t += 1001;
		expect(limiter.allow("a@example.com")).toBe(true);
	});
});
