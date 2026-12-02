import type { ValidateUserInfoAction, ValidateUserInfoResult, ValidateUserInfoSource } from "better-auth";
import { getOAuthState } from "better-auth/api";

// Quy tắc tạo/gộp tài khoản khi đăng nhập Google (AUTH-32, docs/architecture/auth.md mục 4.3).
// Không dùng `trustedProviders`: Better Auth sẽ bỏ qua `email_verified` khi tự gộp. Quy tắc ở đây chặn thêm.

export type GateInput = {
	email: string;
	action: ValidateUserInfoAction;
	method: string;
	providerId?: string;
	/** Payload ID token của Google (chưa map). */
	profile?: Record<string, unknown>;
	/** Liên kết thủ công từ trang Bảo mật (`linkSocial`), không phải tự gộp khi đăng nhập. */
	manualLink: boolean;
};

const isVerified = (profile?: Record<string, unknown>) => profile?.email_verified === true;

/**
 * Google chỉ là bên quản lý hộp thư với `@gmail.com` và tài khoản Workspace (`hd`); email khác có thể đã
 * đổi chủ nên `email_verified` không đủ để tự gộp.
 */
const isGoogleManaged = (email: string, profile?: Record<string, unknown>) =>
	email.toLowerCase().endsWith("@gmail.com") || (typeof profile?.hd === "string" && profile.hd.length > 0);

export function googleUserInfoGate(input: GateInput): ValidateUserInfoResult | undefined {
	if (input.method !== "oauth" || input.providerId !== "google") return undefined;

	if (input.action === "create-user" && !isVerified(input.profile)) {
		return { error: "google_email_not_verified", errorDescription: "Google email is not verified" };
	}

	if (input.action === "link-account" && !input.manualLink) {
		if (!isVerified(input.profile) || !isGoogleManaged(input.email, input.profile)) {
			return { error: "account_not_linked", errorDescription: "Account not linked" };
		}
	}

	return undefined;
}

/** Gắn vào `user.validateUserInfo` của Better Auth. */
export async function validateUserInfo(data: {
	user: { email?: string | null };
	source: ValidateUserInfoSource;
}): Promise<ValidateUserInfoResult | undefined> {
	const { source } = data;
	const state = source.method === "oauth" && source.action === "link-account" ? await getOAuthState() : null;
	return googleUserInfoGate({
		email: data.user.email ?? "",
		action: source.action,
		method: source.method,
		providerId: source.oauth?.providerId,
		profile: source.oauth?.profile,
		manualLink: Boolean(state?.link),
	});
}
