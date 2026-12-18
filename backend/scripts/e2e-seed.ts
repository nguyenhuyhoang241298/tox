// Seed cho E2E (web/e2e): tạo lại user e2e@tox.test đã xác minh email, có mật khẩu, chưa có passkey, và đề mẫu
// 200 câu đã xuất bản "Đề mẫu E2E" cho phòng thi (ROOM-03).
// Chạy sau `pnpm db:migrate`: `E2E_SEED=1 pnpm e2e:seed` (xem e2eSeedGuard.ts), cần các biến môi trường như backend (backend/.env hoặc env
// của job CI) vì import db và envConfig. Chạy bao nhiêu lần cũng được:
// mỗi lần xóa user cũ (kèm session, account, passkey nhờ ON DELETE CASCADE) rồi tạo lại.
// Mật khẩu lấy từ E2E_PASSWORD (mặc định như web/e2e/helpers.ts); hash bằng hashPassword nên không qua kiểm tra
// chính sách mật khẩu.

// Kiểm tra trước khi import db/envConfig (import động bên dưới), sau khi nạp backend/.env như backend.
import "dotenv/config";
import { e2eSeedRefusal } from "./e2eSeedGuard";

const E2E_EMAIL = "e2e@tox.test";
const E2E_NAME = "E2E";
const password = process.env.E2E_PASSWORD || "mat khau e2e rat dai 2026";

async function main() {
	const { eq } = await import("drizzle-orm");
	const { hashPassword } = await import("@/api/auth/password");
	const { closeDatabase, db } = await import("@/db");
	const { account, user } = await import("@/db/schema");
	try {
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
		const [e2eUser] = await db.select({ id: user.id }).from(user).where(eq(user.email, E2E_EMAIL));
		if (!e2eUser) throw new Error("Không thấy user E2E vừa tạo");
		const { SAMPLE_EXAM_TITLE, seedSampleExam } = await import("@/api/exams/seedSampleExam");
		await seedSampleExam(e2eUser.id);
		console.log(`[e2e-seed] Đã tạo và xuất bản "${SAMPLE_EXAM_TITLE}"`);
	} finally {
		await closeDatabase();
	}
}

const refusal = e2eSeedRefusal(process.env);
if (refusal) {
	console.error(`[e2e-seed] ${refusal}`);
	process.exitCode = 1;
} else {
	main().catch((error) => {
		console.error("[e2e-seed] Lỗi:", error);
		process.exitCode = 1;
	});
}
