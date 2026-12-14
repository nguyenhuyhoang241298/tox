import type { PartNumber } from "@/api/exams/blueprint";

export type Severity = "error" | "warning";

/** Một mục trong báo cáo kiểm tra đề. `code` ổn định (web và test dựa vào), `message` tiếng Việt. */
export type ValidationIssue = {
	severity: Severity;
	code: string;
	message: string;
	part?: PartNumber;
	groupId?: string;
	questionNumber?: number;
};

export function error(
	code: string,
	message: string,
	where: Omit<ValidationIssue, "severity" | "code" | "message"> = {},
) {
	return { severity: "error", code, message, ...where } satisfies ValidationIssue;
}

export function warning(
	code: string,
	message: string,
	where: Omit<ValidationIssue, "severity" | "code" | "message"> = {},
) {
	return { severity: "warning", code, message, ...where } satisfies ValidationIssue;
}

/** Đếm từ (tách theo khoảng trắng). */
export function wordCount(text: string): number {
	const trimmed = text.trim();
	return trimmed ? trimmed.split(/\s+/).length : 0;
}
