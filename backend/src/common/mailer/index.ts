import nodemailer from "nodemailer";
import { pino } from "pino";
import { Resend } from "resend";
import { env } from "@/common/utils/envConfig";
import { ConsoleMailer } from "./consoleMailer";
import { MailSendError } from "./errors";
import type { Mailer, MailMessage } from "./mailer";
import { ResendMailer } from "./resendMailer";
import { SmtpMailer } from "./smtpMailer";

export { MailSendError } from "./errors";
export type { Mailer, MailMessage } from "./mailer";

const logger = pino({ name: "mailer" });

export interface MailerEnv {
	NODE_ENV: "development" | "production" | "test";
	RESEND_API_KEY?: string;
	MAIL_FROM: string;
	SMTP_URL?: string;
}

// Production luôn gửi qua Resend (envSchema đã bắt buộc key); test luôn in log để không gửi thật.
export function createMailer(e: MailerEnv): Mailer {
	if (e.NODE_ENV === "production") {
		if (!e.RESEND_API_KEY) throw new Error("RESEND_API_KEY bắt buộc khi NODE_ENV=production");
		return new ResendMailer(e.MAIL_FROM, new Resend(e.RESEND_API_KEY));
	}
	if (e.NODE_ENV === "development" && e.SMTP_URL) {
		return new SmtpMailer(e.MAIL_FROM, nodemailer.createTransport(e.SMTP_URL));
	}
	return new ConsoleMailer();
}

export const mailer: Mailer = createMailer(env);

// Gửi thư không chặn request; nhận cả Promise (thư dựng bằng React Email là async). Không ném lỗi;
// log lỗi chỉ gồm to, subject và mã lỗi, không có nội dung thư (chứa link/token).
export function sendInBackground(message: MailMessage | Promise<MailMessage>): void {
	void Promise.resolve(message).then(
		(m) =>
			Promise.resolve()
				.then(() => mailer.send(m))
				.catch((err: unknown) => {
					const code = err instanceof MailSendError ? err.code : undefined;
					logger.error({ to: m.to, subject: m.subject, code }, "Gửi thư thất bại");
				}),
		() => {
			logger.error("Dựng thư thất bại");
		},
	);
}
