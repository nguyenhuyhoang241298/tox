// Model nội dung đề (EXAM-03, thiết kế mục 5). `question_group.content` là JSONB, kiểm tra bằng schema theo set type.
// Các ràng buộc "đúng đề" (số người nói, số chỗ trống…) nằm ở validator để báo lỗi dễ hiểu thay vì lỗi parse.
import { z } from "zod";
import { ACCENTS, GENDERS, OPTION_LETTERS, type PartNumber, type SetType } from "@/api/exams/blueprint";

const text = z.string().trim().min(1);

/** Người nói: `role` là mã vai trong kịch bản ("M", "W", "W2", "N"…). */
export const speakerSchema = z.object({
	role: z.string().trim().min(1).max(8),
	gender: z.enum(GENDERS),
	accent: z.enum(ACCENTS),
});
export type Speaker = z.infer<typeof speakerSchema>;

export const scriptTurnSchema = z.object({ speaker: z.string().trim().min(1), text });
export type ScriptTurn = z.infer<typeof scriptTurnSchema>;

export const imageSchema = z.object({
	url: text,
	source: z.enum(["ai", "stock", "own"]),
	license: z.string().trim().optional(),
	altText: text,
});

export const graphicSchema = z.object({
	type: z.enum(["table", "chart", "map", "schedule", "floor_plan", "form", "other"]),
	title: z.string().trim().optional(),
	/** Nội dung đồ họa dạng bảng/văn bản (web hiển thị, TTS không đọc). */
	text,
});

export const passageSchema = z.object({
	/** Loại văn bản: email, article, notice, advertisement, chat… */
	kind: text,
	title: z.string().trim().optional(),
	text,
});

export const provenanceSchema = z.object({
	createdBy: z.enum(["human", "ai", "mixed"]),
	model: z.string().optional(),
	promptVersion: z.string().optional(),
	ttsLicense: z.string().optional(),
	imageLicense: z.string().optional(),
});

const base = { provenance: provenanceSchema.optional() };

const scriptedContent = z.object({
	...base,
	topic: z.string().trim().optional(),
	speakers: z.array(speakerSchema).min(1),
	script: z.array(scriptTurnSchema).min(1),
	graphic: graphicSchema.optional(),
});

const talkContent = scriptedContent.extend({
	talkType: z.string().trim().optional(),
	/** Câu giới thiệu "Questions 71 through 73 refer to…" do người dẫn đọc; để trống thì sinh tự động. */
	intro: z.string().trim().optional(),
});

/** Số của các chỗ trống Part 6 (đánh dấu `{{1}}`…`{{4}}` trong `passage.text`), theo thứ tự xuất hiện. */
export function p6BlankNumbers(text: string): string[] {
	return [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1] ?? "");
}

export const contentSchemaBySetType = {
	// Thiếu ảnh báo bằng lỗi p1_missing_image của validator (dễ hiểu hơn lỗi parse); form vẫn lưu nháp được.
	photo: z.object({ ...base, image: imageSchema.optional(), speaker: speakerSchema.optional() }),
	question_response: z.object({
		...base,
		/** [người hỏi, người đáp] */
		speakers: z.tuple([speakerSchema, speakerSchema]),
	}),
	conversation: scriptedContent,
	conversation_three_speakers: scriptedContent,
	talk: talkContent,
	incomplete_sentence: z.object({ ...base }),
	text_completion: z.object({ ...base, passage: passageSchema }),
	single_passage: z.object({ ...base, passages: z.array(passageSchema).min(1) }),
	multiple_passages: z.object({ ...base, passages: z.array(passageSchema).min(1) }),
} satisfies Record<SetType, z.ZodTypeAny>;

export type ContentOf<T extends SetType> = z.infer<(typeof contentSchemaBySetType)[T]>;
export type ScriptedContent = z.infer<typeof scriptedContent>;

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export const questionExtrasSchema = z.object({
	trapTypes: z.array(z.string()).optional(),
	distractorRationale: z.record(z.string(), z.string()).optional(),
	/** Lượt thoại / câu văn chứa đáp án (chỉ số lượt hoặc đoạn trích). */
	evidence: z.array(z.string()).optional(),
	/** Câu hỏi dựa vào đồ họa (Part 3–4). */
	isGraphic: z.boolean().optional(),
	/** Câu hỏi hàm ý: câu được trích, phải có nguyên văn trong kịch bản/văn bản. */
	implicationQuote: z.string().optional(),
	/** Part 2: đáp án đúng là phản hồi gián tiếp. */
	isIndirect: z.boolean().optional(),
});
export type QuestionExtras = z.infer<typeof questionExtrasSchema>;

export const questionOptionsSchema = z.record(z.enum(OPTION_LETTERS), z.string());

/** Câu hỏi như đọc từ DB (bảng `question`). */
export type QuestionInput = {
	id: string;
	position: number;
	stem: string;
	options: Partial<Record<string, string>>;
	answer: string;
	difficulty: (typeof DIFFICULTIES)[number] | null;
	skillTag: string | null;
	explanationVi: string | null;
	extras: QuestionExtras | null;
};

/** Nhóm câu như đọc từ DB (`question_group` + `exam_item.position`). */
export type GroupForValidation = {
	id: string;
	part: PartNumber;
	setType: SetType;
	position: number;
	content: unknown;
	questions: QuestionInput[];
};

export type ExamForValidation = {
	title: string;
	description: string | null;
	groups: GroupForValidation[];
};
