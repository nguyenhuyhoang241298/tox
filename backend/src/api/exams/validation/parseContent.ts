import type { GroupForValidation } from "@/api/exams/examContentModel";
import { contentSchemaBySetType } from "@/api/exams/examContentModel";
import { error, type ValidationIssue } from "@/api/exams/validation/types";

/** Nội dung đã kiểm tra kiểu theo set type; `null` nếu không hợp lệ (đã báo `invalid_content`). */
export type ParsedContent = Map<string, Record<string, unknown> | null>;

export function parseGroupContents(groups: readonly GroupForValidation[]): {
	parsed: ParsedContent;
	issues: ValidationIssue[];
} {
	const parsed: ParsedContent = new Map();
	const issues: ValidationIssue[] = [];
	for (const group of groups) {
		const schema = contentSchemaBySetType[group.setType];
		const result = schema ? schema.safeParse(group.content) : null;
		if (result?.success) {
			parsed.set(group.id, result.data as Record<string, unknown>);
			continue;
		}
		parsed.set(group.id, null);
		const firstPath = result?.error.issues[0]?.path.join(".");
		issues.push(
			error("invalid_content", `Nội dung nhóm không đúng định dạng${firstPath ? ` (trường ${firstPath})` : ""}`, {
				part: group.part,
				groupId: group.id,
			}),
		);
	}
	return { parsed, issues };
}
