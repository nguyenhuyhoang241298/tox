import { P7_BLUEPRINT, PART_BLUEPRINT, PARTS, partOfSetType } from "@/api/exams/blueprint";
import type { GroupForValidation } from "@/api/exams/examContentModel";
import { error, type ValidationIssue } from "@/api/exams/validation/types";

const sumQuestions = (groups: readonly GroupForValidation[]) => groups.reduce((sum, g) => sum + g.questions.length, 0);

/** Số nhóm, số câu theo blueprint; set type đúng Part. */
export function structureRules(groups: readonly GroupForValidation[]): ValidationIssue[] {
	const issues: ValidationIssue[] = [];

	for (const group of groups) {
		if (partOfSetType(group.setType) !== group.part) {
			issues.push(
				error("set_type_mismatch", `Loại nhóm "${group.setType}" không thuộc Part ${group.part}`, {
					part: group.part,
					groupId: group.id,
				}),
			);
		}
	}

	for (const part of PARTS) {
		const blueprint = PART_BLUEPRINT[part];
		const inPart = groups.filter((g) => g.part === part);
		const questions = sumQuestions(inPart);
		if (inPart.length !== blueprint.groups) {
			issues.push(
				error("part_group_count", `Part ${part} cần ${blueprint.groups} nhóm, hiện có ${inPart.length}`, { part }),
			);
		}
		if (questions !== blueprint.questions) {
			issues.push(
				error("part_question_count", `Part ${part} cần ${blueprint.questions} câu, hiện có ${questions}`, { part }),
			);
		}
		if (blueprint.questionsPerGroup !== null) {
			for (const group of inPart) {
				if (group.questions.length !== blueprint.questionsPerGroup) {
					issues.push(
						error(
							"group_question_count",
							`Mỗi nhóm Part ${part} cần ${blueprint.questionsPerGroup} câu, nhóm này có ${group.questions.length}`,
							{ part, groupId: group.id },
						),
					);
				}
			}
		}
	}

	const p7 = groups.filter((g) => g.part === 7);
	for (const [kind, setType, label] of [
		["single", "single_passage", "bộ một văn bản"],
		["multiple", "multiple_passages", "bộ nhiều văn bản"],
	] as const) {
		const rule = P7_BLUEPRINT[kind];
		const sets = p7.filter((g) => g.setType === setType);
		const questions = sumQuestions(sets);
		if (sets.length !== rule.groups || questions !== rule.questions) {
			issues.push(
				error(
					kind === "single" ? "p7_single_count" : "p7_multiple_count",
					`Part 7 cần ${rule.groups} ${label} với ${rule.questions} câu, hiện có ${sets.length} bộ, ${questions} câu`,
					{ part: 7 },
				),
			);
		}
		const [min, max] = rule.perGroup;
		for (const set of sets) {
			if (set.questions.length < min || set.questions.length > max) {
				issues.push(
					error(
						"group_question_count",
						`Mỗi ${label} Part 7 cần ${min === max ? min : `${min}–${max}`} câu, nhóm này có ${set.questions.length}`,
						{ part: 7, groupId: set.id },
					),
				);
			}
		}
	}

	return issues;
}
