import type { BetterAuthOptions } from "better-auth";
import { getOAuthState } from "better-auth/api";

/**
 * Đăng nhập bằng Google (AUTH-31) và quy tắc tự liên kết tài khoản (AUTH-32).
 * Xem docs/architecture/auth.md mục 4.3 và docs/superpowers/specs/2026-12-02-dang-nhap-google-design.md.
 */

export const GOOGLE_PROVIDER_ID = "google";

/** Mã lỗi khi Google chưa xác minh email của người đăng ký mới (web hiện câu riêng). */
export const GOOGLE_EMAIL_NOT_VERIFIED = "google_email_not_verified";
/** Cùng mã Better Auth dùng khi tự chặn liên kết, để web chỉ cần một câu cho mọi trường hợp không tự liên kết. */
export const ACCOUNT_NOT_LINKED = "account_not_linked";

const MAX_NAME_LENGTH = 100;
// Ký tự điều khiển (gồm xuống dòng, tab): tên được chèn vào email, như kiểm tra tên khi đăng ký (isValidName)
const CONTROL_CHARS = /\p{Cc}/gu;

type ValidateUserInfo = NonNullable<NonNullable<BetterAuthOptions["user"]>["validateUserInfo"]>;
type ValidateUserInfoData = Parameters<ValidateUserInfo>[0];

/** Claims của ID token Google mà TOX dùng. */
export interface GoogleProfile {
	email?: unknown;
	email_verified?: unknown;
	hd?: unknown;
	name?: unknown;
}

/**
 * Tên lấy từ Google, đưa về cùng giới hạn như tên đăng ký: bỏ ký tự điều khiển, trim, tối đa 100 ký tự.
 * Rỗng thì dùng phần trước "@" của email.
 */
export function normalizeGoogleName(name: unknown, email: unknown): string {
	const cleaned = typeof name === "string" ? name.replace(CONTROL_CHARS, "").trim() : "";
	const fallback = typeof email === "string" ? (email.split("@")[0] ?? "") : "";
	return Array.from(cleaned || fallback)
		.slice(0, MAX_NAME_LENGTH)
		.join("")
		.trim();
}

/**
 * Được tự liên kết Google vào tài khoản TOX cùng email (phương án chặt, AUTH-01): Google xác minh email **và** email do
 * Google quản lý hộp thư (đuôi `@gmail.com`) hoặc tài khoản thuộc Google Workspace (`hd`). Điều kiện "email TOX đã xác
 * minh" do Better Auth kiểm (`requireLocalEmailVerified`).
 */
export function canAutoLinkGoogle(profile: GoogleProfile): boolean {
	if (profile.email_verified !== true) return false;
	const email = typeof profile.email === "string" ? profile.email.toLowerCase() : "";
	if (email.endsWith("@gmail.com")) return true;
	return typeof profile.hd === "string" && profile.hd.length > 0;
}

/** Cấu hình `socialProviders`: chỉ bật Google khi có đủ client ID và secret (production luôn có, xem envConfig). */
export function googleSocialProviders(e: {
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
}): NonNullable<BetterAuthOptions["socialProviders"]> {
	if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET) return {};
	return {
		google: {
			clientId: e.GOOGLE_CLIENT_ID,
			clientSecret: e.GOOGLE_CLIENT_SECRET,
			// Luôn cho chọn tài khoản: máy dùng chung (lớp học) không tự vào nhầm tài khoản Google đang mở
			prompt: "select_account",
			mapProfileToUser: (profile) => ({ name: normalizeGoogleName(profile.name, profile.email) }),
		},
	};
}

/**
 * Gắn vào `user.validateUserInfo`. Chỉ xét người dùng đến từ Google:
 * - tạo tài khoản mới mà Google chưa xác minh email: từ chối (chưa xác minh thì không vào được TOX);
 * - tự liên kết vào tài khoản có sẵn mà không thỏa `canAutoLinkGoogle`: từ chối.
 * Liên kết thủ công khi đã đăng nhập (có `link` trong OAuth state, AUTH-33) không áp quy tắc gmail/hd: người dùng đã
 * chứng minh sở hữu tài khoản TOX; Better Auth vẫn kiểm `email_verified` và email trùng.
 * Lỗi trả về được Better Auth chuyển thành redirect `errorCallbackURL?error=<mã>`.
 */
export async function validateGoogleUserInfo({ source }: ValidateUserInfoData) {
	if (source.method !== "oauth" || source.oauth?.providerId !== GOOGLE_PROVIDER_ID) return;
	const profile = (source.oauth.profile ?? {}) as GoogleProfile;
	if (source.action === "create-user" && profile.email_verified !== true) {
		return { error: GOOGLE_EMAIL_NOT_VERIFIED, errorDescription: "Google has not verified this email" };
	}
	if (source.action === "link-account" && !canAutoLinkGoogle(profile)) {
		const state = await getOAuthState();
		if (state?.link) return;
		return { error: ACCOUNT_NOT_LINKED, errorDescription: "Account not linked" };
	}
}

type AccountRow = Record<string, unknown> & { providerId?: unknown };

/**
 * `databaseHooks.account.create/update.before`: không lưu token của Google. TOX không gọi API Google, nên giữ token
 * chỉ làm tăng thiệt hại khi lộ DB (mục 4.4).
 */
export async function stripGoogleTokens<T extends AccountRow>(data: T) {
	if (data.providerId !== GOOGLE_PROVIDER_ID) return { data };
	return { data: { ...data, accessToken: null, refreshToken: null, idToken: null } };
}
