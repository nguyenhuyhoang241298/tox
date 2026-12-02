import type { CloudflareTurnstileOptions } from "better-auth/plugins/captcha";

/** Header chứa token Turnstile mà web gửi kèm (plugin `captcha` của Better Auth đọc header này). */
export const CAPTCHA_HEADER = "x-captcha-response";

/**
 * Cấu hình plugin `captcha` cho Cloudflare Turnstile. Dùng endpoint mặc định của plugin:
 * `/sign-up/email`, `/sign-in/email`, `/request-password-reset`.
 * Chỉ production kiểm tra hostname của token (key test của Cloudflare không trả hostname của TOX).
 */
export function captchaOptions(e: {
	TURNSTILE_SECRET_KEY: string;
	CORS_ORIGIN: string;
	isProduction: boolean;
}): CloudflareTurnstileOptions {
	return {
		provider: "cloudflare-turnstile",
		secretKey: e.TURNSTILE_SECRET_KEY,
		...(e.isProduction && { allowedHostnames: [new URL(e.CORS_ORIGIN).hostname] }),
	};
}
