import { pino } from "pino";
import { env } from "@/common/utils/envConfig";
import { ConsoleMailer } from "./consoleMailer";
import { MailSendError } from "./errors";
import type { Mailer, MailMessage } from "./mailer";

export { MailSendError } from "./errors";
export type { Mailer, MailMessage } from "./mailer";

const logger = pino({ name: "mailer" });

export function createMailer(nodeEnv: "development" | "production" | "test"): Mailer {
	if (nodeEnv === "production") {
		throw new Error("Chưa cấu hình Mailer cho production (AUTH-08)");
	}
	return new ConsoleMailer();
}

export const mailer: Mailer = createMailer(env.NODE_ENV);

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
