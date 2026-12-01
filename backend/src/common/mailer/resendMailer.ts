import type { Resend } from "resend";
import { MailSendError } from "./errors";
import type { Mailer, MailMessage } from "./mailer";

export type ResendClient = Pick<Resend, "emails">;

export class ResendMailer implements Mailer {
	constructor(
		private readonly from: string,
		private readonly client: ResendClient,
	) {}

	async send(message: MailMessage): Promise<void> {
		let result: Awaited<ReturnType<ResendClient["emails"]["send"]>>;
		try {
			result = await this.client.emails.send({
				from: this.from,
				to: message.to,
				subject: message.subject,
				html: message.html,
				text: message.text,
			});
		} catch {
			throw new MailSendError("network_error");
		}
		// SDK trả { error } thay vì ném
		if (result.error) {
			throw new MailSendError(result.error.name);
		}
	}
}
