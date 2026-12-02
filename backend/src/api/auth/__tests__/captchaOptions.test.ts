import { captchaOptions } from "@/api/auth/captcha";

describe("captchaOptions", () => {
	test("production checks the hostname of CORS_ORIGIN", () => {
		const o = captchaOptions({ TURNSTILE_SECRET_KEY: "s", CORS_ORIGIN: "https://tox.io.vn", isProduction: true });
		expect(o.allowedHostnames).toEqual(["tox.io.vn"]);
	});

	test("non-production does not check the hostname", () => {
		const o = captchaOptions({ TURNSTILE_SECRET_KEY: "s", CORS_ORIGIN: "http://localhost:5173", isProduction: false });
		expect(o.allowedHostnames).toBeUndefined();
	});

	test("uses cloudflare-turnstile with the default endpoints", () => {
		const o = captchaOptions({ TURNSTILE_SECRET_KEY: "s", CORS_ORIGIN: "https://tox.io.vn", isProduction: true });
		expect(o.provider).toBe("cloudflare-turnstile");
		expect(o.secretKey).toBe("s");
		expect(o.endpoints).toBeUndefined();
	});
});
