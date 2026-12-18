// Chấm một lượt (ROOM-04): hàm thuần, chỉ đọc bản chụp đề và đáp án đã lưu.
import { type PartNumber, READING_PARTS } from "@/api/exams/blueprint";
import type { ExamSnapshot } from "@/api/exams/snapshot";
import type { StudentExamMode } from "@/api/exams/studentExam";
import { numberQuestions } from "@/api/exams/validation";
import { estimateScore, SCORE_TABLE_VERSION } from "@/api/scoring/scaleTable";

export type SavedAnswer = { questionId: string; choice: string | null };

export type GradedQuestion = {
	questionId: string;
	number: number;
	part: PartNumber;
	skillTag: string | null;
	choice: string | null;
	answer: string;
	correct: boolean;
};

export type Tally = { correct: number; wrong: number; blank: number; total: number };

export type Grade = {
	questions: GradedQuestion[];
	overall: Tally;
	byPart: ({ part: PartNumber } & Tally)[];
	bySkillTag: ({ skillTag: string } & Tally)[];
	listeningCorrect: number | null;
	readingCorrect: number;
	listeningScore: number | null;
	readingScore: number;
	totalScore: number | null;
	scoreTableVersion: number;
};

const emptyTally = (): Tally => ({ correct: 0, wrong: 0, blank: 0, total: 0 });

function add(tally: Tally, q: GradedQuestion) {
	tally.total += 1;
	if (q.choice === null) tally.blank += 1;
	else if (q.correct) tally.correct += 1;
	else tally.wrong += 1;
}

const isReading = (part: number) => (READING_PARTS as readonly number[]).includes(part);

/** Chấm theo chế độ: `reading` chỉ tính Part 5–7, không có điểm nghe và điểm tổng. */
export function gradeAttempt(snapshot: ExamSnapshot, mode: StudentExamMode, answers: SavedAnswer[]): Grade {
	const choices = new Map(answers.map((a) => [a.questionId, a.choice]));
	const questions: GradedQuestion[] = numberQuestions(snapshot.groups)
		.filter((n) => mode === "full" || isReading(n.group.part))
		.map((n) => {
			const choice = choices.get(n.question.id) ?? null;
			return {
				questionId: n.question.id,
				number: n.number,
				part: n.group.part,
				skillTag: n.question.skillTag,
				choice,
				answer: n.question.answer,
				correct: choice !== null && choice === n.question.answer,
			};
		});

	const overall = emptyTally();
	const parts = new Map<PartNumber, Tally>();
	const tags = new Map<string, Tally>();
	for (const q of questions) {
		add(overall, q);
		const part = parts.get(q.part) ?? emptyTally();
		add(part, q);
		parts.set(q.part, part);
		if (q.skillTag) {
			const tag = tags.get(q.skillTag) ?? emptyTally();
			add(tag, q);
			tags.set(q.skillTag, tag);
		}
	}

	const readingCorrect = questions.filter((q) => isReading(q.part) && q.correct).length;
	const listeningCorrect = mode === "full" ? questions.filter((q) => !isReading(q.part) && q.correct).length : null;
	const readingScore = estimateScore("reading", readingCorrect);
	const listeningScore = listeningCorrect === null ? null : estimateScore("listening", listeningCorrect);
	return {
		questions,
		overall,
		byPart: [...parts].sort(([a], [b]) => a - b).map(([part, t]) => ({ part, ...t })),
		bySkillTag: [...tags].sort(([a], [b]) => a.localeCompare(b)).map(([skillTag, t]) => ({ skillTag, ...t })),
		listeningCorrect,
		readingCorrect,
		listeningScore,
		readingScore,
		totalScore: listeningScore === null ? null : listeningScore + readingScore,
		scoreTableVersion: SCORE_TABLE_VERSION,
	};
}
