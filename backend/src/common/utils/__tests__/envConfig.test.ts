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
	PASSKEY_RP_ID: "tox.example",
	ANTHROPIC_API_KEY: "sk-ant-test",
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
	const google = { GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "secret" };

	it("bật Google khi có đủ client ID và secret", () => {
		expect(envSchema.parse({ ...prod, ...google }).googleEnabled).toBe(true);
	});

	it("thiếu một trong hai thì tắt", () => {
		expect(envSchema.parse({ ...prod, GOOGLE_CLIENT_ID: google.GOOGLE_CLIENT_ID }).googleEnabled).toBe(false);
		expect(envSchema.parse({ ...prod, GOOGLE_CLIENT_SECRET: "secret" }).googleEnabled).toBe(false);
	});

	it("chuỗi rỗng coi như chưa đặt", () => {
		expect(envSchema.parse({ ...prod, ...google, GOOGLE_CLIENT_ID: "" }).googleEnabled).toBe(false);
	});

	it("production không có Google vẫn khởi động được", () => {
		expect(issuePaths(prod)).toEqual([]);
		expect(envSchema.parse(prod).googleEnabled).toBe(false);
	});
});

describe("envSchema PASSKEY_RP_ID", () => {
	it("production thiếu PASSKEY_RP_ID thì lỗi đúng biến", () => {
		const { PASSKEY_RP_ID: _id, ...noRpId } = prod;
		expect(issuePaths(noRpId)).toContain("PASSKEY_RP_ID");
		expect(issuePaths({ ...noRpId, PASSKEY_RP_ID: "tox.io.vn" })).toEqual([]);
	});

	it("ngoài production thiếu thì bằng hostname của CORS_ORIGIN", () => {
		expect(envSchema.parse({ ...base, NODE_ENV: "development" }).PASSKEY_RP_ID).toBe("localhost");
		expect(
			envSchema.parse({ ...base, NODE_ENV: "development", CORS_ORIGIN: "https://app.tox.example:8443/" }).PASSKEY_RP_ID,
		).toBe("app.tox.example");
	});

	it("có giá trị thì giữ nguyên", () => {
		expect(envSchema.parse({ ...prod, PASSKEY_RP_ID: "tox.io.vn" }).PASSKEY_RP_ID).toBe("tox.io.vn");
		expect(envSchema.parse({ ...base, NODE_ENV: "test", PASSKEY_RP_ID: "example.com" }).PASSKEY_RP_ID).toBe(
			"example.com",
		);
	});
});

describe("envSchema trợ lý AI", () => {
	it("production thiếu ANTHROPIC_API_KEY thì lỗi đúng biến", () => {
		const { ANTHROPIC_API_KEY: _k, ...noKey } = prod;
		expect(issuePaths(noKey)).toContain("ANTHROPIC_API_KEY");
		expect(issuePaths(prod)).toEqual([]);
	});

	it("dev không có key vẫn hợp lệ, dùng giá trị mặc định", () => {
		const parsed = envSchema.parse({ ...base, NODE_ENV: "development" });
		expect(parsed.ANTHROPIC_API_KEY).toBeUndefined();
		expect(parsed.AI_CHAT_MODEL).toBe("claude-haiku-5-5");
		expect(parsed.AI_CHAT_RATE_LIMIT_PER_10_MIN).toBe(30);
		expect(parsed.AI_CHAT_DAILY_LIMIT).toBe(200);
	});

	it("ANTHROPIC_API_KEY rỗng coi như chưa đặt", () => {
		expect(
			envSchema.parse({ ...base, NODE_ENV: "development", ANTHROPIC_API_KEY: "" }).ANTHROPIC_API_KEY,
		).toBeUndefined();
		expect(issuePaths({ ...prod, ANTHROPIC_API_KEY: "" })).toContain("ANTHROPIC_API_KEY");
	});
});
