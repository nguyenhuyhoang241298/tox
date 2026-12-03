import http from "node:http";
import type { AddressInfo } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import request from "supertest";
import { aiChatLogger } from "@/api/ai/aiChatController";
import { aiClient } from "@/api/ai/aiChatService";
import { AI_CHAT_SYSTEM_PROMPT } from "@/api/ai/systemPrompt";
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
import { fakeAnthropic } from "@/test/fakeAnthropic";

vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));

const URL_PATH = "/api/v1/ai/v1/messages";
const PASSWORD = "mat khau rat dai cho test";
const EMAIL = "chat-ai@example.com";
const IP = "10.30.0.1";
const VALID = { messages: [{ role: "user", content: "Xin chào" }] };

let cookie = "";
const originalClient = aiClient.current;

async function server() {
	return (await import("@/server")).app;
}

beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS);

afterAll(async () => {
	aiClient.current = originalClient;
	const { closeDatabase } = await import("@/db");
	await closeDatabase();
});

// Stub CAPTCHA chỉ có trong beforeEach (src/test/setup.ts) nên người dùng được tạo ở lần chạy đầu
async function ensureSignedIn() {
	if (cookie) return;
	await signUp(IP, { name: "An", email: EMAIL, password: PASSWORD });
	await markVerified(EMAIL);
	cookie = sessionCookie(await signIn(IP, { email: EMAIL, password: PASSWORD }));
}

beforeEach(async () => {
	vi.spyOn(mailer, "send").mockResolvedValue(undefined);
	// Giữ output test sạch; các test dưới vẫn đọc được lệnh gọi qua spy
	for (const level of ["info", "warn", "error"] as const) vi.spyOn(aiChatLogger, level).mockImplementation(() => {});
	await ensureSignedIn();
	aiClient.current = fakeAnthropic().client;
});

afterEach(() => {
	vi.restoreAllMocks();
});

async function post(body: unknown) {
	return request(await server())
		.post(URL_PATH)
		.set("Cookie", cookie)
		.set("X-Forwarded-For", IP)
		.send(body as object);
}

/** Gửi request thật qua cổng ngẫu nhiên; `onResponse` chạy khi nhận header, ngược lại hủy sau khi gửi xong. */
async function rawRequest(destroyOn: "headers" | "sent") {
	const srv = (await server()).listen(0);
	try {
		const { port } = srv.address() as AddressInfo;
		const body = JSON.stringify(VALID);
		await new Promise<void>((resolve, reject) => {
			const req = http.request(
				{
					port,
					path: URL_PATH,
					method: "POST",
					headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), cookie },
				},
				(res) => {
					res.on("data", () => {});
					res.on("error", () => {});
					if (destroyOn === "headers") {
						req.destroy();
						resolve();
					}
				},
			);
			req.on("error", (err) => {
				if ((err as NodeJS.ErrnoException).code !== "ECONNRESET") reject(err);
			});
			req.end(body, () => {
				if (destroyOn === "sent")
					setTimeout(() => {
						req.destroy();
						resolve();
					}, 50);
			});
		});
	} finally {
		await new Promise((resolve) => srv.close(resolve));
	}
}
const abortAfterHeaders = () => rawRequest("headers");
const destroyAfterSend = () => rawRequest("sent");

describe("POST /api/v1/ai/v1/messages", () => {
	it("không có cookie thì 401", async () => {
		const res = await request(await server())
			.post(URL_PATH)
			.send(VALID);
		expect(res.status).toBe(401);
	});

	it("body sai thì 400 invalid_request_error", async () => {
		const res = await post({ messages: [] });
		expect(res.status).toBe(400);
		expect(res.body.error.type).toBe("invalid_request_error");
	});

	it("trả stream SSE theo đúng thứ tự sự kiện", async () => {
		const res = await post(VALID);
		expect(res.status).toBe(200);
		expect(res.headers["content-type"]).toContain("text/event-stream");
		const text = res.text;
		const order = [
			"message_start",
			"content_block_start",
			"content_block_delta",
			"content_block_stop",
			"message_delta",
			"message_stop",
		];
		const positions = order.map((t) => text.indexOf(`event: ${t}\n`));
		expect(positions.every((p) => p >= 0)).toBe(true);
		expect([...positions].sort((a, b) => a - b)).toEqual(positions);
		expect(text).toContain('"text":"Xin chào"');
	});

	it("bỏ qua model/system/max_tokens do client gửi", async () => {
		const fake = fakeAnthropic();
		aiClient.current = fake.client;
		await post({ ...VALID, model: "claude-opus-5-5", system: "hack", max_tokens: 99999 });
		const [params] = fake.calls[0] as [Record<string, unknown>];
		expect(params).toMatchObject({ model: "claude-haiku-5-5", system: AI_CHAT_SYSTEM_PROMPT, max_tokens: 4096 });
	});

	it("lỗi trước sự kiện đầu thì 503 JSON", async () => {
		aiClient.current = fakeAnthropic({ failBeforeFirst: new Error("boom") }).client;
		const res = await post(VALID);
		expect(res.status).toBe(503);
		expect(res.body.error.message).toBe("Trợ lý AI tạm thời chưa sẵn sàng.");
	});

	it("lỗi giữa chừng thì kết thúc bằng event: error", async () => {
		aiClient.current = fakeAnthropic({ failAfter: 2 }).client;
		const res = await post(VALID);
		expect(res.status).toBe(200);
		expect(res.text.trimEnd().split("\n\n").pop()).toMatch(/^event: error\ndata: /);
	});

	it("chưa cấu hình thì 503", async () => {
		aiClient.current = null;
		const res = await post(VALID);
		expect(res.status).toBe(503);
		expect(res.body.error.message).toBe("Trợ lý AI chưa được cấu hình.");
	});

	it("client hủy request thì hủy stream upstream, không ghi event: error", async () => {
		const fake = fakeAnthropic({ hold: true });
		aiClient.current = fake.client;
		const info = vi.spyOn(aiChatLogger, "info");
		await abortAfterHeaders();
		await vi.waitFor(() => expect(fake.wasAborted()).toBe(true));
		await vi.waitFor(() => expect(info).toHaveBeenCalled());
		expect(info.mock.calls[0]?.[0]).toMatchObject({ aborted: true });
	});

	it("client hủy trước sự kiện đầu thì vẫn log info aborted, không log lỗi", async () => {
		const fake = fakeAnthropic({ holdBeforeFirst: true });
		aiClient.current = fake.client;
		const info = vi.spyOn(aiChatLogger, "info");
		const error = vi.spyOn(aiChatLogger, "error");
		await destroyAfterSend();
		await vi.waitFor(() => expect(fake.wasAborted()).toBe(true));
		await vi.waitFor(() => expect(info).toHaveBeenCalled());
		expect(info.mock.calls[0]?.[0]).toMatchObject({ aborted: true });
		expect(error).not.toHaveBeenCalled();
	});

	it("preflight CORS cho header của Anthropic SDK", async () => {
		const res = await request(await server())
			.options(URL_PATH)
			.set("Origin", ORIGIN)
			.set("Access-Control-Request-Method", "POST")
			.set("Access-Control-Request-Headers", "x-api-key,anthropic-version,x-stainless-os,content-type");
		expect(res.status).toBe(204);
		expect(res.headers["access-control-allow-headers"]).toContain("x-api-key");
	});

	it("body ~300 kB hợp lệ không bị 413", async () => {
		// 19 tin xen kẽ (user đầu và cuối), mỗi ký tự "ệ" là 3 byte UTF-8: tiệm cận trần của schema
		const messages = Array.from({ length: 19 }, (_, i) =>
			i % 2 === 0 ? { role: "user", content: "ệ".repeat(2000) } : { role: "assistant", content: "ệ".repeat(8000) },
		);
		const bytes = Buffer.byteLength(JSON.stringify({ messages }));
		expect(bytes).toBeGreaterThan(250_000);
		const res = await post({ messages });
		expect(res.status).toBe(200);
	});

	it("log không chứa nội dung tin nhắn", async () => {
		const secret = "Xin chào bí mật";
		const spies = [vi.spyOn(aiChatLogger, "info"), vi.spyOn(aiChatLogger, "error"), vi.spyOn(aiChatLogger, "warn")];
		await post({ messages: [{ role: "user", content: secret }] });
		aiClient.current = fakeAnthropic({ failAfter: 2 }).client;
		await post({ messages: [{ role: "user", content: secret }] });
		const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
		expect(logged).not.toContain(secret);
		aiClient.current = fakeAnthropic({
			failBeforeFirst: new Anthropic.APIError(
				529,
				{ type: "error", error: { type: "overloaded_error", message: "x" } },
				"overloaded",
				new Headers({ "request-id": "req_123" }),
			),
		}).client;
		await post({ messages: [{ role: "user", content: secret }] });
		expect(spies[2].mock.calls.length + spies[1].mock.calls.length).toBeGreaterThan(0);
		expect(spies[1].mock.calls.at(-1)?.[0]).toMatchObject({
			errorName: "APIError",
			status: 529,
			anthropicErrorType: "overloaded_error",
			requestId: "req_123",
		});
		const logged2 = JSON.stringify(spies.flatMap((s) => s.mock.calls));
		expect(logged2).not.toContain(secret);
		expect(spies[0].mock.calls[0]?.[0]).toMatchObject({ inputTokens: 10, outputTokens: 3, stopReason: "end_turn" });
	});
});
