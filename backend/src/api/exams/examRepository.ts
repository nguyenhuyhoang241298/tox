// Truy cập DB cho đề thi (EXAM-04). Không chứa quy tắc nghiệp vụ: quyền, trạng thái, kiểm tra nằm ở examService.
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { PartNumber, SetType } from "@/api/exams/blueprint";
import type { GroupForValidation, QuestionInput } from "@/api/exams/examContentModel";
import type { ExamStatus, QuestionBody } from "@/api/exams/examModel";
import { type ExamSnapshot, snapshotQuestionCount } from "@/api/exams/snapshot";
import { db } from "@/db";
import { exam, examItem, examVersion, question, questionGroup } from "@/db/schema";

export type ExamRow = typeof exam.$inferSelect;
export type ExamVersionRow = Omit<typeof examVersion.$inferSelect, "snapshot"> & { snapshot: ExamSnapshot };
export type ExamWithGroups = ExamRow & { groups: GroupForValidation[] };
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Chạy câu lệnh bằng kết nối chung hoặc trong transaction đang mở. */
type Exec = typeof db | Tx;

export type NewGroup = {
	part: PartNumber;
	setType: SetType;
	content: Record<string, unknown>;
	questions: QuestionBody[];
};

function questionRows(groupId: string, questions: QuestionBody[]) {
	return questions.map((q, position) => ({ groupId, position, ...q }));
}

// Các hàm ghi nhóm/trạng thái nhận `tx`: examService mở transaction, khóa dòng đề (lockById) rồi mới kiểm tra
// trạng thái và ghi, để hai thao tác cùng lúc trên một đề chạy lần lượt (không trùng position, không sửa đề đã
// chuyển sang chờ duyệt).
export const examRepository = {
	transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
		return db.transaction(fn);
	},

	/** Đọc và khóa dòng đề tới hết transaction (SELECT … FOR UPDATE). */
	async lockById(tx: Tx, id: string): Promise<ExamRow | undefined> {
		const [row] = await tx.select().from(exam).where(eq(exam.id, id)).for("update");
		return row;
	},

	async list() {
		const counts = db
			.select({ examId: examItem.examId, questionCount: count(question.id).as("question_count") })
			.from(examItem)
			.innerJoin(question, eq(question.groupId, examItem.groupId))
			.groupBy(examItem.examId)
			.as("counts");
		return db
			.select({
				id: exam.id,
				title: exam.title,
				status: exam.status,
				updatedAt: exam.updatedAt,
				questionCount: sql<number>`coalesce(${counts.questionCount}, 0)::int`,
			})
			.from(exam)
			.leftJoin(counts, eq(counts.examId, exam.id))
			.orderBy(sql`${exam.updatedAt} desc`);
	},

	async create(input: { title: string; description: string | null; createdBy: string }) {
		const [row] = await db.insert(exam).values(input).returning();
		if (!row) throw new Error("Không tạo được đề");
		return row;
	},

	/** Id các đề đang xuất bản, mới xuất bản trước. */
	async listPublishedIds(): Promise<string[]> {
		const rows = await db
			.select({ id: exam.id })
			.from(exam)
			.where(eq(exam.status, "published"))
			.orderBy(sql`${exam.publishedAt} desc nulls last`, asc(exam.id));
		return rows.map((r) => r.id);
	},

	async findById(id: string, exec: Exec = db): Promise<ExamRow | undefined> {
		const [row] = await exec.select().from(exam).where(eq(exam.id, id));
		return row;
	},

	/** Đề kèm nhóm (theo position) và câu hỏi (theo position). */
	async findWithGroups(id: string, exec: Exec = db): Promise<ExamWithGroups | undefined> {
		const row = await this.findById(id, exec);
		if (!row) return undefined;
		const items = await exec
			.select({
				id: questionGroup.id,
				part: questionGroup.part,
				setType: questionGroup.setType,
				content: questionGroup.content,
				position: examItem.position,
			})
			.from(examItem)
			.innerJoin(questionGroup, eq(questionGroup.id, examItem.groupId))
			.where(eq(examItem.examId, id))
			.orderBy(asc(questionGroup.part), asc(examItem.position));
		const groupIds = items.map((i) => i.id);
		const questions =
			groupIds.length === 0
				? []
				: await exec
						.select()
						.from(question)
						.where(inArray(question.groupId, groupIds))
						.orderBy(asc(question.groupId), asc(question.position));
		const groups = items.map(
			(item): GroupForValidation => ({
				id: item.id,
				part: item.part as PartNumber,
				setType: item.setType as SetType,
				position: item.position,
				content: item.content,
				questions: questions
					.filter((q) => q.groupId === item.id)
					.map(
						(q): QuestionInput => ({
							id: q.id,
							position: q.position,
							stem: q.stem,
							options: q.options,
							answer: q.answer,
							difficulty: q.difficulty as QuestionInput["difficulty"],
							skillTag: q.skillTag,
							explanationVi: q.explanationVi,
							extras: q.extras as QuestionInput["extras"],
						}),
					),
			}),
		);
		return { ...row, groups };
	},

	async update(tx: Tx, id: string, values: Partial<Pick<ExamRow, "title" | "description">>) {
		await tx
			.update(exam)
			.set({ ...values, updatedAt: new Date() })
			.where(eq(exam.id, id));
	},

	/** Ghi lại thời điểm sửa đề khi nhóm/câu thay đổi. */
	async touch(tx: Tx, id: string) {
		await tx.update(exam).set({ updatedAt: new Date() }).where(eq(exam.id, id));
	},

	/** Xóa đề và các nhóm chỉ thuộc đề này. */
	async delete(id: string) {
		await db.transaction(async (tx) => {
			const groupIds = (await tx.select({ id: examItem.groupId }).from(examItem).where(eq(examItem.examId, id))).map(
				(r) => r.id,
			);
			await tx.delete(exam).where(eq(exam.id, id));
			await deleteOrphanGroups(tx, groupIds);
		});
	},

	async groupInExam(examId: string, groupId: string, exec: Exec = db) {
		const [row] = await exec
			.select({ part: questionGroup.part, position: examItem.position })
			.from(examItem)
			.innerJoin(questionGroup, eq(questionGroup.id, examItem.groupId))
			.where(and(eq(examItem.examId, examId), eq(examItem.groupId, groupId)));
		return row ? { part: row.part as PartNumber, position: row.position } : undefined;
	},

	/** Thêm nhóm vào cuối đề (thứ tự hiển thị theo Part rồi position, nên cuối đề = cuối Part). */
	async addGroup(tx: Tx, examId: string, group: NewGroup, createdBy: string): Promise<string> {
		{
			const [created] = await tx
				.insert(questionGroup)
				.values({ part: group.part, setType: group.setType, content: group.content, createdBy })
				.returning({ id: questionGroup.id });
			if (!created) throw new Error("Không tạo được nhóm");
			const [max] = await tx
				.select({ max: sql<number | null>`max(${examItem.position})` })
				.from(examItem)
				.where(eq(examItem.examId, examId));
			await tx.insert(examItem).values({ examId, groupId: created.id, position: (max?.max ?? -1) + 1 });
			await tx.insert(question).values(questionRows(created.id, group.questions));
			await this.touch(tx, examId);
			return created.id;
		}
	},

	/** Thay toàn bộ nội dung và câu hỏi của nhóm (giữ id nhóm và vị trí). */
	async replaceGroup(tx: Tx, examId: string, groupId: string, group: NewGroup) {
		await tx
			.update(questionGroup)
			.set({ part: group.part, setType: group.setType, content: group.content })
			.where(eq(questionGroup.id, groupId));
		await tx.delete(question).where(eq(question.groupId, groupId));
		await tx.insert(question).values(questionRows(groupId, group.questions));
		await this.touch(tx, examId);
	},

	async removeGroup(tx: Tx, examId: string, groupId: string) {
		await tx.delete(examItem).where(and(eq(examItem.examId, examId), eq(examItem.groupId, groupId)));
		await deleteOrphanGroups(tx, [groupId]);
		await this.touch(tx, examId);
	},

	/** Đổi chỗ với nhóm liền trước/sau trong cùng Part. Trả false nếu đã ở đầu/cuối. */
	async moveGroup(tx: Tx, examId: string, groupId: string, direction: "up" | "down"): Promise<boolean> {
		{
			const siblings = await tx
				.select({ groupId: examItem.groupId, position: examItem.position, part: questionGroup.part })
				.from(examItem)
				.innerJoin(questionGroup, eq(questionGroup.id, examItem.groupId))
				.where(eq(examItem.examId, examId))
				.orderBy(asc(examItem.position));
			const current = siblings.find((s) => s.groupId === groupId);
			if (!current) return false;
			const samePart = siblings.filter((s) => s.part === current.part);
			const index = samePart.indexOf(current);
			const other = samePart[direction === "up" ? index - 1 : index + 1];
			if (!other) return false;
			await tx
				.update(examItem)
				.set({ position: other.position })
				.where(and(eq(examItem.examId, examId), eq(examItem.groupId, current.groupId)));
			await tx
				.update(examItem)
				.set({ position: current.position })
				.where(and(eq(examItem.examId, examId), eq(examItem.groupId, other.groupId)));
			await this.touch(tx, examId);
			return true;
		}
	},

	/** Ghi bản chụp mới (version = bản lớn nhất + 1). Gọi trong transaction đã khóa dòng đề. */
	async createVersion(tx: Tx, examId: string, snapshot: ExamSnapshot): Promise<ExamVersionRow> {
		const [max] = await tx
			.select({ max: sql<number | null>`max(${examVersion.version})` })
			.from(examVersion)
			.where(eq(examVersion.examId, examId));
		const [row] = await tx
			.insert(examVersion)
			.values({
				examId,
				title: snapshot.title,
				version: (max?.max ?? 0) + 1,
				snapshot,
				questionCount: snapshotQuestionCount(snapshot),
			})
			.returning();
		if (!row) throw new Error("Không ghi được bản chụp đề");
		return row as ExamVersionRow;
	},

	async latestVersion(examId: string, exec: Exec = db): Promise<ExamVersionRow | undefined> {
		const [row] = await exec
			.select()
			.from(examVersion)
			.where(eq(examVersion.examId, examId))
			.orderBy(desc(examVersion.version))
			.limit(1);
		return row as ExamVersionRow | undefined;
	},

	async findVersion(id: string, exec: Exec = db): Promise<ExamVersionRow | undefined> {
		const [row] = await exec.select().from(examVersion).where(eq(examVersion.id, id));
		return row as ExamVersionRow | undefined;
	},

	async setStatus(tx: Tx, id: string, status: ExamStatus) {
		await tx
			.update(exam)
			.set({ status, publishedAt: status === "published" ? new Date() : null, updatedAt: new Date() })
			.where(eq(exam.id, id));
	},
};

/** Xóa các nhóm không còn thuộc đề nào (câu hỏi xóa theo cascade). */
async function deleteOrphanGroups(tx: Tx, groupIds: string[]) {
	if (groupIds.length === 0) return;
	await tx
		.delete(questionGroup)
		.where(
			and(
				inArray(questionGroup.id, groupIds),
				sql`not exists (select 1 from ${examItem} where ${examItem.groupId} = ${questionGroup.id})`,
			),
		);
}
