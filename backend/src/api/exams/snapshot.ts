// Bản chụp đề lúc xuất bản (ROOM-02, thiết kế phòng thi mục 3.2 và 5). Lưu ở exam_version.snapshot; có cả đáp án và
// giải thích nên chỉ server đọc. Nội dung gửi học viên đi qua toStudentExam (studentExam.ts).
import type { GroupForValidation } from "@/api/exams/examContentModel";
import type { ExamWithGroups } from "@/api/exams/examRepository";
import { numberQuestions, orderGroups } from "@/api/exams/validation";

export type ExamSnapshot = {
	title: string;
	description: string | null;
	/** Nhóm theo thứ tự hiển thị (Part rồi position), câu theo position. */
	groups: GroupForValidation[];
};

export function buildSnapshot(exam: Pick<ExamWithGroups, "title" | "description" | "groups">): ExamSnapshot {
	return {
		title: exam.title,
		description: exam.description,
		groups: orderGroups(exam.groups).map((group) => ({
			...group,
			questions: [...group.questions].sort((a, b) => a.position - b.position),
		})),
	};
}

export function snapshotQuestionCount(snapshot: ExamSnapshot): number {
	return numberQuestions(snapshot.groups).length;
}
