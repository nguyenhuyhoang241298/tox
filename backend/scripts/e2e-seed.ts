// Seed cho E2E (web/e2e): tạo lại user e2e@tox.test đã xác minh email, có mật khẩu, chưa có passkey.
// Chạy sau `pnpm db:migrate`: `pnpm e2e:seed`, cần các biến môi trường như backend (backend/.env hoặc env
// của job CI) vì import db và envConfig. Chạy bao nhiêu lần cũng được:
// mỗi lần xóa user cũ (kèm session, account, passkey nhờ ON DELETE CASCADE) rồi tạo lại.
// Mật khẩu lấy từ E2E_PASSWORD (mặc định như web/e2e/helpers.ts); hash bằng hashPassword nên không qua kiểm tra
// chính sách mật khẩu.

import { eq } from "drizzle-orm";
import { hashPassword } from "@/api/auth/password";
import { closeDatabase, db } from "@/db";
import { account, user } from "@/db/schema";

const E2E_EMAIL = "e2e@tox.test";
const E2E_NAME = "E2E";
const password = process.env.E2E_PASSWORD || "mat khau e2e rat dai 2026";

async function main() {
	const passwordHash = await hashPassword(password);
	await db.transaction(async (tx) => {
		await tx.delete(user).where(eq(user.email, E2E_EMAIL));
		const [created] = await tx
			.insert(user)
			.values({ name: E2E_NAME, email: E2E_EMAIL, emailVerified: true })
			.returning({ id: user.id });
		if (!created) throw new Error("Không tạo được user E2E");
		// Tài khoản mật khẩu của Better Auth: providerId "credential", accountId là id của user
		await tx.insert(account).values({
			userId: created.id,
			accountId: created.id,
			providerId: "credential",
			password: passwordHash,
		});
	});
	console.log(`[e2e-seed] Đã tạo ${E2E_EMAIL}`);
}

main()
	.catch((error) => {
		console.error("[e2e-seed] Lỗi:", error);
		process.exitCode = 1;
	})
	.finally(() => closeDatabase());
