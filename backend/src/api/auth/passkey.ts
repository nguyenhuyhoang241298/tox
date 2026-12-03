import type { PasskeyOptions } from "@better-auth/passkey";
import type { BetterAuthPlugin } from "better-auth";

/**
 * Cấu hình plugin `passkey`. `origin` và `rpID` lấy từ cấu hình, không từ request.
 * `residentKey: "required"`: passkey phải là discoverable credential vì đăng nhập không nhập email.
 */
export function passkeyOptions(e: { PASSKEY_RP_ID: string; CORS_ORIGIN: string }): PasskeyOptions {
	return {
		rpID: e.PASSKEY_RP_ID,
		rpName: "TOX",
		origin: e.CORS_ORIGIN,
		authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
	};
}

/**
 * Plugin nhỏ khai báo thêm trường `lastUsedAt` cho model `passkey` của plugin gốc (plugin gốc không có trường này),
 * để Better Auth trả trường này trong `/passkey/list-user-passkeys`. Việc ghi giá trị nằm ở after hook (hooks.ts).
 */
export function passkeyUsage() {
	return {
		id: "passkey-usage",
		schema: {
			passkey: {
				fields: {
					lastUsedAt: { type: "date", required: false },
				},
			},
		},
	} satisfies BetterAuthPlugin;
}

/** Độ dài tối đa của tên passkey (sau khi trim). */
const MAX_PASSKEY_NAME_LENGTH = 50;
// Ký tự điều khiển (gồm xuống dòng, tab): không cho vào tên vì tên được chèn vào email
const CONTROL_CHAR = /\p{Cc}/u;

/** Tên passkey hợp lệ: chuỗi, sau khi trim dài 1–50 ký tự, không có ký tự điều khiển. Lưu bản đã trim. */
export function isValidPasskeyName(name: unknown): name is string {
	if (typeof name !== "string") return false;
	const trimmed = name.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_PASSKEY_NAME_LENGTH && !CONTROL_CHAR.test(trimmed);
}
