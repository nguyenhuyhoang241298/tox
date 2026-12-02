import { installCaptchaStub } from "@/test/captchaStub";

// Mọi test: siteverify của Turnstile được giả lập (restoreMocks gỡ spy sau mỗi test nên cài lại ở đây).
// TURNSTILE_LIVE=1: để captchaLive.test.ts gọi Cloudflare thật.
if (process.env.TURNSTILE_LIVE !== "1") {
	beforeEach(installCaptchaStub);
}
