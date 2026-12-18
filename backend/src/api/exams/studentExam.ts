// Nội dung đề gửi học viên (ROOM-02, thiết kế phòng thi mục 6, PF-06). Hàm thuần: chỉ chọn trường được phép, không bao
// giờ trả đáp án, giải thích, kịch bản nghe, người nói, nguồn gốc. Part 1–2 không in lựa chọn (chỉ nghe) nên chỉ
// trả chữ cái.
import {
	type OptionLetter,
	optionLettersOf,
	type PartNumber,
	READING_PARTS,
	type SetType,
} from "@/api/exams/blueprint";
import { contentSchemaBySetType, graphicSchema, imageSchema, passageSchema } from "@/api/exams/examContentModel";
import type { ExamSnapshot } from "@/api/exams/snapshot";
import { numberQuestions } from "@/api/exams/validation";

export const STUDENT_EXAM_MODES = ["full", "reading"] as const;
export type StudentExamMode = (typeof STUDENT_EXAM_MODES)[number];

type Graphic = { type: string; title?: string; text: string };
type Passage = { kind: string; title?: string; text: string };

export type StudentContent = {
	image?: { url: string; altText: string };
	graphic?: Graphic;
	passage?: Passage;
	passages?: Passage[];
};

export type StudentQuestion = {
	id: string;
	number: number;
	stem: string;
	letters: OptionLetter[];
	/** null ở Part 1–2: lựa chọn chỉ đọc trong audio. */
	options: Partial<Record<OptionLetter, string>> | null;
};

export type StudentGroup = {
	id: string;
	part: PartNumber;
	setType: SetType;
	content: StudentContent;
	questions: StudentQuestion[];
};

export type StudentExam = {
	title: string;
	mode: StudentExamMode;
	questionCount: number;
	groups: StudentGroup[];
};

const PRINTED_OPTIONS_FROM_PART = 3;

function pickGraphic(value: unknown): Graphic | undefined {
	const parsed = graphicSchema.safeParse(value);
	return parsed.success ? { type: parsed.data.type, title: parsed.data.title, text: parsed.data.text } : undefined;
}

function pickPassage(value: unknown): Passage | undefined {
	const parsed = passageSchema.safeParse(value);
	return parsed.success ? { kind: parsed.data.kind, title: parsed.data.title, text: parsed.data.text } : undefined;
}

/** Chỉ các trường học viên được thấy; content hỏng thì trả {} (đề đã qua validator nên hiếm gặp). */
export function toStudentContent(setType: SetType, raw: unknown): StudentContent {
	if (!contentSchemaBySetType[setType].safeParse(raw).success) return {};
	const content = raw as Record<string, unknown>;
	switch (setType) {
		case "photo": {
			const image = imageSchema.safeParse(content.image);
			return image.success ? { image: { url: image.data.url, altText: image.data.altText } } : {};
		}
		case "conversation":
		case "conversation_three_speakers":
		case "talk": {
			const graphic = pickGraphic(content.graphic);
			return graphic ? { graphic } : {};
		}
		case "text_completion": {
			const passage = pickPassage(content.passage);
			return passage ? { passage } : {};
		}
		case "single_passage":
		case "multiple_passages": {
			const passages = Array.isArray(content.passages) ? content.passages.map(pickPassage) : [];
			return { passages: passages.filter((p): p is Passage => p !== undefined) };
		}
		default:
			return {};
	}
}

export function toStudentExam(snapshot: ExamSnapshot, mode: StudentExamMode): StudentExam {
	const numbers = new Map(numberQuestions(snapshot.groups).map((n) => [n.question.id, n.number]));
	const groups = snapshot.groups
		.filter((group) => mode === "full" || (READING_PARTS as readonly number[]).includes(group.part))
		.map((group): StudentGroup => {
			const letters = [...optionLettersOf(group.part)];
			const printed = group.part >= PRINTED_OPTIONS_FROM_PART;
			return {
				id: group.id,
				part: group.part,
				setType: group.setType,
				content: toStudentContent(group.setType, group.content),
				questions: [...group.questions]
					.sort((a, b) => a.position - b.position)
					.map((q) => ({
						id: q.id,
						number: numbers.get(q.id) ?? 0,
						stem: printed ? q.stem : "",
						letters,
						options: printed ? Object.fromEntries(letters.map((letter) => [letter, q.options[letter] ?? ""])) : null,
					})),
			};
		});
	return {
		title: snapshot.title,
		mode,
		questionCount: groups.reduce((sum, g) => sum + g.questions.length, 0),
		groups,
	};
}
