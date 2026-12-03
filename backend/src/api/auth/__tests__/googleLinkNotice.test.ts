import { notifyManualGoogleLink } from "@/api/auth/googleLinkNotice";
import { sendInBackground } from "@/common/mailer";
import { user } from "@/db/schema";

const oauthState = vi.hoisted(() => ({ value: null as unknown, throws: false }));

vi.mock("better-auth/api", async (importOriginal) => ({
	...(await importOriginal<typeof import("better-auth/api")>()),
	getOAuthState: async () => {
		if (oauthState.throws) throw new Error("ngoài luồng OAuth");
		return oauthState.value;
	},
}));

vi.mock("@/common/mailer", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/common/mailer")>()),
	sendInBackground: vi.fn(),
}));

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

const send = vi.mocked(sendInBackground);
let userId = "";

beforeAll(async () => {
	const { db } = await import("@/db");
	const [row] = await db
		.insert(user)
		.values({ name: "An", email: "gln@example.com", emailVerified: true })
		.returning({ id: user.id });
	userId = row?.id ?? "";
});

beforeEach(() => {
	send.mockClear();
	oauthState.value = null;
	oauthState.throws = false;
});

afterAll(async () => {
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

describe("notifyManualGoogleLink", () => {
	it("liên kết thủ công Google thì gửi thư tới chủ tài khoản", async () => {
		oauthState.value = { link: { userId, email: "gln@example.com" } };

		await notifyManualGoogleLink({ providerId: "google", userId });

		expect(send).toHaveBeenCalledTimes(1);
		const message = await send.mock.calls[0]?.[0];
		expect(message?.to).toBe("gln@example.com");
		expect(message?.subject).toBe("Tài khoản Google vừa được liên kết với TOX");
	});

	it("đăng ký mới / tự gộp (state không có link) thì không gửi", async () => {
		oauthState.value = { callbackURL: "x" };
		await notifyManualGoogleLink({ providerId: "google", userId });
		expect(send).not.toHaveBeenCalled();
	});

	it("providerId khác google thì không gửi", async () => {
		oauthState.value = { link: { userId, email: "gln@example.com" } };
		await notifyManualGoogleLink({ providerId: "credential", userId });
		expect(send).not.toHaveBeenCalled();
	});

	it("getOAuthState ném lỗi (ngoài luồng OAuth) thì không gửi, không ném", async () => {
		oauthState.throws = true;
		await expect(notifyManualGoogleLink({ providerId: "google", userId })).resolves.toBeUndefined();
		expect(send).not.toHaveBeenCalled();
	});
});
