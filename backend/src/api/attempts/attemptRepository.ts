// Truy cập DB cho lượt làm bài (ROOM-03). Không chứa quy tắc nghiệp vụ: hạn giờ, quyền, kiểm tra câu ở attemptService.
import { and, desc, eq, sql } from "drizzle-orm";
import type { AnswerInput } from "@/api/attempts/attemptModel";
import { db } from "@/db";
import { attempt, attemptAnswer } from "@/db/schema";

export type AttemptRow = typeof attempt.$inferSelect;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Exec = typeof db | Tx;

export type NewAttempt = Pick<
	typeof attempt.$inferInsert,
	"userId" | "examId" | "examVersionId" | "mode" | "section" | "startedAt" | "sectionStartedAt" | "deadlineAt"
>;

export const attemptRepository = {
	transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
		return db.transaction(fn);
	},

	async findInProgress(userId: string, examId: string, exec: Exec = db): Promise<AttemptRow | undefined> {
		const [row] = await exec
			.select()
			.from(attempt)
			.where(and(eq(attempt.userId, userId), eq(attempt.examId, examId), eq(attempt.status, "in_progress")));
		return row;
	},

	/** Tạo lượt; đã có lượt dở cùng đề (index một lượt dở) thì không tạo, trả undefined. */
	async createIfNoneInProgress(values: NewAttempt): Promise<AttemptRow | undefined> {
		const [row] = await db.insert(attempt).values(values).onConflictDoNothing().returning();
		return row;
	},

	/** Lượt của đúng người này; của người khác coi như không có. */
	async findOwned(id: string, userId: string, exec: Exec = db): Promise<AttemptRow | undefined> {
		const [row] = await exec
			.select()
			.from(attempt)
			.where(and(eq(attempt.id, id), eq(attempt.userId, userId)));
		return row;
	},

	async lockOwned(tx: Tx, id: string, userId: string): Promise<AttemptRow | undefined> {
		const [row] = await tx
			.select()
			.from(attempt)
			.where(and(eq(attempt.id, id), eq(attempt.userId, userId)))
			.for("update");
		return row;
	},

	async answersOf(attemptId: string, exec: Exec = db) {
		return exec
			.select({
				questionId: attemptAnswer.questionId,
				choice: attemptAnswer.choice,
				isMarked: attemptAnswer.isMarked,
				timeSpentMs: attemptAnswer.timeSpentMs,
				changeCount: attemptAnswer.changeCount,
			})
			.from(attemptAnswer)
			.where(eq(attemptAnswer.attemptId, attemptId));
	},

	/** Ghi đè đáp án theo câu: gửi lại cùng nội dung không đổi gì (idempotent). */
	async upsertAnswers(tx: Tx, attemptId: string, answers: AnswerInput[]) {
		await tx
			.insert(attemptAnswer)
			.values(answers.map((a) => ({ attemptId, ...a })))
			.onConflictDoUpdate({
				target: [attemptAnswer.attemptId, attemptAnswer.questionId],
				set: {
					choice: sql`excluded.choice`,
					isMarked: sql`excluded.is_marked`,
					timeSpentMs: sql`excluded.time_spent_ms`,
					changeCount: sql`excluded.change_count`,
					updatedAt: sql`now()`,
				},
			});
	},

	async markSubmitted(
		tx: Tx,
		id: string,
		values: Pick<
			AttemptRow,
			| "submittedAt"
			| "submitReason"
			| "listeningCorrect"
			| "readingCorrect"
			| "listeningScore"
			| "readingScore"
			| "totalScore"
			| "scoreTableVersion"
		>,
	): Promise<AttemptRow> {
		const [row] = await tx
			.update(attempt)
			.set({ ...values, status: "submitted" })
			.where(eq(attempt.id, id))
			.returning();
		if (!row) throw new Error("Không cập nhật được lượt làm bài");
		return row;
	},

	/** Lượt đã nộp của người này, nộp gần nhất trước. */
	async listSubmitted(userId: string): Promise<AttemptRow[]> {
		return db
			.select()
			.from(attempt)
			.where(and(eq(attempt.userId, userId), eq(attempt.status, "submitted")))
			.orderBy(desc(attempt.submittedAt));
	},

	/** Mọi lượt của người này, mới nhất trước (cho kho đề: lượt dở và điểm gần nhất). */
	async listByUser(userId: string): Promise<AttemptRow[]> {
		return db.select().from(attempt).where(eq(attempt.userId, userId)).orderBy(desc(attempt.startedAt));
	},
};
