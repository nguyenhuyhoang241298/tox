import type { MailMessage } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { GoogleLinked } from "@/emails/GoogleLinked";
import { GoogleUnlinked } from "@/emails/GoogleUnlinked";
import { PasskeyAdded } from "@/emails/PasskeyAdded";
import { PasskeyRemoved } from "@/emails/PasskeyRemoved";
import { PasswordChanged } from "@/emails/PasswordChanged";
import { ResetPassword } from "@/emails/ResetPassword";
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

export function buildResetPasswordUrl(token: string): string {
	return `${env.CORS_ORIGIN}/reset-password#token=${token}`;
}

export async function verifyEmailMessage(user: MailUser, url: string): Promise<MailMessage> {
	const { html, text } = await renderMail(<VerifyEmail name={user.name} url={url} />);
	return { to: user.email, subject: "Kích hoạt tài khoản TOX", html, text };
}

export async function signupAttemptMessage(user: MailUser): Promise<MailMessage> {
	const { html, text } = await renderMail(<SignupAttempt name={user.name} />);
	return { to: user.email, subject: "Có người vừa thử đăng ký TOX bằng email của bạn", html, text };
}

export async function resetPasswordMessage(user: MailUser, url: string): Promise<MailMessage> {
	const { html, text } = await renderMail(<ResetPassword name={user.name} url={url} />);
	return { to: user.email, subject: "Đặt lại mật khẩu TOX", html, text };
}

export async function passwordChangedMessage(user: MailUser): Promise<MailMessage> {
	const forgotPasswordUrl = `${env.CORS_ORIGIN}/forgot-password`;
	const { html, text } = await renderMail(<PasswordChanged name={user.name} forgotPasswordUrl={forgotPasswordUrl} />);
	return { to: user.email, subject: "Mật khẩu TOX của bạn vừa được thay đổi", html, text };
}

const securityUrl = () => `${env.CORS_ORIGIN}/settings/security`;

export async function googleLinkedMessage(user: MailUser): Promise<MailMessage> {
	const { html, text } = await renderMail(<GoogleLinked name={user.name} securityUrl={securityUrl()} />);
	return { to: user.email, subject: "Tài khoản Google vừa được liên kết với TOX", html, text };
}

export async function googleUnlinkedMessage(user: MailUser): Promise<MailMessage> {
	const { html, text } = await renderMail(<GoogleUnlinked name={user.name} securityUrl={securityUrl()} />);
	return { to: user.email, subject: "Tài khoản Google vừa được hủy liên kết khỏi TOX", html, text };
}

const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Định dạng kiểu "14:05 ngày 03/12/2026" theo giờ Việt Nam (không phụ thuộc múi giờ máy chủ). */
export function formatVietnamTime(at: Date): string {
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: VIETNAM_TIME_ZONE,
		hour: "2-digit",
		minute: "2-digit",
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		hourCycle: "h23",
	}).formatToParts(at);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
	return `${get("hour")}:${get("minute")} ngày ${get("day")}/${get("month")}/${get("year")}`;
}

export async function passkeyAddedMessage(
	user: MailUser,
	passkeyName: string,
	{ at, ipAddress }: { at: Date; ipAddress?: string | null },
): Promise<MailMessage> {
	const { html, text } = await renderMail(
		<PasskeyAdded
			name={user.name}
			passkeyName={passkeyName}
			securityUrl={securityUrl()}
			time={formatVietnamTime(at)}
			ipAddress={ipAddress}
		/>,
	);
	return { to: user.email, subject: "Tài khoản TOX vừa được thêm passkey", html, text };
}

export async function passkeyRemovedMessage(user: MailUser, passkeyName: string): Promise<MailMessage> {
	const { html, text } = await renderMail(
		<PasskeyRemoved name={user.name} passkeyName={passkeyName} securityUrl={securityUrl()} />,
	);
	return { to: user.email, subject: "Một passkey đã bị xóa khỏi tài khoản TOX", html, text };
}
