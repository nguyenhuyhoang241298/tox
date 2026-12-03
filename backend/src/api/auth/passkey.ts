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
