import request from "supertest";
import { ORIGIN, WARM_UP_TIMEOUT_MS, warmUpServer } from "@/api/auth/__tests__/helpers";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

it("không có biến Google thì không bắt đầu được luồng Google", async () => {
	const { app } = await import("@/server");
	const res = await request(app)
		.post("/api/v1/auth/sign-in/social")
		.set("Origin", ORIGIN)
		.send({ provider: "google", callbackURL: `${ORIGIN}/` });
	expect(res.status).not.toBe(200);
	expect(res.body.url).toBeUndefined();
});
