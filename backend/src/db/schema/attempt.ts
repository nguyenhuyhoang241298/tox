// Lượt làm bài của học viên (ROOM-03, thiết kế phòng thi mục 5). Lượt trỏ vào bản chụp đề (exam_version) nên sửa
// hay xóa đề sau đó không đổi bài đã làm. Cột điểm điền khi nộp (ROOM-04).
import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	index,
	integer,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { exam, examVersion } from "./exam";

export const attempt = pgTable(
	"attempt",
	{
		id: uuid("id").default(sql`pg_catalog.gen_random_uuid()`).primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Để chặn hai lượt dở cùng đề; null khi đề đã bị xóa. */
		examId: uuid("exam_id").references(() => exam.id, { onDelete: "set null" }),
		examVersionId: uuid("exam_version_id")
			.notNull()
			.references(() => examVersion.id, { onDelete: "restrict" }),
		mode: text("mode").notNull(),
		status: text("status").default("in_progress").notNull(),
		section: text("section").notNull(),
		startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
		sectionStartedAt: timestamp("section_started_at", { withTimezone: true }).defaultNow().notNull(),
		deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
		submittedAt: timestamp("submitted_at", { withTimezone: true }),
		submitReason: text("submit_reason"),
		listeningCorrect: integer("listening_correct"),
		readingCorrect: integer("reading_correct"),
		listeningScore: integer("listening_score"),
		readingScore: integer("reading_score"),
		totalScore: integer("total_score"),
		scoreTableVersion: integer("score_table_version"),
	},
	(table) => [
		check("attempt_mode_check", sql`${table.mode} in ('full', 'reading')`),
		check("attempt_status_check", sql`${table.status} in ('in_progress', 'submitted')`),
		check("attempt_section_check", sql`${table.section} in ('listening', 'reading')`),
		check(
			"attempt_submit_reason_check",
			sql`${table.submitReason} is null or ${table.submitReason} in ('user', 'timeout')`,
		),
		// Mỗi người một lượt dở cho mỗi đề.
		uniqueIndex("attempt_one_in_progress_idx")
			.on(table.userId, table.examId)
			.where(sql`${table.status} = 'in_progress'`),
		index("attempt_user_id_idx").on(table.userId),
	],
);

export const attemptAnswer = pgTable(
	"attempt_answer",
	{
		attemptId: uuid("attempt_id")
			.notNull()
			.references(() => attempt.id, { onDelete: "cascade" }),
		/** Id câu trong bản chụp, không khóa ngoại vào question (câu có thể bị xóa sau). */
		questionId: uuid("question_id").notNull(),
		/** A–D; null là bỏ trống. */
		choice: text("choice"),
		isMarked: boolean("is_marked").default(false).notNull(),
		changeCount: integer("change_count").default(0).notNull(),
		timeSpentMs: integer("time_spent_ms").default(0).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => /* @__PURE__ */ new Date())
			.notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.attemptId, table.questionId] }),
		check("attempt_answer_choice_check", sql`${table.choice} is null or ${table.choice} in ('A', 'B', 'C', 'D')`),
	],
);
