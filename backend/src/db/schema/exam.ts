// Bảng đề thi (EXAM-04, thiết kế mục 5). Phần riêng của từng Part nằm ở question_group.content (JSONB, kiểm tra
// bằng api/exams/examContentModel.ts). Số câu 1–200 không lưu: tính từ Part → exam_item.position → question.position.
import { sql } from "drizzle-orm";
import {
	check,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	unique,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => /* @__PURE__ */ new Date())
		.notNull(),
};

export const exam = pgTable(
	"exam",
	{
		id: uuid("id").default(sql`pg_catalog.gen_random_uuid()`).primaryKey(),
		title: text("title").notNull(),
		description: text("description"),
		status: text("status").default("draft").notNull(),
		createdBy: uuid("created_by").references(() => user.id, { onDelete: "set null" }),
		...timestamps,
		publishedAt: timestamp("published_at", { withTimezone: true }),
	},
	(table) => [check("exam_status_check", sql`${table.status} in ('draft', 'review', 'published')`)],
);

export const questionGroup = pgTable(
	"question_group",
	{
		id: uuid("id").default(sql`pg_catalog.gen_random_uuid()`).primaryKey(),
		part: smallint("part").notNull(),
		setType: text("set_type").notNull(),
		content: jsonb("content").$type<Record<string, unknown>>().default({}).notNull(),
		createdBy: uuid("created_by").references(() => user.id, { onDelete: "set null" }),
		...timestamps,
	},
	(table) => [check("question_group_part_check", sql`${table.part} between 1 and 7`)],
);

/** Nhóm thuộc đề nào, ở vị trí nào (bảng nối: sau này dùng lại một nhóm cho nhiều đề). */
export const examItem = pgTable(
	"exam_item",
	{
		examId: uuid("exam_id")
			.notNull()
			.references(() => exam.id, { onDelete: "cascade" }),
		groupId: uuid("group_id")
			.notNull()
			.references(() => questionGroup.id, { onDelete: "cascade" }),
		position: integer("position").notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.examId, table.groupId] }),
		index("exam_item_group_id_idx").on(table.groupId),
	],
);

export const question = pgTable(
	"question",
	{
		id: uuid("id").default(sql`pg_catalog.gen_random_uuid()`).primaryKey(),
		groupId: uuid("group_id")
			.notNull()
			.references(() => questionGroup.id, { onDelete: "cascade" }),
		position: integer("position").notNull(),
		stem: text("stem").default("").notNull(),
		options: jsonb("options").$type<Record<string, string>>().notNull(),
		answer: text("answer").notNull(),
		difficulty: text("difficulty"),
		skillTag: text("skill_tag"),
		explanationVi: text("explanation_vi"),
		extras: jsonb("extras").$type<Record<string, unknown>>(),
		...timestamps,
	},
	(table) => [
		index("question_group_id_idx").on(table.groupId),
		check(
			"question_difficulty_check",
			sql`${table.difficulty} is null or ${table.difficulty} in ('easy', 'medium', 'hard')`,
		),
	],
);

/**
 * Bản chụp đề lúc xuất bản (ROOM-02). Lượt làm bài trỏ vào bản chụp nên sửa đề sau đó không đổi kết quả cũ.
 * Xóa đề không xóa lịch sử: `exam_id` thành null, tiêu đề vẫn còn trên bản chụp.
 */
export const examVersion = pgTable(
	"exam_version",
	{
		id: uuid("id").default(sql`pg_catalog.gen_random_uuid()`).primaryKey(),
		examId: uuid("exam_id").references(() => exam.id, { onDelete: "set null" }),
		title: text("title").notNull(),
		version: integer("version").notNull(),
		/** ExamSnapshot (api/exams/snapshot.ts), có cả đáp án: chỉ server đọc. */
		snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
		questionCount: integer("question_count").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [unique("exam_version_exam_id_version_unique").on(table.examId, table.version)],
);
