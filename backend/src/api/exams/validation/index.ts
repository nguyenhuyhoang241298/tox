// Kiểm tra đề (EXAM-03, thiết kế mục 4). Hàm thuần: không đọc DB, không ném lỗi với dữ liệu sai kiểu.
// Lỗi chặn xuất bản; cảnh báo chỉ để người soạn xem lại. Web hiển thị báo cáo này, không tự tính lại.
import type { ExamForValidation } from "@/api/exams/examContentModel";
import { distributionRules } from "@/api/exams/validation/distributionRules";
import { listeningRules } from "@/api/exams/validation/listeningRules";
import { metadataRules } from "@/api/exams/validation/metadataRules";
import { numberQuestions, orderGroups } from "@/api/exams/validation/numbering";
import { parseGroupContents } from "@/api/exams/validation/parseContent";
import { questionRules } from "@/api/exams/validation/questionRules";
import { readingRules } from "@/api/exams/validation/readingRules";
import { sanitizeGroups } from "@/api/exams/validation/sanitize";
import { structureRules } from "@/api/exams/validation/structureRules";
import type { ValidationIssue } from "@/api/exams/validation/types";

export { estimateListeningMs } from "@/api/exams/validation/duration";
export { numberQuestions, orderGroups } from "@/api/exams/validation/numbering";
export type { ValidationIssue } from "@/api/exams/validation/types";

export function validateExam(exam: ExamForValidation): ValidationIssue[] {
	// Dữ liệu từ DB có thể sai kiểu: sanitizeGroups ép về dạng an toàn và báo lỗi, các quy tắc sau tin kiểu.
	const sanitized = sanitizeGroups(exam.groups);
	const groups = orderGroups(sanitized.groups);
	const { parsed, issues: contentIssues } = parseGroupContents(groups);
	const numbered = numberQuestions(groups);
	const issues = [
		...sanitized.issues,
		...contentIssues,
		...structureRules(groups),
		...questionRules(numbered),
		...listeningRules(groups, parsed, numbered),
		...readingRules(groups, parsed),
		...distributionRules(numbered),
		...metadataRules(exam),
	];
	return [...issues.filter((i) => i.severity === "error"), ...issues.filter((i) => i.severity === "warning")];
}

export function hasBlockingErrors(issues: readonly ValidationIssue[]): boolean {
	return issues.some((i) => i.severity === "error");
}
