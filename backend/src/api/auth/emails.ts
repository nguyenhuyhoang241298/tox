import type { MailMessage } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";

interface MailUser {
	email: string;
	name: string;
}

// Link trỏ về trang web; token để sau dấu # nên không lọt vào log máy chủ hay header Referer.
export function buildVerifyUrl(token: string): string {
	return `${env.CORS_ORIGIN}/verify-email#token=${token}`;
}

export function verifyEmailMessage(user: MailUser, url: string): MailMessage {
	return {
		to: user.email,
		subject: "Kích hoạt tài khoản TOX",
		text: [
			`Chào ${user.name},`,
			"",
			"Bấm vào liên kết dưới đây để kích hoạt tài khoản TOX của bạn (hiệu lực trong 24 giờ):",
			url,
			"",
			"Nếu bạn không đăng ký TOX, hãy bỏ qua email này.",
		].join("\n"),
	};
}

export function signupAttemptMessage(user: MailUser): MailMessage {
	return {
		to: user.email,
		subject: "Có người vừa thử đăng ký TOX bằng email của bạn",
		text: [
			`Chào ${user.name},`,
			"",
			"Vừa có người thử đăng ký TOX bằng địa chỉ email này.",
			"Nếu là bạn: tài khoản của bạn đã có sẵn, chức năng đăng nhập sẽ sớm có.",
			"Nếu không phải bạn: bạn có thể bỏ qua email này, tài khoản của bạn không bị thay đổi.",
		].join("\n"),
	};
}
