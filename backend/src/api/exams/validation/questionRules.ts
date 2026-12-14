import { optionLettersOf, PARTS, type PartNumber } from "@/api/exams/blueprint";
import type { NumberedQuestion } from "@/api/exams/validation/numbering";
import { error, type ValidationIssue, warning } from "@/api/exams/validation/types";

/** Part có lựa chọn là cụm/câu (độ dài nên gần nhau). Part 5–6 thường là dạng từ nên bỏ qua. */
const LENGTH_SPREAD_PARTS: readonly PartNumber[] = [1, 2, 3, 4, 7];
const MAX_LENGTH_SPREAD = 0.3;

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

export function questionRules(numbered: readonly NumberedQuestion[]): ValidationIssue[] {
	const issues: ValidationIssue[] = [];

	for (const { group, question, number } of numbered) {
		const where = { part: group.part, groupId: group.id, questionNumber: number };
		const expected = optionLettersOf(group.part);
		const options = question.options ?? {};
		const present = Object.keys(options).sort();

		if (present.join() !== [...expected].sort().join()) {
			issues.push(error("option_count", `Câu ${number} cần các lựa chọn ${expected.join(", ")}`, where));
		}
		const texts = expected.map((letter) => options[letter] ?? "");
		if (texts.some((t) => !t.trim())) {
			issues.push(error("option_empty", `Câu ${number} có lựa chọn để trống`, where));
		}
		const filled = texts.filter((t) => t.trim()).map(normalize);
		if (new Set(filled).size !== filled.length) {
			issues.push(error("option_duplicate", `Câu ${number} có hai lựa chọn giống nhau`, where));
		}
		if (!(expected as readonly string[]).includes(question.answer) || !options[question.answer]?.trim()) {
			issues.push(error("answer_not_in_options", `Đáp án câu ${number} không nằm trong các lựa chọn`, where));
		}

		if (LENGTH_SPREAD_PARTS.includes(group.part) && texts.every((t) => t.trim())) {
			const lengths = texts.map((t) => t.trim().length);
			const longest = Math.max(...lengths);
			if (longest > 0 && (longest - Math.min(...lengths)) / longest > MAX_LENGTH_SPREAD) {
				issues.push(warning("option_length_spread", `Độ dài các lựa chọn câu ${number} chênh nhau hơn 30%`, where));
			}
		}
	}

	for (const part of PARTS) {
		const inPart = numbered.filter((n) => n.group.part === part);
		if (inPart.length >= 4 && inPart.every(isAnswerStrictlyLongest)) {
			issues.push(warning("answer_always_longest", `Part ${part}: đáp án đúng luôn là lựa chọn dài nhất`, { part }));
		}
		const missing = inPart.filter((n) => !n.question.explanationVi?.trim()).map((n) => n.number);
		if (missing.length > 0) {
			const shown = missing.slice(0, 5).join(", ");
			const more = missing.length > 5 ? "…" : "";
			issues.push(
				warning(
					"missing_explanation",
					`Part ${part}: ${missing.length} câu chưa có giải thích tiếng Việt (câu ${shown}${more})`,
					{ part },
				),
			);
		}
	}

	return issues;
}

function isAnswerStrictlyLongest({ question }: NumberedQuestion): boolean {
	const answer = question.options?.[question.answer]?.trim().length ?? 0;
	return Object.entries(question.options ?? {}).every(
		([letter, text]) => letter === question.answer || (text ?? "").trim().length < answer,
	);
}
