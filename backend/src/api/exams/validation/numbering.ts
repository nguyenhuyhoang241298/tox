import type { GroupForValidation, QuestionInput } from "@/api/exams/examContentModel";

export type NumberedQuestion = { group: GroupForValidation; question: QuestionInput; number: number };

/** Nhóm theo thứ tự hiển thị: Part tăng dần, rồi `position`. */
export function orderGroups(groups: readonly GroupForValidation[]): GroupForValidation[] {
	return [...groups].sort((a, b) => a.part - b.part || a.position - b.position);
}

/** Đánh số câu 1…n theo Part → nhóm → `position` câu (số câu không lưu trong DB). */
export function numberQuestions(groups: readonly GroupForValidation[]): NumberedQuestion[] {
	let number = 0;
	return orderGroups(groups).flatMap((group) =>
		[...group.questions]
			.sort((a, b) => a.position - b.position)
			.map((question) => {
				number += 1;
				return { group, question, number };
			}),
	);
}
