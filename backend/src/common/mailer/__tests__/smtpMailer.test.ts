import nodemailer from "nodemailer";
import { describe, expect, it, vi } from "vitest";
import { MailSendError } from "@/common/mailer/errors";
import { SmtpMailer } from "@/common/mailer/smtpMailer";

const FROM = "TOX <no-reply@localhost>";
const msg = { to: "a@example.com", subject: "Kích hoạt", text: "link", html: "<p>link</p>" };

describe("SmtpMailer", () => {
	it("gửi đúng from/to/subject/html/text qua transport", async () => {
		const transport = nodemailer.createTransport({ jsonTransport: true });
		const sendMail = vi.spyOn(transport, "sendMail");
		await new SmtpMailer(FROM, transport).send(msg);
		const info = await sendMail.mock.results[0]?.value;
		const sent = JSON.parse(String(info.message));
		expect(sent.from).toEqual({ address: "no-reply@localhost", name: "TOX" });
		expect(sent.to).toEqual([{ address: "a@example.com", name: "" }]);
		expect(sent.subject).toBe("Kích hoạt");
		expect(sent.html).toBe(msg.html);
		expect(sent.text).toBe(msg.text);
	});

	it("transport lỗi thì ném MailSendError smtp_error", async () => {
		const transport = { sendMail: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")) };
		await expect(new SmtpMailer(FROM, transport).send(msg)).rejects.toMatchObject({ code: "smtp_error" });
		await expect(new SmtpMailer(FROM, transport).send(msg)).rejects.toBeInstanceOf(MailSendError);
	});
});
