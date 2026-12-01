import type { Transporter } from "nodemailer";
import { MailSendError } from "./errors";
import type { Mailer, MailMessage } from "./mailer";

// Chỉ dùng ở development, gửi tới Mailpit (SMTP không TLS, không xác thực).
export class SmtpMailer implements Mailer {
	constructor(
		private readonly from: string,
		private readonly transport: Pick<Transporter, "sendMail">,
	) {}

	async send(message: MailMessage): Promise<void> {
		try {
			await this.transport.sendMail({
				from: this.from,
				to: message.to,
				subject: message.subject,
				html: message.html,
				text: message.text,
			});
		} catch {
			throw new MailSendError("smtp_error");
		}
	}
}
