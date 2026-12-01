import { beforeEach, describe, expect, it, vi } from "vitest";

const { info, error } = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));

vi.mock("pino", () => ({ pino: () => ({ info, error }) }));

import { createMailer, mailer, sendInBackground } from "@/common/mailer";
import { MailSendError } from "@/common/mailer/errors";

const msg = {
	to: "a@example.com",
	subject: "Xác minh email",
	text: "https://x.test/verify#token=SECRET",
	html: '<a href="https://x.test/verify#token=SECRETHTML">x</a>',
};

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
	beforeEach(() => {
		error.mockClear();
	});

	it("không ném và log lỗi không chứa nội dung thư khi send thất bại", async () => {
		vi.spyOn(mailer, "send").mockRejectedValue(new Error("smtp down"));
		expect(() => sendInBackground(msg)).not.toThrow();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
		const logged = JSON.stringify(error.mock.calls);
		expect(logged).not.toContain("SECRET");
		expect(logged).toContain(msg.to);
		expect(logged).toContain(msg.subject);
	});

	it("không ném và có log lỗi khi dựng thư thất bại", async () => {
		const send = vi.spyOn(mailer, "send");
		expect(() => sendInBackground(Promise.reject(new Error("render failed")))).not.toThrow();
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
		expect(send).not.toHaveBeenCalled();
	});

	it("chờ thư dựng xong rồi gửi", async () => {
		const send = vi.spyOn(mailer, "send").mockResolvedValue(undefined);
		sendInBackground(Promise.resolve(msg));
		await vi.waitFor(() => expect(send).toHaveBeenCalledWith(msg));
	});

	it("log mã lỗi của MailSendError, không có nội dung thư", async () => {
		vi.spyOn(mailer, "send").mockRejectedValue(new MailSendError("validation_error"));
		sendInBackground(msg);
		await vi.waitFor(() => expect(error).toHaveBeenCalled());
		const logged = JSON.stringify(error.mock.calls);
		expect(logged).toContain("validation_error");
		expect(logged).toContain(msg.to);
		expect(logged).not.toContain("SECRET");
	});
});
