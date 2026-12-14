// Quy tắc nghiệp vụ của API quản trị đề (EXAM-04, thiết kế mục 2.2 và 6): quyền theo vai trò, chỉ sửa đề nháp,
// chuyển trạng thái hợp lệ, chặn xuất bản khi validator còn lỗi.
import { StatusCodes } from "http-status-codes";
import { ADMIN_ROLES, REVIEW_ROLES, type Role } from "@/api/auth/roles";
import { partOfSetType } from "@/api/exams/blueprint";
import { contentSchemaBySetType } from "@/api/exams/examContentModel";
import type { ExamStatus, GroupBody } from "@/api/exams/examModel";
import { type ExamWithGroups, examRepository, type NewGroup } from "@/api/exams/examRepository";
import { hasBlockingErrors, numberQuestions, type ValidationIssue, validateExam } from "@/api/exams/validation";
import { ServiceResponse } from "@/common/models/serviceResponse";

type Actor = { id: string; role: Role };

const NOT_FOUND = "Không tìm thấy đề";
const NOT_DRAFT = "Đề không ở trạng thái nháp: trả về nháp trước khi sửa";
const FORBIDDEN = "Bạn không có quyền thực hiện thao tác này";

const notFound = () => ServiceResponse.failure(NOT_FOUND, null, StatusCodes.NOT_FOUND);
const forbidden = () => ServiceResponse.failure(FORBIDDEN, null, StatusCodes.FORBIDDEN);
const conflict = (message: string) => ServiceResponse.failure(message, null, StatusCodes.CONFLICT);

/** Chuyển trạng thái được phép và vai trò được làm. */
const TRANSITIONS: Record<ExamStatus, Partial<Record<ExamStatus, readonly Role[]>>> = {
	draft: { review: ["editor", "reviewer", "admin"] },
	review: { draft: REVIEW_ROLES, published: REVIEW_ROLES },
	published: { draft: ADMIN_ROLES },
};

function report(issues: ValidationIssue[]) {
	return {
		issues,
		errorCount: issues.filter((i) => i.severity === "error").length,
		warningCount: issues.filter((i) => i.severity === "warning").length,
	};
}

/** Đề đầy đủ cho trình sửa: nhóm theo thứ tự hiển thị, câu hỏi kèm số câu tính sẵn. */
function toDetail(exam: ExamWithGroups) {
	const numbers = new Map(numberQuestions(exam.groups).map((n) => [n.question.id, n.number]));
	return {
		id: exam.id,
		title: exam.title,
		description: exam.description,
		status: exam.status,
		createdAt: exam.createdAt.toISOString(),
		updatedAt: exam.updatedAt.toISOString(),
		publishedAt: exam.publishedAt?.toISOString() ?? null,
		groups: exam.groups.map((group) => ({
			...group,
			questions: group.questions.map((q) => ({ ...q, number: numbers.get(q.id) ?? null })),
		})),
	};
}

/** Kiểm tra nhóm gửi lên: loại đúng Part, content đúng cấu trúc (lưu bản đã chuẩn hóa). */
function parseGroup(body: GroupBody): { group: NewGroup } | { error: string } {
	if (partOfSetType(body.setType) !== body.part) {
		return { error: `Loại nhóm "${body.setType}" không thuộc Part ${body.part}` };
	}
	const parsed = contentSchemaBySetType[body.setType].safeParse(body.content);
	if (!parsed.success) {
		const first = parsed.error.issues[0];
		return {
			error: `Nội dung nhóm không hợp lệ${first ? ` (${first.path.join(".") || "content"}: ${first.message})` : ""}`,
		};
	}
	return {
		group: {
			part: body.part,
			setType: body.setType,
			content: parsed.data as Record<string, unknown>,
			questions: body.questions,
		},
	};
}

/** Đề tồn tại và đang nháp; trả lỗi phù hợp nếu không. */
async function editableExam(id: string) {
	const exam = await examRepository.findById(id);
	if (!exam) return { error: notFound() };
	if (exam.status !== "draft") return { error: conflict(NOT_DRAFT) };
	return { exam };
}

export const examService = {
	async list() {
		const rows = await examRepository.list();
		return ServiceResponse.success(
			"Danh sách đề",
			rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
		);
	},

	async create(input: { title: string; description?: string | null }, actor: Actor) {
		const created = await examRepository.create({
			title: input.title,
			description: input.description ?? null,
			createdBy: actor.id,
		});
		const exam = await examRepository.findWithGroups(created.id);
		return ServiceResponse.success("Đã tạo đề", exam ? toDetail(exam) : null, StatusCodes.CREATED);
	},

	async get(id: string) {
		const exam = await examRepository.findWithGroups(id);
		return exam ? ServiceResponse.success("Đề thi", toDetail(exam)) : notFound();
	},

	async update(id: string, input: { title?: string; description?: string | null }) {
		const { error } = await editableExam(id);
		if (error) return error;
		await examRepository.update(id, input);
		return this.get(id);
	},

	async remove(id: string, actor: Actor) {
		if (!ADMIN_ROLES.includes(actor.role)) return forbidden();
		const exam = await examRepository.findById(id);
		if (!exam) return notFound();
		await examRepository.delete(id);
		return ServiceResponse.success("Đã xóa đề", null);
	},

	async addGroup(id: string, body: GroupBody, actor: Actor) {
		const { error } = await editableExam(id);
		if (error) return error;
		const parsed = parseGroup(body);
		if ("error" in parsed) return ServiceResponse.failure(parsed.error, null, StatusCodes.BAD_REQUEST);
		await examRepository.addGroup(id, parsed.group, actor.id);
		const exam = await examRepository.findWithGroups(id);
		return ServiceResponse.success("Đã thêm nhóm câu", exam ? toDetail(exam) : null, StatusCodes.CREATED);
	},

	async replaceGroup(id: string, groupId: string, body: GroupBody) {
		const { error } = await editableExam(id);
		if (error) return error;
		const existing = await examRepository.groupInExam(id, groupId);
		if (!existing) return ServiceResponse.failure("Không tìm thấy nhóm câu trong đề", null, StatusCodes.NOT_FOUND);
		if (existing.part !== body.part) {
			return ServiceResponse.failure("Không đổi Part của nhóm đã có: xóa và thêm lại", null, StatusCodes.BAD_REQUEST);
		}
		const parsed = parseGroup(body);
		if ("error" in parsed) return ServiceResponse.failure(parsed.error, null, StatusCodes.BAD_REQUEST);
		await examRepository.replaceGroup(id, groupId, parsed.group);
		return this.get(id);
	},

	async removeGroup(id: string, groupId: string) {
		const { error } = await editableExam(id);
		if (error) return error;
		if (!(await examRepository.groupInExam(id, groupId))) {
			return ServiceResponse.failure("Không tìm thấy nhóm câu trong đề", null, StatusCodes.NOT_FOUND);
		}
		await examRepository.removeGroup(id, groupId);
		return this.get(id);
	},

	async moveGroup(id: string, groupId: string, direction: "up" | "down") {
		const { error } = await editableExam(id);
		if (error) return error;
		if (!(await examRepository.groupInExam(id, groupId))) {
			return ServiceResponse.failure("Không tìm thấy nhóm câu trong đề", null, StatusCodes.NOT_FOUND);
		}
		await examRepository.moveGroup(id, groupId, direction);
		return this.get(id);
	},

	async validation(id: string) {
		const exam = await examRepository.findWithGroups(id);
		if (!exam) return notFound();
		return ServiceResponse.success("Báo cáo kiểm tra", report(validateExam(exam)));
	},

	async changeStatus(id: string, status: ExamStatus, actor: Actor) {
		const exam = await examRepository.findWithGroups(id);
		if (!exam) return notFound();
		const from = exam.status as ExamStatus;
		const allowed = TRANSITIONS[from]?.[status];
		if (!allowed) return conflict(`Không chuyển được đề từ "${from}" sang "${status}"`);
		if (!allowed.includes(actor.role)) return forbidden();
		if (status === "published") {
			const issues = validateExam(exam);
			if (hasBlockingErrors(issues)) {
				return ServiceResponse.failure(
					"Đề còn lỗi, chưa xuất bản được",
					report(issues),
					StatusCodes.UNPROCESSABLE_ENTITY,
				);
			}
		}
		await examRepository.setStatus(id, status);
		return this.get(id);
	},
};
