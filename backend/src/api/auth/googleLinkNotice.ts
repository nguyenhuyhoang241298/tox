import { getOAuthState } from "better-auth/api";
import { eq } from "drizzle-orm";
import { googleLinkedMessage } from "@/api/auth/emails";
import { sendInBackground } from "@/common/mailer";
import { db } from "@/db";
import { user } from "@/db/schema";

/**
 * Gửi thư "đã liên kết Google" khi người dùng tự liên kết trong trang Bảo mật (AUTH-33). Gắn vào
 * `databaseHooks.account.create.after`: chỉ luồng `linkSocial` có `state.link`, nên đăng ký mới bằng Google và tự gộp
 * lúc đăng nhập (AUTH-32) không gửi. Ngoài luồng OAuth `getOAuthState` có thể ném lỗi: coi như không phải liên kết.
 */
export async function notifyManualGoogleLink(account: { providerId: string; userId: string }): Promise<void> {
	if (account.providerId !== "google") return;
	let state: { link?: unknown } | null;
	try {
		state = (await getOAuthState()) as { link?: unknown } | null;
	} catch {
		return;
	}
	if (!state?.link) return;
	const [owner] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, account.userId));
	if (owner) sendInBackground(googleLinkedMessage(owner));
}
