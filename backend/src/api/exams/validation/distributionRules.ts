import { optionLettersOf, PARTS } from "@/api/exams/blueprint";
import type { NumberedQuestion } from "@/api/exams/validation/numbering";
import { type ValidationIssue, warning } from "@/api/exams/validation/types";

const MAX_STREAK = 3;
const MIN_QUESTIONS_FOR_DISTRIBUTION = 4;

/** Ngưỡng tỉ lệ mỗi chữ cái đáp án: Part 2 có 3 lựa chọn nên rộng hơn. */
function shareRange(part: number): [number, number] {
	return part === 2 ? [0.2, 0.47] : [0.15, 0.35];
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

export function distributionRules(numbered: readonly NumberedQuestion[]): ValidationIssue[] {
	const issues: ValidationIssue[] = [];

	for (const part of PARTS) {
		const inPart = numbered.filter((n) => n.group.part === part);
		if (inPart.length < MIN_QUESTIONS_FOR_DISTRIBUTION) continue;
		const [min, max] = shareRange(part);
		const off = optionLettersOf(part)
			.map((letter) => ({ letter, share: inPart.filter((n) => n.question.answer === letter).length / inPart.length }))
			.filter(({ share }) => share < min || share > max);
		if (off.length > 0) {
			issues.push(
				warning(
					"answer_distribution",
					`Part ${part}: tỉ lệ đáp án lệch (${off.map((o) => `${o.letter} ${percent(o.share)}`).join(", ")}), nên ${percent(min)}–${percent(max)}`,
					{ part },
				),
			);
		}
	}

	let start = 0;
	for (let i = 1; i <= numbered.length; i++) {
		const current = numbered[i];
		const first = numbered[start];
		if (current && first && current.question.answer === first.question.answer) continue;
		const length = i - start;
		if (first && length > MAX_STREAK) {
			const last = numbered[i - 1];
			issues.push(
				warning(
					"answer_streak",
					`Câu ${first.number}–${last?.number} có ${length} đáp án ${first.question.answer} liền nhau`,
					{ part: first.group.part, questionNumber: first.number },
				),
			);
		}
		start = i;
	}

	return issues;
}
