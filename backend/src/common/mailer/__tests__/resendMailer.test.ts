import { describe, expect, it, vi } from "vitest";
import { MailSendError } from "@/common/mailer/errors";
import { type ResendClient, ResendMailer } from "@/common/mailer/resendMailer";

const FROM = "TOX <no-reply@mail.tox.io.vn>";
const msg = { to: "a@example.com", subject: "Kích hoạt", text: "link SECRET", html: "<p>SECRET</p>" };

function fakeClient(send: ReturnType<typeof vi.fn>): ResendClient {
	return { emails: { send } } as unknown as ResendClient;
}

describe("ResendMailer", () => {
	it("gửi đúng from/to/subject/html/text", async () => {
		const send = vi.fn().mockResolvedValue({ data: { id: "1" }, error: null });
		await new ResendMailer(FROM, fakeClient(send)).send(msg);
		expect(send).toHaveBeenCalledWith({ from: FROM, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
	});

	it("Resend trả error thì ném MailSendError chỉ mang mã lỗi", async () => {
		const send = vi.fn().mockResolvedValue({
			data: null,
			error: { name: "validation_error", message: "Invalid `to` field: a@example.com SECRET", statusCode: 422 },
		});
		const p = new ResendMailer(FROM, fakeClient(send)).send(msg);
		await expect(p).rejects.toBeInstanceOf(MailSendError);
		await expect(p).rejects.toMatchObject({ code: "validation_error" });
		await expect(p).rejects.not.toHaveProperty("message", expect.stringContaining("SECRET"));
	});

	it("SDK ném lỗi mạng thì ném MailSendError network_error", async () => {
		const send = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
		await expect(new ResendMailer(FROM, fakeClient(send)).send(msg)).rejects.toMatchObject({
			name: "MailSendError",
			code: "network_error",
		});
	});
});
