import type { MailMessage } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { renderMail } from "@/emails/render";
import { SignupAttempt } from "@/emails/SignupAttempt";
import { VerifyEmail } from "@/emails/VerifyEmail";

interface MailUser {
	email: string;
	name: string;
}

// Link trỏ về trang web; token để sau dấu # nên không lọt vào log máy chủ hay header Referer.
export function buildVerifyUrl(token: string): string {
	return `${env.CORS_ORIGIN}/verify-email#token=${token}`;
}

export async function verifyEmailMessage(user: MailUser, url: string): Promise<MailMessage> {
	const { html, text } = await renderMail(<VerifyEmail name={user.name} url={url} />);
	return { to: user.email, subject: "Kích hoạt tài khoản TOX", html, text };
}

export async function signupAttemptMessage(user: MailUser): Promise<MailMessage> {
	const { html, text } = await renderMail(<SignupAttempt name={user.name} />);
	return { to: user.email, subject: "Có người vừa thử đăng ký TOX bằng email của bạn", html, text };
}
