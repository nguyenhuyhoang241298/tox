// Giả lập siteverify của Cloudflare Turnstile cho test: không gọi mạng thật.
// setup.ts cài stub trước mỗi test; test đổi `captchaStub.mode` để thử nhánh lỗi.

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type CaptchaStubMode = "pass" | "fail" | "error";

export const captchaStub: {
	mode: CaptchaStubMode;
	calls: { response: string; remoteip?: string }[];
} = { mode: "pass", calls: [] };

function requestUrl(input: Parameters<typeof fetch>[0]): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

/** Thay `globalThis.fetch`: request tới siteverify trả theo `captchaStub.mode`, còn lại đi fetch gốc. */
export function installCaptchaStub(): void {
	captchaStub.mode = "pass";
	captchaStub.calls = [];
	const realFetch = globalThis.fetch;
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
		if (!requestUrl(input).startsWith(SITEVERIFY_URL)) return realFetch(input, init);
		captchaStub.calls.push(JSON.parse(String(init?.body ?? "{}")));
		if (captchaStub.mode === "error") throw new TypeError("fetch failed");
		const body =
			captchaStub.mode === "pass"
				? { success: true, hostname: "localhost" }
				: { success: false, "error-codes": ["invalid-input-response"] };
		return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
	});
}
