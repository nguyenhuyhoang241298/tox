import { TURNSTILE_TEST_SECRET_PASS } from "@/common/utils/envConfig";
import { SITEVERIFY_URL } from "@/test/captchaStub";

// Gọi siteverify thật bằng key test của Cloudflare. Mặc định bỏ qua (CI không phụ thuộc mạng);
// chạy tay: TURNSTILE_LIVE=1 pnpm vitest run src/api/auth/__tests__/captchaLive.test.ts
const TEST_SECRET_FAIL = "2x0000000000000000000000000000000AA";
// Token giả mà widget dùng site key test trả về
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

async function siteverify(secret: string) {
	const res = await fetch(SITEVERIFY_URL, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ secret, response: DUMMY_TOKEN }),
	});
	return (await res.json()) as { success: boolean };
}

describe.skipIf(process.env.TURNSTILE_LIVE !== "1")("Cloudflare siteverify thật (key test)", () => {
	test("always-pass secret accepts the dummy token", async () => {
		expect((await siteverify(TURNSTILE_TEST_SECRET_PASS)).success).toBe(true);
	});

	test("always-fail secret rejects the dummy token", async () => {
		expect((await siteverify(TEST_SECRET_FAIL)).success).toBe(false);
	});
});
