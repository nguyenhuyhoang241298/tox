import type { Request, RequestHandler, Response } from "express";
import { SaveAnswersBodySchema, StartAttemptBodySchema } from "@/api/attempts/attemptModel";
import { attemptService } from "@/api/attempts/attemptService";
import type { ServiceResponse } from "@/common/models/serviceResponse";

// validateRequest đã kiểm tra body; parse lại để lấy giá trị đã chuẩn hóa (mặc định).

const userIdOf = (res: Response) => res.locals.session.user.id;
const send = (res: Response, response: ServiceResponse<unknown>) => {
	res.status(response.statusCode).send(response);
};
const param = (req: Request, name: string) => String(req.params[name]);

export const attemptController = {
	start: async (req, res) =>
		send(res, await attemptService.start(userIdOf(res), StartAttemptBodySchema.parse(req.body))),
	get: async (req, res) => send(res, await attemptService.get(userIdOf(res), param(req, "id"))),
	saveAnswers: async (req, res) =>
		send(
			res,
			await attemptService.saveAnswers(userIdOf(res), param(req, "id"), SaveAnswersBodySchema.parse(req.body).answers),
		),
	submit: async (req, res) => send(res, await attemptService.submit(userIdOf(res), param(req, "id"))),
	result: async (req, res) => send(res, await attemptService.result(userIdOf(res), param(req, "id"))),
	review: async (req, res) => send(res, await attemptService.review(userIdOf(res), param(req, "id"))),
	history: async (_req, res) => send(res, await attemptService.history(userIdOf(res))),
} satisfies Record<string, RequestHandler>;
