import request from "supertest";
import {
	markVerified,
	ORIGIN,
	sessionCookie,
	signIn,
	signUp,
	WARM_UP_TIMEOUT_MS,
	warmUpServer,
} from "@/api/auth/__tests__/helpers";
import { mailer } from "@/common/mailer";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

beforeEach(() => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

const REGISTER_OPTIONS = "/api/v1/auth/passkey/generate-register-options";
const LIST = "/api/v1/auth/passkey/list-user-passkeys";
const PASSWORD = "mat khau rat dai cho test";

async function signedInUser(ip: string, email: string): Promise<string> {
	await signUp(ip, { name: "An", email, password: PASSWORD });
	await markVerified(email);
	const res = await signIn(ip, { email, password: PASSWORD });
	expect(res.status).toBe(200);
	return sessionCookie(res);
}

describe("cấu hình plugin passkey", () => {
	it("generate-register-options bắt buộc discoverable credential và không lộ email", async () => {
		const email = "pk-options@example.com";
		const cookie = await signedInUser("203.0.113.201", email);
		const { app } = await import("@/server");

		const res = await request(app)
			.get(REGISTER_OPTIONS)
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", "203.0.113.201")
			.set("Cookie", cookie);

		expect(res.status).toBe(200);
		expect(res.body.authenticatorSelection.residentKey).toBe("required");
		expect(res.body.rp).toEqual({ id: "localhost", name: "TOX" });
		expect(res.body.user.id).not.toContain(email);
	});

	it("list-user-passkeys của user mới trả mảng rỗng", async () => {
		const cookie = await signedInUser("203.0.113.202", "pk-list@example.com");
		const { app } = await import("@/server");

		const res = await request(app)
			.get(LIST)
			.set("Origin", ORIGIN)
			.set("X-Forwarded-For", "203.0.113.202")
			.set("Cookie", cookie);

		expect(res.status).toBe(200);
		expect(res.body).toEqual([]);
	});
});
