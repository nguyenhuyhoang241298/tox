// Kho đề của học viên: /api/v1/exams (ROOM-03, thiết kế phòng thi mục 6). Cần đăng nhập, mọi vai trò.
import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Request, type Response, type Router } from "express";
import { z } from "zod";
import { catalogService } from "@/api/catalog/catalogService";
import { STUDENT_EXAM_MODES } from "@/api/exams/studentExam";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { requireSession } from "@/common/middleware/requireSession";
import type { ServiceResponse } from "@/common/models/serviceResponse";
import { validateRequest } from "@/common/utils/httpHandlers";

export const catalogRegistry = new OpenAPIRegistry();
export const catalogRouter: Router = express.Router();

const BASE = "/api/v1/exams";
const TAGS = ["Phòng thi"];
const ExamIdParams = z.object({ id: z.string().uuid() });

const CatalogExamSchema = z
	.object({
		id: z.string().uuid(),
		title: z.string(),
		description: z.string().nullable(),
		modes: z.array(
			z.object({
				mode: z.enum(STUDENT_EXAM_MODES),
				questionCount: z.number(),
				durationMinutes: z.number(),
				parts: z.array(z.object({ part: z.number(), questionCount: z.number() })),
			}),
		),
		progress: z.object({
			inProgress: z.object({ id: z.string().uuid(), deadlineAt: z.string() }).nullable(),
			lastSubmitted: z
				.object({
					id: z.string().uuid(),
					submittedAt: z.string(),
					readingScore: z.number().nullable(),
					totalScore: z.number().nullable(),
				})
				.nullable(),
		}),
	})
	.openapi("CatalogExam");

const errors = { 401: { description: "Chưa đăng nhập" } };
catalogRegistry.registerPath({
	method: "get",
	path: BASE,
	tags: TAGS,
	summary: "Đề đang xuất bản kèm tiến độ của mình",
	responses: { ...createApiResponse(z.array(CatalogExamSchema), "Thành công"), ...errors },
});
catalogRegistry.registerPath({
	method: "get",
	path: `${BASE}/{id}`,
	tags: TAGS,
	summary: "Tổng quan một đề: chế độ làm được, số câu theo Part, thời gian",
	request: { params: ExamIdParams },
	responses: {
		...createApiResponse(CatalogExamSchema, "Thành công"),
		...errors,
		404: { description: "Không có đề, hoặc đề không còn xuất bản" },
	},
});

const send = (res: Response, response: ServiceResponse<unknown>) => {
	res.status(response.statusCode).send(response);
};
const userIdOf = (res: Response) => res.locals.session.user.id;

catalogRouter.use(requireSession);
catalogRouter.get("/", async (_req: Request, res: Response) => send(res, await catalogService.list(userIdOf(res))));
catalogRouter.get("/:id", validateRequest(z.object({ params: ExamIdParams })), async (req: Request, res: Response) =>
	send(res, await catalogService.get(userIdOf(res), String(req.params.id))),
);
