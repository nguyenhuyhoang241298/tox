// Đề mẫu tự viết (không lấy nội dung ETS), dùng cho test và seed local/E2E. validExam() không có lỗi nào.
import type { OptionLetter, PartNumber, SetType } from "@/api/exams/blueprint";
import type { ExamForValidation, GroupForValidation, QuestionInput, Speaker } from "@/api/exams/examContentModel";

/** Câu có đúng n từ. */
export function words(n: number, word = "word"): string {
	return Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ");
}

const LETTERS4: OptionLetter[] = ["A", "B", "C", "D"];
const LETTERS3: OptionLetter[] = ["A", "B", "C"];

let counter = 0;
function nextId(prefix: string): string {
	counter += 1;
	return `${prefix}-${counter}`;
}

/** Lựa chọn cùng độ dài để không có cảnh báo chênh lệch. */
function options(letters: OptionLetter[], wordsPerOption: number): Record<string, string> {
	return Object.fromEntries(letters.map((letter) => [letter, words(wordsPerOption, `opt${letter}`)]));
}

export function question(overrides: Partial<QuestionInput> & { answer: string }, letters = LETTERS4): QuestionInput {
	return {
		id: nextId("q"),
		position: 0,
		stem: "What is the main topic of the conversation?",
		options: options(letters, 4),
		difficulty: "medium",
		skillTag: "gist",
		explanationVi: "Giải thích bằng tiếng Việt.",
		extras: null,
		...overrides,
	};
}

const SPEAKER_POOL: Speaker[] = [
	{ role: "M", gender: "M", accent: "Am" },
	{ role: "W", gender: "W", accent: "Br" },
	{ role: "M2", gender: "M", accent: "Cn" },
	{ role: "W2", gender: "W", accent: "Au" },
];

/** Bản sao mới mỗi lần gọi, để test sửa một nhóm không ảnh hưởng nhóm khác. */
const speakerAt = (i: number): Speaker => ({ ...(SPEAKER_POOL[i % SPEAKER_POOL.length] as Speaker) });

/** Bộ sinh đáp án xoay vòng A, B, C, D (Part 2: A, B, C) để phân bố đều và không có chuỗi dài. */
function answerCycle(letters: OptionLetter[]) {
	let i = 0;
	return () => {
		const letter = letters[i % letters.length] as OptionLetter;
		i += 1;
		return letter;
	};
}

function group(
	part: PartNumber,
	setType: SetType,
	position: number,
	content: unknown,
	questions: QuestionInput[],
): GroupForValidation {
	return {
		id: nextId(`g${part}`),
		part,
		setType,
		position,
		content,
		questions: questions.map((q, i) => ({ ...q, position: i })),
	};
}

/** Kịch bản 6 lượt × 17 từ = 102 từ, xoay vòng các vai. */
function script(roles: string[], turns = 6, wordsPerTurn = 17) {
	return Array.from({ length: turns }, (_, i) => ({
		speaker: roles[i % roles.length] as string,
		text: i === 1 ? `That would be a stretch for us. ${words(wordsPerTurn - 7)}` : words(wordsPerTurn),
	}));
}

export function validExam(): ExamForValidation {
	const groups: GroupForValidation[] = [];
	const next4 = answerCycle(LETTERS4);
	const next3 = answerCycle(LETTERS3);

	for (let i = 0; i < 6; i++) {
		groups.push(
			group(
				1,
				"photo",
				i,
				{
					image: { url: `https://example.com/p1-${i}.jpg`, source: "own", altText: "Ảnh mẫu" },
					speaker: speakerAt(i),
				},
				[question({ stem: "", answer: next4(), options: options(LETTERS4, 7) })],
			),
		);
	}
	for (let i = 0; i < 25; i++) {
		const asker = speakerAt(i);
		const responder = speakerAt(i + 1);
		groups.push(
			group(2, "question_response", i, { speakers: [asker, responder] }, [
				question(
					{ stem: words(8), answer: next3(), options: options(LETTERS3, 6), extras: { isIndirect: i % 2 === 0 } },
					LETTERS3,
				),
			]),
		);
	}
	for (let i = 0; i < 13; i++) {
		const three = i === 0;
		const speakers = three ? [0, 1, 2].map(speakerAt) : [speakerAt(i), speakerAt(i + 1)];
		const content = {
			speakers,
			script: script(speakers.map((s) => s.role)),
			...(i === 1 ? { graphic: { type: "schedule", text: "9:00 Họp nhóm\n10:00 Gặp khách" } } : {}),
		};
		groups.push(
			group(3, three ? "conversation_three_speakers" : "conversation", i, content, [
				question({ answer: next4() }),
				question({
					answer: next4(),
					extras:
						i === 1 ? { isGraphic: true } : i === 2 ? { implicationQuote: "That would be a stretch for us." } : null,
				}),
				question({ answer: next4() }),
			]),
		);
	}
	for (let i = 0; i < 10; i++) {
		const speaker = speakerAt(i);
		const content = {
			talkType: "announcement",
			speakers: [speaker],
			script: script([speaker.role], 5, 20),
			...(i === 0 ? { graphic: { type: "table", text: "Phòng A: 20 chỗ" } } : {}),
		};
		groups.push(
			group(4, "talk", i, content, [
				question({ answer: next4(), extras: i === 0 ? { isGraphic: true } : null }),
				question({ answer: next4(), extras: i === 1 ? { implicationQuote: "That would be a stretch for us." } : null }),
				question({ answer: next4() }),
			]),
		);
	}
	for (let i = 0; i < 30; i++) {
		groups.push(
			group(5, "incomplete_sentence", i, {}, [question({ stem: `${words(6)} ------- ${words(4)}`, answer: next4() })]),
		);
	}
	for (let i = 0; i < 4; i++) {
		const text = `${words(10)} {{1}} ${words(10)} {{2}} ${words(10)} {{3}} ${words(10)} {{4}}`;
		groups.push(
			group(
				6,
				"text_completion",
				i,
				{ passage: { kind: "email", text } },
				[1, 2, 3, 4].map(() => question({ answer: next4() })),
			),
		);
	}
	// Bộ đơn: 9 bộ 3 câu + 1 bộ 2 câu = 29 câu.
	for (let i = 0; i < 10; i++) {
		const count = i === 9 ? 2 : 3;
		groups.push(
			group(
				7,
				"single_passage",
				i,
				{ passages: [{ kind: "notice", text: words(80) }] },
				Array.from({ length: count }, () => question({ answer: next4() })),
			),
		);
	}
	for (let i = 0; i < 5; i++) {
		const passages = Array.from({ length: i < 2 ? 2 : 3 }, (_, k) => ({
			kind: k === 0 ? "email" : "form",
			text: words(60),
		}));
		groups.push(
			group(
				7,
				"multiple_passages",
				10 + i,
				{ passages },
				Array.from({ length: 5 }, () => question({ answer: next4() })),
			),
		);
	}
	return { title: "Đề luyện thi TOEIC® số 1", description: "Đề mẫu", groups };
}

/** Tìm nhóm đầu tiên của Part để sửa trong test. */
export function firstGroup(exam: ExamForValidation, part: PartNumber, nth = 0): GroupForValidation {
	const found = exam.groups.filter((g) => g.part === part)[nth];
	if (!found) throw new Error(`Không có nhóm Part ${part}`);
	return found;
}
