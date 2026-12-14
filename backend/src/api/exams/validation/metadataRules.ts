import type { ExamForValidation } from "@/api/exams/examContentModel";
import { type ValidationIssue, warning } from "@/api/exams/validation/types";

/** "TOEIC" không có "®" ngay sau (nhãn hiệu của ETS, xem mục pháp lý của thiết kế). */
const BARE_TRADEMARK = /TOEIC(?!\s*®)/;

export function metadataRules(exam: Pick<ExamForValidation, "title" | "description">): ValidationIssue[] {
	const text = `${exam.title}\n${exam.description ?? ""}`;
	return BARE_TRADEMARK.test(text)
		? [warning("trademark_symbol", 'Tiêu đề hoặc mô tả có "TOEIC" mà thiếu "®" (viết "TOEIC®")')]
		: [];
}
