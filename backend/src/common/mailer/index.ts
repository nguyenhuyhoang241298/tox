import { pino } from "pino";
import { env } from "@/common/utils/envConfig";
import { ConsoleMailer } from "./consoleMailer";
import type { Mailer, MailMessage } from "./mailer";

export type { Mailer, MailMessage } from "./mailer";

const logger = pino({ name: "mailer" });

export function createMailer(nodeEnv: "development" | "production" | "test"): Mailer {
	if (nodeEnv === "production") {
		throw new Error("Chưa cấu hình Mailer cho production (AUTH-08)");
	}
	return new ConsoleMailer();
}

export const mailer: Mailer = createMailer(env.NODE_ENV);

// Gửi thư không chặn request. Không ném lỗi; log lỗi chỉ gồm to và subject, không có nội dung thư (chứa link/token).
export function sendInBackground(message: MailMessage): void {
	void Promise.resolve()
		.then(() => mailer.send(message))
		.catch(() => {
			logger.error({ to: message.to, subject: message.subject }, "Gửi thư thất bại");
		});
}
