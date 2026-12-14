// API quản trị đề: /api/v1/admin/exams (EXAM-04, thiết kế mục 6). Chỉ vai trò soạn đề (editor, reviewer, admin).
import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router } from "express";
import { z } from "zod";
import { CONTENT_ROLES } from "@/api/auth/roles";
import { examController } from "@/api/exams/examController";
import {
	ExamBodySchema,
	ExamIdParams,
	ExamPatchSchema,
	ExamSummarySchema,
	GroupBodySchema,
	GroupIdParams,
	MoveBodySchema,
	StatusBodySchema,
	ValidationIssueSchema,
} from "@/api/exams/examModel";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { requireRole } from "@/common/middleware/requireSession";
import { validateRequest } from "@/common/utils/httpHandlers";

export const examRegistry = new OpenAPIRegistry();
export const examRouter: Router = express.Router();

const BASE = "/api/v1/admin/exams";
const TAGS = ["Quản trị đề thi"];

const ExamDetailSchema = z
	.object({
		id: z.string().uuid(),
		title: z.string(),
		description: z.string().nullable(),
		status: z.string(),
		createdAt: z.string(),
		updatedAt: z.string(),
		publishedAt: z.string().nullable(),
		groups: z.array(z.record(z.string(), z.unknown())),
	})
	.openapi("ExamDetail");

const ValidationReportSchema = z
	.object({ issues: z.array(ValidationIssueSchema), errorCount: z.number(), warningCount: z.number() })
	.openapi("ExamValidationReport");

const AudioSegmentSchema = z
	.discriminatedUnion("kind", [
		z.object({
			kind: z.literal("speech"),
			part: z.number(),
			questionNumber: z.number().nullable(),
			role: z.string().openapi({ description: '"narrator" là người dẫn' }),
			voice: z.string(),
			text: z.string(),
			durationMs: z.number(),
		}),
		z.object({
			kind: z.literal("silence"),
			part: z.number(),
			questionNumber: z.number().nullable(),
			reason: z.enum(["after_question", "graphic_question", "between_turns", "next_page"]),
			durationMs: z.number(),
		}),
	])
	.openapi("ExamAudioSegment");

const AudioScriptSchema = z
	.object({
		segments: z.array(AudioSegmentSchema),
		totalMs: z.number(),
		targetMs: z.tuple([z.number(), z.number()]),
		listeningQuestions: z.number(),
		voices: z.array(
			z.object({
				code: z.string(),
				provider: z.string(),
				name: z.string(),
				locale: z.string(),
				segments: z.number(),
				durationMs: z.number(),
			}),
		),
	})
	.openapi("ExamAudioScript");

const json = (schema: z.ZodTypeAny) => ({ content: { "application/json": { schema } } });
const commonErrors = {
	400: { description: "Dữ liệu không hợp lệ" },
	401: { description: "Chưa đăng nhập" },
	403: { description: "Không có quyền" },
	404: { description: "Không tìm thấy đề hoặc nhóm câu" },
	409: { description: "Đề không ở trạng thái cho phép thao tác này" },
};

const paths = [
	{ method: "get", path: "", summary: "Danh sách đề", response: z.array(ExamSummarySchema) },
	{ method: "post", path: "", summary: "Tạo đề nháp", body: ExamBodySchema, response: ExamDetailSchema },
	{
		method: "get",
		path: "/{id}",
		summary: "Chi tiết đề kèm nhóm câu",
		params: ExamIdParams,
		response: ExamDetailSchema,
	},
	{
		method: "patch",
		path: "/{id}",
		summary: "Sửa tiêu đề, mô tả (chỉ đề nháp)",
		params: ExamIdParams,
		body: ExamPatchSchema,
		response: ExamDetailSchema,
	},
	{ method: "delete", path: "/{id}", summary: "Xóa đề (chỉ admin)", params: ExamIdParams, response: z.null() },
	{
		method: "post",
		path: "/{id}/groups",
		summary: "Thêm nhóm câu vào cuối Part",
		params: ExamIdParams,
		body: GroupBodySchema,
		response: ExamDetailSchema,
	},
	{
		method: "put",
		path: "/{id}/groups/{groupId}",
		summary: "Thay nội dung và câu hỏi của nhóm",
		params: GroupIdParams,
		body: GroupBodySchema,
		response: ExamDetailSchema,
	},
	{
		method: "delete",
		path: "/{id}/groups/{groupId}",
		summary: "Bỏ nhóm khỏi đề",
		params: GroupIdParams,
		response: ExamDetailSchema,
	},
	{
		method: "post",
		path: "/{id}/groups/{groupId}/move",
		summary: "Đổi chỗ nhóm với nhóm kề trong cùng Part",
		params: GroupIdParams,
		body: MoveBodySchema,
		response: ExamDetailSchema,
	},
	{
		method: "get",
		path: "/{id}/validation",
		summary: "Báo cáo kiểm tra đề",
		params: ExamIdParams,
		response: ValidationReportSchema,
	},
	{
		method: "get",
		path: "/{id}/audio-script",
		summary: "Kịch bản audio phần nghe, bảng gán giọng và thời lượng ước lượng",
		params: ExamIdParams,
		response: AudioScriptSchema,
	},
	{
		method: "post",
		path: "/{id}/status",
		summary: "Chuyển trạng thái: nháp, chờ duyệt, xuất bản (422 kèm báo cáo nếu đề còn lỗi)",
		params: ExamIdParams,
		body: StatusBodySchema,
		response: ExamDetailSchema,
	},
] as const;

for (const p of paths) {
	examRegistry.registerPath({
		method: p.method,
		path: `${BASE}${p.path}`,
		tags: TAGS,
		summary: p.summary,
		request: {
			...("params" in p ? { params: p.params } : {}),
			...("body" in p ? { body: json(p.body) } : {}),
		},
		responses: {
			...createApiResponse(p.response, "Thành công"),
			...commonErrors,
			...(p.path === "/{id}/status" ? { 422: { description: "Đề còn lỗi, kèm báo cáo kiểm tra" } } : {}),
		},
	});
}

const guard = requireRole(CONTENT_ROLES);
const v = {
	exam: validateRequest(z.object({ params: ExamIdParams })),
	group: validateRequest(z.object({ params: GroupIdParams })),
	create: validateRequest(z.object({ body: ExamBodySchema })),
	patch: validateRequest(z.object({ params: ExamIdParams, body: ExamPatchSchema })),
	addGroup: validateRequest(z.object({ params: ExamIdParams, body: GroupBodySchema })),
	putGroup: validateRequest(z.object({ params: GroupIdParams, body: GroupBodySchema })),
	move: validateRequest(z.object({ params: GroupIdParams, body: MoveBodySchema })),
	status: validateRequest(z.object({ params: ExamIdParams, body: StatusBodySchema })),
};

examRouter.use(guard);
examRouter.get("/", examController.list);
examRouter.post("/", v.create, examController.create);
examRouter.get("/:id", v.exam, examController.get);
examRouter.patch("/:id", v.patch, examController.update);
examRouter.delete("/:id", v.exam, examController.remove);
examRouter.post("/:id/groups", v.addGroup, examController.addGroup);
examRouter.put("/:id/groups/:groupId", v.putGroup, examController.replaceGroup);
examRouter.delete("/:id/groups/:groupId", v.group, examController.removeGroup);
examRouter.post("/:id/groups/:groupId/move", v.move, examController.moveGroup);
examRouter.get("/:id/validation", v.exam, examController.validation);
examRouter.get("/:id/audio-script", v.exam, examController.audioScript);
examRouter.post("/:id/status", v.status, examController.changeStatus);
