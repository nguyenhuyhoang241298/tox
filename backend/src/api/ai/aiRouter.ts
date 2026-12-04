import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router } from "express";
import { z } from "zod";

import { postAiMessages } from "@/api/ai/aiChatController";
import { AiChatRequestSchema } from "@/api/ai/aiChatModel";
import { createAiChatRateLimiters } from "@/api/ai/aiChatRateLimiter";
import { requireSession } from "@/common/middleware/requireSession";
import { env } from "@/common/utils/envConfig";

export const aiRegistry = new OpenAPIRegistry();
export const aiRouter: Router = express.Router();

const ErrorBodySchema = z.object({
	type: z.literal("error"),
	error: z.object({ type: z.string(), message: z.string() }),
});

const errorResponse = (description: string) => ({
	description,
	content: { "application/json": { schema: ErrorBodySchema } },
});

aiRegistry.registerPath({
	method: "post",
	path: "/api/v1/ai/v1/messages",
	tags: ["AI"],
	summary: "Chat với trợ lý AI (relay SSE theo định dạng Anthropic Messages)",
	request: { body: { content: { "application/json": { schema: AiChatRequestSchema } } } },
	responses: {
		200: {
			description: "Luồng sự kiện Server-Sent Events của Anthropic Messages",
			content: { "text/event-stream": { schema: z.string() } },
		},
		400: errorResponse("Nội dung tin nhắn không hợp lệ"),
		401: { description: "Chưa đăng nhập" },
		429: errorResponse("Gửi quá nhiều tin nhắn"),
		503: errorResponse("Trợ lý AI chưa cấu hình hoặc tạm thời không sẵn sàng"),
	},
});

aiRouter.post(
	"/v1/messages",
	requireSession,
	...createAiChatRateLimiters({
		per10Min: env.AI_CHAT_RATE_LIMIT_PER_10_MIN,
		daily: env.AI_CHAT_DAILY_LIMIT,
	}),
	postAiMessages,
);
