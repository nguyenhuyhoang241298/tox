// Schema request/response của API quản trị đề (EXAM-04, thiết kế mục 6).
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { OPTION_LETTERS, PARTS, type PartNumber, SET_TYPES } from "@/api/exams/blueprint";
import { DIFFICULTIES, questionExtrasSchema } from "@/api/exams/examContentModel";

extendZodWithOpenApi(z);

export const EXAM_STATUSES = ["draft", "review", "published"] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

const nullableText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((value) => (value ? value : null));

export const ExamBodySchema = z.object({
	title: z.string().trim().min(1, "Cần tiêu đề").max(200),
	description: nullableText(2000),
});

export const ExamPatchSchema = ExamBodySchema.partial();

export const QuestionBodySchema = z.object({
	stem: z.string().trim().max(2000).default(""),
	options: z.record(z.enum(OPTION_LETTERS), z.string().trim().max(500)),
	answer: z.enum(OPTION_LETTERS),
	difficulty: z
		.enum(DIFFICULTIES)
		.nullish()
		.transform((v) => v ?? null),
	skillTag: nullableText(60),
	explanationVi: nullableText(4000),
	extras: questionExtrasSchema.nullish().transform((v) => v ?? null),
});
export type QuestionBody = z.infer<typeof QuestionBodySchema>;

/** Nhóm câu gửi lên khi thêm/sửa; `content` kiểm tra thêm theo `setType` ở service. */
export const GroupBodySchema = z.object({
	part: z
		.number()
		.int()
		.refine((p): p is PartNumber => (PARTS as readonly number[]).includes(p), "Part phải từ 1 đến 7"),
	setType: z.enum(SET_TYPES),
	content: z.record(z.string(), z.unknown()),
	questions: z.array(QuestionBodySchema).min(1).max(5),
});
export type GroupBody = z.infer<typeof GroupBodySchema>;

export const MoveBodySchema = z.object({ direction: z.enum(["up", "down"]) });
export const StatusBodySchema = z.object({ status: z.enum(EXAM_STATUSES) });

export const ExamIdParams = z.object({ id: z.string().uuid() });
export const GroupIdParams = z.object({ id: z.string().uuid(), groupId: z.string().uuid() });

export const ExamSummarySchema = z
	.object({
		id: z.string().uuid(),
		title: z.string(),
		status: z.enum(EXAM_STATUSES),
		questionCount: z.number(),
		updatedAt: z.string(),
	})
	.openapi("ExamSummary");

export const ValidationIssueSchema = z
	.object({
		severity: z.enum(["error", "warning"]),
		code: z.string(),
		message: z.string(),
		part: z.number().optional(),
		groupId: z.string().optional(),
		questionNumber: z.number().optional(),
	})
	.openapi("ExamValidationIssue");
