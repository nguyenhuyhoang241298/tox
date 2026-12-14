import { P7_BLUEPRINT } from "@/api/exams/blueprint";
import { type GroupForValidation, P6_BLANK_PATTERN } from "@/api/exams/examContentModel";
import type { ParsedContent } from "@/api/exams/validation/parseContent";
import { error, type ValidationIssue } from "@/api/exams/validation/types";

export function readingRules(groups: readonly GroupForValidation[], parsed: ParsedContent): ValidationIssue[] {
	const issues: ValidationIssue[] = [];
	for (const group of groups) {
		const content = parsed.get(group.id);
		if (!content) continue;
		const where = { part: group.part, groupId: group.id };

		if (group.setType === "text_completion") {
			const { text } = content.passage as { text: string };
			const blanks = [...text.matchAll(P6_BLANK_PATTERN)].map((m) => m[1]);
			if (blanks.join() !== "1,2,3,4") {
				issues.push(
					error(
						"p6_blanks",
						"Văn bản Part 6 cần đúng 4 chỗ trống đánh dấu {{1}}, {{2}}, {{3}}, {{4}} theo thứ tự",
						where,
					),
				);
			}
		}

		if (group.setType === "single_passage" || group.setType === "multiple_passages") {
			const rule = group.setType === "single_passage" ? P7_BLUEPRINT.single : P7_BLUEPRINT.multiple;
			const count = (content.passages as unknown[]).length;
			const [min, max] = rule.passages;
			if (count < min || count > max) {
				issues.push(
					error(
						"p7_passage_count",
						`Bộ này cần ${min === max ? min : `${min}–${max}`} văn bản, hiện có ${count}`,
						where,
					),
				);
			}
		}
	}
	return issues;
}
