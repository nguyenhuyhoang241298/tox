import request from "supertest";
import { ORIGIN, WARM_UP_TIMEOUT_MS, warmUpServer } from "@/api/auth/__tests__/helpers";

// env được đọc lúc import server, nên đặt biến Google trước mọi import động
vi.hoisted(() => {
	process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
	process.env.GOOGLE_CLIENT_SECRET = "test-secret";
});

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

const SOCIAL = "/api/v1/auth/sign-in/social";

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

async function startGoogle(ip: string, callbackURL = `${ORIGIN}/`) {
	const { app } = await import("@/server");
	return request(app)
		.post(SOCIAL)
		.set("Origin", ORIGIN)
		.set("X-Forwarded-For", ip)
		.send({ provider: "google", callbackURL, errorCallbackURL: `${ORIGIN}/login` });
}

describe("đăng nhập Google: bắt đầu luồng", () => {
	it("trả URL Google có PKCE S256, scope openid email profile, chọn tài khoản", async () => {
		const res = await startGoogle("10.1.0.1");
		expect(res.status).toBe(200);
		const url = new URL(res.body.url);
		expect(url.origin).toBe("https://accounts.google.com");
		expect(url.searchParams.get("code_challenge_method")).toBe("S256");
		expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
		expect(url.searchParams.get("prompt")).toBe("select_account");
		expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:8080/api/v1/auth/callback/google");
	});

	it("callbackURL ngoài trustedOrigins bị từ chối", async () => {
		const res = await startGoogle("10.1.0.2", "https://evil.example/");
		expect(res.status).toBe(403);
	});

	it("giới hạn 20 lần/phút/IP", async () => {
		for (let i = 0; i < 20; i++) {
			expect((await startGoogle("10.1.0.3")).status).toBe(200);
		}
		expect((await startGoogle("10.1.0.3")).status).toBe(429);
	});
});

describe("đăng nhập Google: callback lỗi", () => {
	it("thiếu state thì chuyển về /login của web kèm mã lỗi", async () => {
		const { app } = await import("@/server");
		const res = await request(app).get("/api/v1/auth/callback/google?code=x");
		expect(res.status).toBe(302);
		expect(res.headers.location).toMatch(/^http:\/\/localhost:5173\/login\?error=/);
	});
});
