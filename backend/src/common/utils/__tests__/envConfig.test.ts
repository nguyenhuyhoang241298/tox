import { envSchema } from "@/common/utils/envConfig";

const base = {
	DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/tox_test",
	BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
	BETTER_AUTH_URL: "http://localhost:8080",
};

describe("envSchema CORS_ORIGIN", () => {
	it("strips trailing slashes", () => {
		const parsed = envSchema.parse({ ...base, NODE_ENV: "production", CORS_ORIGIN: "https://tox.example/" });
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
