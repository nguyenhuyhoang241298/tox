import { z } from "zod";
import { PARTS, type PartNumber, SET_TYPES, type SetType } from "@/api/exams/blueprint";
import {
	DIFFICULTIES,
	type ExamForValidation,
	type GroupForValidation,
	type QuestionInput,
	questionExtrasSchema,
} from "@/api/exams/examContentModel";
import { error, type ValidationIssue } from "@/api/exams/validation/types";

/** Kiểu đúng của một câu hỏi lưu trong DB. Cột options/extras là JSONB nên có thể lệch. */
const storedQuestionSchema = z.object({
	id: z.string(),
	position: z.number(),
	stem: z.string(),
	options: z.record(z.string(), z.string()),
	answer: z.string(),
	difficulty: z.enum(DIFFICULTIES).nullable(),
	skillTag: z.string().nullable(),
	explanationVi: z.string().nullable(),
	extras: questionExtrasSchema.nullable(),
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const stringOr = <T>(value: unknown, fallback: T): string | T => (typeof value === "string" ? value : fallback);

/** Ép câu hỏi sai kiểu về dạng an toàn (trường hỏng coi như trống) để các quy tắc khác vẫn chạy. */
function coerceQuestion(raw: unknown, index: number): QuestionInput {
	const q = isRecord(raw) ? raw : {};
	const options = isRecord(q.options)
		? Object.fromEntries(Object.entries(q.options).filter(([, v]) => typeof v === "string"))
		: {};
	const extras = questionExtrasSchema.safeParse(q.extras);
	return {
		id: stringOr(q.id, `#${index}`),
		position: typeof q.position === "number" ? q.position : index,
		stem: stringOr(q.stem, ""),
		options: options as Record<string, string>,
		answer: stringOr(q.answer, ""),
		difficulty: (DIFFICULTIES as readonly unknown[]).includes(q.difficulty)
			? (q.difficulty as QuestionInput["difficulty"])
			: null,
		skillTag: stringOr(q.skillTag, null),
		explanationVi: stringOr(q.explanationVi, null),
		extras: extras.success ? extras.data : null,
	};
}

/**
 * Bước đầu của validateExam: bỏ nhóm có Part/loại không hợp lệ (báo `invalid_group`), ép câu hỏi sai kiểu
 * (báo `invalid_question`). Sau bước này các quy tắc tin được kiểu dữ liệu.
 */
export function sanitizeGroups(groups: ExamForValidation["groups"]): {
	groups: GroupForValidation[];
	issues: ValidationIssue[];
} {
	const issues: ValidationIssue[] = [];
	const clean: GroupForValidation[] = [];
	for (const [index, raw] of (Array.isArray(groups) ? (groups as unknown[]) : []).entries()) {
		const group: Record<string, unknown> = isRecord(raw) ? raw : {};
		const groupId = stringOr(group.id, `#${index}`);
		const part = (PARTS as readonly unknown[]).includes(group.part) ? (group.part as PartNumber) : null;
		const setType = (SET_TYPES as readonly unknown[]).includes(group.setType) ? (group.setType as SetType) : null;
		if (!part || !setType) {
			issues.push(
				error("invalid_group", "Nhóm có Part hoặc loại nhóm không hợp lệ, không được tính vào đề", {
					groupId,
					...(part ? { part } : {}),
				}),
			);
			continue;
		}
		const rawQuestions = Array.isArray(group.questions) ? group.questions : [];
		const badCount =
			(Array.isArray(group.questions) ? 0 : 1) +
			rawQuestions.filter((q) => !storedQuestionSchema.safeParse(q).success).length;
		if (badCount > 0) {
			issues.push(
				error("invalid_question", "Nhóm có câu hỏi sai định dạng (trường hỏng được coi như để trống)", {
					part,
					groupId,
				}),
			);
		}
		clean.push({
			id: groupId,
			part,
			setType,
			position: typeof group.position === "number" ? group.position : index,
			content: group.content,
			questions: rawQuestions.map(coerceQuestion),
		});
	}
	return { groups: clean, issues };
}
