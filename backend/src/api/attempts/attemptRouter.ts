// API lượt làm bài của học viên: /api/v1/attempts (ROOM-03, thiết kế phòng thi mục 6). Cần đăng nhập, mọi vai trò.
import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router } from "express";
import { z } from "zod";
import { attemptController } from "@/api/attempts/attemptController";
import {
	AttemptDetailSchema,
	AttemptIdParams,
	AttemptSummarySchema,
	SaveAnswersBodySchema,
	SaveAnswersResultSchema,
	StartAttemptBodySchema,
} from "@/api/attempts/attemptModel";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { requireSession } from "@/common/middleware/requireSession";
import { validateRequest } from "@/common/utils/httpHandlers";

export const attemptRegistry = new OpenAPIRegistry();
export const attemptRouter: Router = express.Router();

const BASE = "/api/v1/attempts";
const TAGS = ["Phòng thi"];
const json = (schema: z.ZodTypeAny) => ({ content: { "application/json": { schema } } });
const errors = {
	400: { description: "Dữ liệu không hợp lệ" },
	401: { description: "Chưa đăng nhập" },
	404: { description: "Không có lượt này (hoặc là của người khác)" },
};

attemptRegistry.registerPath({
	method: "post",
	path: BASE,
	tags: TAGS,
	summary: "Bắt đầu làm đề; đã có lượt dở thì trả lượt đó (200)",
	request: { body: json(StartAttemptBodySchema) },
	responses: {
		...createApiResponse(AttemptSummarySchema, "Đã tạo lượt", 201),
		...createApiResponse(AttemptSummarySchema, "Lượt làm dở sẵn có"),
		...errors,
		409: { description: "Chế độ chưa mở (full test cần audio)" },
	},
});
attemptRegistry.registerPath({
	method: "get",
	path: `${BASE}/{id}`,
	tags: TAGS,
	summary: "Đề không đáp án, đáp án đã chọn, hạn giờ và giờ server",
	request: { params: AttemptIdParams },
	responses: { ...createApiResponse(AttemptDetailSchema, "Thành công"), ...errors },
});
attemptRegistry.registerPath({
	method: "patch",
	path: `${BASE}/{id}/answers`,
	tags: TAGS,
	summary: "Lưu đáp án theo câu (gửi lại không sao)",
	request: { params: AttemptIdParams, body: json(SaveAnswersBodySchema) },
	responses: {
		...createApiResponse(SaveAnswersResultSchema, "Đã lưu"),
		...errors,
		409: { description: "Đã nộp hoặc đã hết giờ" },
	},
});

attemptRouter.use(requireSession);
attemptRouter.post("/", validateRequest(z.object({ body: StartAttemptBodySchema })), attemptController.start);
attemptRouter.get("/:id", validateRequest(z.object({ params: AttemptIdParams })), attemptController.get);
attemptRouter.patch(
	"/:id/answers",
	validateRequest(z.object({ params: AttemptIdParams, body: SaveAnswersBodySchema })),
	attemptController.saveAnswers,
);
