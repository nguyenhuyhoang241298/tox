import { describe, expect, it, vi } from "vitest";

const { info, error } = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));

vi.mock("pino", () => ({ pino: () => ({ info, error }) }));

import { createMailer, mailer, sendInBackground } from "@/common/mailer";

const msg = { to: "a@example.com", subject: "Xác minh email", text: "https://x.test/verify#token=SECRET" };

describe("createMailer", () => {
	it("production ném lỗi vì chưa cấu hình", () => {
		expect(() => createMailer("production")).toThrow("Chưa cấu hình Mailer cho production (AUTH-08)");
	});

	it("development ghi log info có chứa nội dung thư", async () => {
		await createMailer("development").send(msg);
		expect(info).toHaveBeenCalledWith(expect.objectContaining({ text: msg.text }), expect.any(String));
	});
});

describe("sendInBackground", () => {
	it("không ném và log lỗi không chứa nội dung thư khi send thất bại", async () => {
		vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
		expect(() => sendInBackground(msg)).not.toThrow();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
		const logged = JSON.stringify(error.mock.calls);
		expect(logged).not.toContain(msg.text);
		expect(logged).toContain(msg.to);
		expect(logged).toContain(msg.subject);
	});
});
