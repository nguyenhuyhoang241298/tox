// Schema request của API lượt làm bài (ROOM-03, thiết kế phòng thi mục 6).
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { OPTION_LETTERS } from "@/api/exams/blueprint";
import { STUDENT_EXAM_MODES } from "@/api/exams/studentExam";

extendZodWithOpenApi(z);

export const MAX_ANSWERS_PER_SAVE = 200;

export const AttemptIdParams = z.object({ id: z.string().uuid() });

export const StartAttemptBodySchema = z.object({
	examId: z.string().uuid(),
	mode: z.enum(STUDENT_EXAM_MODES).default("reading"),
});

export const AnswerInputSchema = z.object({
	questionId: z.string().uuid(),
	choice: z.enum(OPTION_LETTERS).nullable(),
	isMarked: z.boolean().default(false),
	/** Tổng thời gian nhìn câu này, cộng dồn ở web. */
	timeSpentMs: z
		.number()
		.int()
		.min(0)
		.max(4 * 60 * 60_000)
		.default(0),
	changeCount: z.number().int().min(0).max(10_000).default(0),
});
export type AnswerInput = z.infer<typeof AnswerInputSchema>;

export const SaveAnswersBodySchema = z.object({
	answers: z
		.array(AnswerInputSchema)
		.min(1)
		.max(MAX_ANSWERS_PER_SAVE)
		.refine((list) => new Set(list.map((a) => a.questionId)).size === list.length, "Mỗi câu chỉ gửi một lần"),
});

export const AttemptSummarySchema = z
	.object({
		id: z.string().uuid(),
		examId: z.string().uuid().nullable(),
		title: z.string(),
		mode: z.enum(STUDENT_EXAM_MODES),
		status: z.enum(["in_progress", "submitted"]),
		startedAt: z.string(),
		deadlineAt: z.string(),
		submittedAt: z.string().nullable(),
	})
	.openapi("AttemptSummary");

export const AttemptDetailSchema = AttemptSummarySchema.extend({
	serverNow: z.string().openapi({ description: "Giờ server, để web tính giờ còn lại không lệch theo đồng hồ máy" }),
	exam: z.record(z.string(), z.unknown()).openapi({ description: "Đề không có đáp án (toStudentExam)" }),
	answers: z.array(AnswerInputSchema),
}).openapi("AttemptDetail");

export const SaveAnswersResultSchema = z
	.object({ saved: z.number(), serverNow: z.string() })
	.openapi("SaveAnswersResult");

const TallySchema = z.object({ correct: z.number(), wrong: z.number(), blank: z.number(), total: z.number() });

export const AttemptResultSchema = AttemptSummarySchema.extend({
	submitReason: z.enum(["user", "timeout"]).nullable(),
	durationMs: z.number(),
	scoreIsEstimate: z.literal(true).openapi({ description: "Điểm quy đổi ước tính, không phải điểm ETS" }),
	scoreTableVersion: z.number().nullable(),
	listeningCorrect: z.number().nullable(),
	readingCorrect: z.number().nullable(),
	listeningScore: z.number().nullable(),
	readingScore: z.number().nullable(),
	totalScore: z.number().nullable().openapi({ description: "null ở chế độ Reading" }),
	overall: TallySchema,
	byPart: z.array(TallySchema.extend({ part: z.number() })),
	bySkillTag: z.array(TallySchema.extend({ skillTag: z.string() })),
}).openapi("AttemptResult");

export const AttemptReviewSchema = AttemptSummarySchema.extend({
	exam: z.record(z.string(), z.unknown()),
	questions: z.array(
		z.object({
			questionId: z.string().uuid(),
			number: z.number(),
			part: z.number(),
			choice: z.enum(OPTION_LETTERS).nullable(),
			answer: z.enum(OPTION_LETTERS),
			correct: z.boolean(),
			explanationVi: z.string().nullable(),
			evidence: z.array(z.string()),
		}),
	),
}).openapi("AttemptReview");

export const AttemptHistoryItemSchema = AttemptSummarySchema.extend({
	submitReason: z.enum(["user", "timeout"]).nullable(),
	readingCorrect: z.number().nullable(),
	readingScore: z.number().nullable(),
	listeningScore: z.number().nullable(),
	totalScore: z.number().nullable(),
}).openapi("AttemptHistoryItem");
