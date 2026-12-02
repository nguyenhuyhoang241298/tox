import { envSchema } from "@/common/utils/envConfig";

const base = {
	DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/tox_test",
	BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
	BETTER_AUTH_URL: "http://localhost:8080",
};

const prod = {
	...base,
	NODE_ENV: "production",
	CORS_ORIGIN: "https://tox.example",
	RESEND_API_KEY: "re_test",
	MAIL_FROM: "TOX <no-reply@mail.tox.io.vn>",
	TURNSTILE_SECRET_KEY: "0x-secret",
	GOOGLE_CLIENT_ID: "123.apps.googleusercontent.com",
	GOOGLE_CLIENT_SECRET: "GOCSPX-secret",
};

function issuePaths(input: Record<string, unknown>) {
	const r = envSchema.safeParse(input);
	return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("envSchema CORS_ORIGIN", () => {
	it("strips trailing slashes", () => {
		const parsed = envSchema.parse({ ...prod, CORS_ORIGIN: "https://tox.example/" });
		expect(parsed.CORS_ORIGIN).toBe("https://tox.example");
	});

	it("requires CORS_ORIGIN in production", () => {
		const result = envSchema.safeParse({ ...base, NODE_ENV: "production" });
		expect(result.success).toBe(false);
		// NODE_ENV mặc định là production nên cũng bắt buộc
		expect(envSchema.safeParse(base).success).toBe(false);
	});

	it("defaults to localhost outside production", () => {
		expect(envSchema.parse({ ...base, NODE_ENV: "development" }).CORS_ORIGIN).toBe("http://localhost:5173");
		expect(envSchema.parse({ ...base, NODE_ENV: "test" }).CORS_ORIGIN).toBe("http://localhost:5173");
	});
});

describe("envSchema email", () => {
	it("production đủ biến thì hợp lệ", () => {
		expect(issuePaths(prod)).toEqual([]);
	});

	it("production thiếu RESEND_API_KEY hoặc MAIL_FROM thì lỗi đúng biến", () => {
		const { RESEND_API_KEY: _k, ...noKey } = prod;
		const { MAIL_FROM: _f, ...noFrom } = prod;
		expect(issuePaths(noKey)).toContain("RESEND_API_KEY");
		expect(issuePaths(noFrom)).toContain("MAIL_FROM");
	});

	it("MAIL_FROM sai định dạng thì lỗi", () => {
		expect(issuePaths({ ...prod, MAIL_FROM: "TOX no-reply" })).toContain("MAIL_FROM");
		expect(issuePaths({ ...prod, MAIL_FROM: "TOX <no-reply>" })).toContain("MAIL_FROM");
		expect(issuePaths({ ...prod, MAIL_FROM: "no-reply@mail.tox.io.vn" })).toEqual([]);
	});

	it("ngoài production MAIL_FROM có mặc định", () => {
		expect(envSchema.parse({ ...base, NODE_ENV: "development" }).MAIL_FROM).toBe("TOX <no-reply@localhost>");
	});

	it("SMTP_URL phải là smtp:// hoặc smtps://", () => {
		expect(issuePaths({ ...base, NODE_ENV: "development", SMTP_URL: "http://localhost:1025" })).toContain("SMTP_URL");
		expect(issuePaths({ ...base, NODE_ENV: "development", SMTP_URL: "smtp://localhost:1025" })).toEqual([]);
	});
});

describe("envSchema TURNSTILE_SECRET_KEY", () => {
	it("is required in production", () => {
		const { TURNSTILE_SECRET_KEY: _k, ...noKey } = prod;
		expect(issuePaths(noKey)).toContain("TURNSTILE_SECRET_KEY");
	});

	it("defaults to the always-pass test secret outside production", () => {
		const parsed = envSchema.parse({ ...base, NODE_ENV: "development" });
		expect(parsed.TURNSTILE_SECRET_KEY).toBe("1x0000000000000000000000000000000AA");
	});

	it("keeps the configured secret", () => {
		expect(envSchema.parse(prod).TURNSTILE_SECRET_KEY).toBe("0x-secret");
	});
});

describe("envSchema Google", () => {
	it("production thiếu GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET thì lỗi đúng biến", () => {
		const { GOOGLE_CLIENT_ID: _i, ...noId } = prod;
		const { GOOGLE_CLIENT_SECRET: _s, ...noSecret } = prod;
		expect(issuePaths(noId)).toContain("GOOGLE_CLIENT_ID");
		expect(issuePaths(noSecret)).toContain("GOOGLE_CLIENT_SECRET");
	});

	it("ngoài production không đặt cả hai thì hợp lệ (tắt Google)", () => {
		expect(issuePaths({ ...base, NODE_ENV: "development" })).toEqual([]);
		expect(issuePaths({ ...base, NODE_ENV: "test" })).toEqual([]);
	});

	it("chỉ đặt một trong hai thì lỗi, kể cả ngoài production", () => {
		expect(issuePaths({ ...base, NODE_ENV: "development", GOOGLE_CLIENT_ID: "x" })).toEqual(["GOOGLE_CLIENT_SECRET"]);
		expect(issuePaths({ ...base, NODE_ENV: "test", GOOGLE_CLIENT_SECRET: "x" })).toEqual(["GOOGLE_CLIENT_ID"]);
	});
});
