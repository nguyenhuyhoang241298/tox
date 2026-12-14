import type { Request, RequestHandler, Response } from "express";
import { roleOf } from "@/api/auth/roles";
import {
	ExamBodySchema,
	ExamPatchSchema,
	GroupBodySchema,
	MoveBodySchema,
	StatusBodySchema,
} from "@/api/exams/examModel";
import { examService } from "@/api/exams/examService";
import type { ServiceResponse } from "@/common/models/serviceResponse";

// validateRequest đã kiểm tra body; parse lại ở đây để lấy giá trị đã chuẩn hóa (trim, mặc định, null).

const actorOf = (res: Response) => {
	const { user } = res.locals.session;
	return { id: user.id, role: roleOf(user) };
};

const send = (res: Response, response: ServiceResponse<unknown>) => {
	res.status(response.statusCode).send(response);
};

const param = (req: Request, name: string) => String(req.params[name]);

export const examController = {
	list: async (_req, res) => send(res, await examService.list()),
	create: async (req, res) => send(res, await examService.create(ExamBodySchema.parse(req.body), actorOf(res))),
	get: async (req, res) => send(res, await examService.get(param(req, "id"))),
	update: async (req, res) => send(res, await examService.update(param(req, "id"), ExamPatchSchema.parse(req.body))),
	remove: async (req, res) => send(res, await examService.remove(param(req, "id"), actorOf(res))),
	addGroup: async (req, res) =>
		send(res, await examService.addGroup(param(req, "id"), GroupBodySchema.parse(req.body), actorOf(res))),
	replaceGroup: async (req, res) =>
		send(res, await examService.replaceGroup(param(req, "id"), param(req, "groupId"), GroupBodySchema.parse(req.body))),
	removeGroup: async (req, res) => send(res, await examService.removeGroup(param(req, "id"), param(req, "groupId"))),
	moveGroup: async (req, res) =>
		send(
			res,
			await examService.moveGroup(param(req, "id"), param(req, "groupId"), MoveBodySchema.parse(req.body).direction),
		),
	validation: async (req, res) => send(res, await examService.validation(param(req, "id"))),
	audioScript: async (req, res) => send(res, await examService.audioScript(param(req, "id"))),
	changeStatus: async (req, res) =>
		send(res, await examService.changeStatus(param(req, "id"), StatusBodySchema.parse(req.body).status, actorOf(res))),
} satisfies Record<string, RequestHandler>;
