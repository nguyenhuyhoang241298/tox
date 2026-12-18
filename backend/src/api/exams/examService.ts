// Quy tắc nghiệp vụ của API quản trị đề (EXAM-04, thiết kế mục 2.2 và 6): quyền theo vai trò, chỉ sửa đề nháp,
// chuyển trạng thái hợp lệ, chặn xuất bản khi validator còn lỗi.
import { StatusCodes } from "http-status-codes";
import { ADMIN_ROLES, CONTENT_ROLES, REVIEW_ROLES, type Role } from "@/api/auth/roles";
import { buildAudioScript } from "@/api/exams/audio/audioScript";
import { partOfSetType } from "@/api/exams/blueprint";
import { contentSchemaBySetType } from "@/api/exams/examContentModel";
import type { ExamStatus, GroupBody } from "@/api/exams/examModel";
import {
	type ExamVersionRow,
	type ExamWithGroups,
	examRepository,
	type NewGroup,
	type Tx,
} from "@/api/exams/examRepository";
import { buildSnapshot } from "@/api/exams/snapshot";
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
	draft: { review: CONTENT_ROLES },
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

type Response = ServiceResponse<unknown>;

/**
 * Sửa đề nháp trong một transaction: khóa dòng đề, kiểm tra còn nháp, rồi gọi `edit`. `edit` trả về một phản hồi
 * lỗi để dừng (transaction vẫn commit nhưng chưa ghi gì), hoặc không trả gì khi đã ghi xong.
 * Thành công: trả đề mới nhất với mã `status`.
 */
async function editDraft(id: string, edit: (tx: Tx) => Promise<Response | undefined>, status: number = StatusCodes.OK) {
	const failed = await examRepository.transaction(async (tx): Promise<Response | undefined> => {
		const exam = await examRepository.lockById(tx, id);
		if (!exam) return notFound();
		if (exam.status !== "draft") return conflict(NOT_DRAFT);
		return edit(tx);
	});
	if (failed) return failed;
	const exam = await examRepository.findWithGroups(id);
	return exam ? ServiceResponse.success("Đã lưu", toDetail(exam), status) : notFound();
}

const groupNotFound = () => ServiceResponse.failure("Không tìm thấy nhóm câu trong đề", null, StatusCodes.NOT_FOUND);
const badRequest = (message: string) => ServiceResponse.failure(message, null, StatusCodes.BAD_REQUEST);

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

	update(id: string, input: { title?: string; description?: string | null }) {
		return editDraft(id, async (tx) => {
			await examRepository.update(tx, id, input);
			return undefined;
		});
	},

	async remove(id: string, actor: Actor) {
		if (!ADMIN_ROLES.includes(actor.role)) return forbidden();
		const exam = await examRepository.findById(id);
		if (!exam) return notFound();
		await examRepository.delete(id);
		return ServiceResponse.success("Đã xóa đề", null);
	},

	addGroup(id: string, body: GroupBody, actor: Actor) {
		const parsed = parseGroup(body);
		if ("error" in parsed) return Promise.resolve(badRequest(parsed.error));
		return editDraft(
			id,
			async (tx) => {
				await examRepository.addGroup(tx, id, parsed.group, actor.id);
				return undefined;
			},
			StatusCodes.CREATED,
		);
	},

	replaceGroup(id: string, groupId: string, body: GroupBody) {
		return editDraft(id, async (tx) => {
			const existing = await examRepository.groupInExam(id, groupId, tx);
			if (!existing) return groupNotFound();
			if (existing.part !== body.part) return badRequest("Không đổi Part của nhóm đã có: xóa và thêm lại");
			const parsed = parseGroup(body);
			if ("error" in parsed) return badRequest(parsed.error);
			await examRepository.replaceGroup(tx, id, groupId, parsed.group);
			return undefined;
		});
	},

	removeGroup(id: string, groupId: string) {
		return editDraft(id, async (tx) => {
			if (!(await examRepository.groupInExam(id, groupId, tx))) return groupNotFound();
			await examRepository.removeGroup(tx, id, groupId);
			return undefined;
		});
	},

	moveGroup(id: string, groupId: string, direction: "up" | "down") {
		return editDraft(id, async (tx) => {
			if (!(await examRepository.groupInExam(id, groupId, tx))) return groupNotFound();
			await examRepository.moveGroup(tx, id, groupId, direction);
			return undefined;
		});
	},

	async validation(id: string) {
		const exam = await examRepository.findWithGroups(id);
		if (!exam) return notFound();
		return ServiceResponse.success("Báo cáo kiểm tra", report(validateExam(exam)));
	},

	/** Kịch bản audio phần nghe và thời lượng ước lượng (chưa tạo file audio). */
	async audioScript(id: string) {
		const exam = await examRepository.findWithGroups(id);
		if (!exam) return notFound();
		return ServiceResponse.success("Kịch bản audio", buildAudioScript(exam));
	},

	/**
	 * Bản chụp mới nhất của đề đang xuất bản (cho phòng thi). Đề xuất bản trước khi có exam_version thì tạo bản 1 từ
	 * nội dung hiện tại (đề đã xuất bản chỉ đọc nên đúng là nội dung đã xuất bản). Đề không ở `published`: undefined.
	 */
	async publishedVersion(examId: string): Promise<ExamVersionRow | undefined> {
		const existing = await examRepository.findById(examId);
		if (existing?.status !== "published") return undefined;
		const latest = await examRepository.latestVersion(examId);
		if (latest) return latest;
		return examRepository.transaction(async (tx) => {
			const locked = await examRepository.lockById(tx, examId);
			if (locked?.status !== "published") return undefined;
			const again = await examRepository.latestVersion(examId, tx);
			if (again) return again;
			const exam = await examRepository.findWithGroups(examId, tx);
			return exam ? examRepository.createVersion(tx, examId, buildSnapshot(exam)) : undefined;
		});
	},

	/** Bản chụp mới nhất của mọi đề đang xuất bản, cho kho đề của học viên. */
	async publishedVersions(): Promise<ExamVersionRow[]> {
		const ids = await examRepository.listPublishedIds();
		const versions = await Promise.all(ids.map((id) => this.publishedVersion(id)));
		return versions.filter((v): v is ExamVersionRow => v !== undefined);
	},

	/** Bản chụp theo id, kể cả của đề đã thôi xuất bản hay đã xóa (để làm tiếp, xem lại lượt cũ). */
	versionById(id: string): Promise<ExamVersionRow | undefined> {
		return examRepository.findVersion(id);
	},

	/** Khóa đề, kiểm tra chuyển hợp lệ và quyền; xuất bản kiểm tra đúng nội dung đang khóa rồi mới ghi. */
	async changeStatus(id: string, status: ExamStatus, actor: Actor) {
		const failed = await examRepository.transaction(async (tx): Promise<Response | undefined> => {
			const locked = await examRepository.lockById(tx, id);
			if (!locked) return notFound();
			const from = locked.status as ExamStatus;
			const allowed = TRANSITIONS[from]?.[status];
			if (!allowed) return conflict(`Không chuyển được đề từ "${from}" sang "${status}"`);
			if (!allowed.includes(actor.role)) return forbidden();
			if (status === "published") {
				const exam = await examRepository.findWithGroups(id, tx);
				const issues = exam ? validateExam(exam) : [];
				if (!exam || hasBlockingErrors(issues)) {
					return ServiceResponse.failure(
						"Đề còn lỗi, chưa xuất bản được",
						report(issues),
						StatusCodes.UNPROCESSABLE_ENTITY,
					);
				}
				// Bản chụp đúng nội dung vừa kiểm tra (ROOM-02): lượt làm bài trỏ vào đây, sửa đề sau không đổi kết quả.
				await examRepository.createVersion(tx, id, buildSnapshot(exam));
			}
			await examRepository.setStatus(tx, id, status);
			return undefined;
		});
		return failed ?? this.get(id);
	},
};
