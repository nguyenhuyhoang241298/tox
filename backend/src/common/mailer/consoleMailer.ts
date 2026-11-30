import { pino } from "pino";
import type { Mailer, MailMessage } from "./mailer";

const logger = pino({ name: "console-mailer" });

// Chỉ dùng cho development/test: in nội dung thư (gồm link xác minh) ra log thay vì gửi thật.
export class ConsoleMailer implements Mailer {
	async send(message: MailMessage): Promise<void> {
		logger.info({ to: message.to, subject: message.subject, text: message.text }, "Gửi thư (console)");
	}
}
