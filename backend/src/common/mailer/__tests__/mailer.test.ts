import { beforeEach, describe, expect, it, vi } from "vitest";

const { info, error } = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));

vi.mock("pino", () => ({ pino: () => ({ info, error }) }));

import { createMailer, mailer, sendInBackground } from "@/common/mailer";
import { ConsoleMailer } from "@/common/mailer/consoleMailer";
import { MailSendError } from "@/common/mailer/errors";
import { ResendMailer } from "@/common/mailer/resendMailer";
import { SmtpMailer } from "@/common/mailer/smtpMailer";

const msg = {
	to: "a@example.com",
	subject: "Xác minh email",
	text: "https://x.test/verify#token=SECRET",
	html: '<a href="https://x.test/verify#token=SECRETHTML">x</a>',
};

describe("createMailer", () => {
	const MAIL_FROM = "TOX <no-reply@mail.tox.io.vn>";

	it("production dùng Resend", () => {
		expect(createMailer({ NODE_ENV: "production", RESEND_API_KEY: "re_x", MAIL_FROM })).toBeInstanceOf(ResendMailer);
	});

	it("development có SMTP_URL dùng SMTP, không có thì in log", () => {
		expect(createMailer({ NODE_ENV: "development", MAIL_FROM, SMTP_URL: "smtp://localhost:1025" })).toBeInstanceOf(
			SmtpMailer,
		);
		expect(createMailer({ NODE_ENV: "development", MAIL_FROM })).toBeInstanceOf(ConsoleMailer);
	});

	it("test luôn in log, kể cả có SMTP_URL", () => {
		expect(createMailer({ NODE_ENV: "test", MAIL_FROM, SMTP_URL: "smtp://localhost:1025" })).toBeInstanceOf(
			ConsoleMailer,
		);
	});

	it("development ghi log info có chứa nội dung thư", async () => {
		await createMailer({ NODE_ENV: "development", MAIL_FROM }).send(msg);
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
