// Blueprint đề TOEIC Listening & Reading (EXAM-03, thiết kế mục 3).
// Số câu, khoảng lặng, tốc độ đọc: theo tài liệu nghiên cứu; số WPM và khoảng độ dài là khuyến nghị, không phải
// số chính thức của ETS. Số câu (1–200) được tính từ thứ tự Part → nhóm → câu, không lưu.

export const PARTS = [1, 2, 3, 4, 5, 6, 7] as const;
export type PartNumber = (typeof PARTS)[number];
export const LISTENING_PARTS = [1, 2, 3, 4] as const satisfies readonly PartNumber[];
export const READING_PARTS = [5, 6, 7] as const satisfies readonly PartNumber[];

export const SET_TYPES = [
	"photo",
	"question_response",
	"conversation",
	"conversation_three_speakers",
	"talk",
	"incomplete_sentence",
	"text_completion",
	"single_passage",
	"multiple_passages",
] as const;
export type SetType = (typeof SET_TYPES)[number];

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
export type OptionLetter = (typeof OPTION_LETTERS)[number];

export type PartBlueprint = {
	name: string;
	skill: "listening" | "reading";
	questions: number;
	groups: number;
	/** Số câu mỗi nhóm; Part 7 xem P7_BLUEPRINT. */
	questionsPerGroup: number | null;
	optionCount: 3 | 4;
	setTypes: readonly SetType[];
};

export const PART_BLUEPRINT: Record<PartNumber, PartBlueprint> = {
	1: {
		name: "Photographs",
		skill: "listening",
		questions: 6,
		groups: 6,
		questionsPerGroup: 1,
		optionCount: 4,
		setTypes: ["photo"],
	},
	2: {
		name: "Question-Response",
		skill: "listening",
		questions: 25,
		groups: 25,
		questionsPerGroup: 1,
		optionCount: 3,
		setTypes: ["question_response"],
	},
	3: {
		name: "Conversations",
		skill: "listening",
		questions: 39,
		groups: 13,
		questionsPerGroup: 3,
		optionCount: 4,
		setTypes: ["conversation", "conversation_three_speakers"],
	},
	4: {
		name: "Talks",
		skill: "listening",
		questions: 30,
		groups: 10,
		questionsPerGroup: 3,
		optionCount: 4,
		setTypes: ["talk"],
	},
	5: {
		name: "Incomplete Sentences",
		skill: "reading",
		questions: 30,
		groups: 30,
		questionsPerGroup: 1,
		optionCount: 4,
		setTypes: ["incomplete_sentence"],
	},
	6: {
		name: "Text Completion",
		skill: "reading",
		questions: 16,
		groups: 4,
		questionsPerGroup: 4,
		optionCount: 4,
		setTypes: ["text_completion"],
	},
	7: {
		name: "Reading Comprehension",
		skill: "reading",
		questions: 54,
		groups: 15,
		questionsPerGroup: null,
		optionCount: 4,
		setTypes: ["single_passage", "multiple_passages"],
	},
};

/** Part 7: 10 bộ đơn (29 câu, 2–4 câu/bộ) và 5 bộ đôi/ba (25 câu, 5 câu/bộ). */
export const P7_BLUEPRINT = {
	single: { groups: 10, questions: 29, perGroup: [2, 4], passages: [1, 1] },
	multiple: { groups: 5, questions: 25, perGroup: [5, 5], passages: [2, 3] },
} as const;

export function partOfSetType(setType: SetType): PartNumber {
	const part = PARTS.find((p) => PART_BLUEPRINT[p].setTypes.includes(setType));
	if (!part) throw new Error(`set type lạ: ${setType}`);
	return part;
}

export function optionLettersOf(part: PartNumber): readonly OptionLetter[] {
	return OPTION_LETTERS.slice(0, PART_BLUEPRINT[part].optionCount);
}

/** Khoảng lặng (ms) trong file audio, theo script mẫu. */
export const SILENCE_MS = {
	example: 3000,
	afterShortQuestion: 5000,
	afterGroupQuestion: 8000,
	graphicQuestion: 12000,
	nextPage: 5000,
	betweenTurns: 400,
} as const;

/** Tốc độ đọc mục tiêu (từ/phút) theo Part nghe. */
export const WPM: Record<1 | 2 | 3 | 4, number> = { 1: 160, 2: 170, 3: 182, 4: 170 };

/** Khoảng khuyến nghị [min, max] (từ hoặc lượt). */
export const LENGTH_TARGETS = {
	p1Statement: [5, 10],
	p2Prompt: [5, 12],
	p2Response: [3, 10],
	p3Script: [90, 115],
	p4Script: [90, 115],
	p3Turns: [4, 8],
} as const satisfies Record<string, readonly [number, number]>;

/** Thời lượng phần nghe mục tiêu (ms): 44–46 phút. */
export const LISTENING_DURATION_MS = [44 * 60_000, 46 * 60_000] as const;

export const ACCENTS = ["Am", "Br", "Cn", "Au"] as const;
export type Accent = (typeof ACCENTS)[number];
export const GENDERS = ["M", "W"] as const;
export type Gender = (typeof GENDERS)[number];

/**
 * Ước lượng thời gian phần hướng dẫn mỗi Part (ms), gồm cả ví dụ Part 1. Chỉ dùng để ước lượng tổng thời lượng.
 * Mỗi câu thêm ~1,5 giây cho "Number N." và mỗi nhóm Part 3–4 ~3 giây cho câu giới thiệu.
 */
export const DIRECTIONS_MS: Record<1 | 2 | 3 | 4, number> = { 1: 180_000, 2: 30_000, 3: 30_000, 4: 30_000 };
export const QUESTION_NUMBER_MS = 1500;
export const GROUP_INTRO_MS = 3000;
/** Part 1–2: đọc "(A)" và nghỉ ngắn giữa các lựa chọn. */
export const OPTION_OVERHEAD_MS = 1200;
