import type { RawMessageStreamEvent } from "@anthropic-ai/sdk/resources/messages";
import type { RequestHandler } from "express";
import { StatusCodes } from "http-status-codes";
import { pino } from "pino";

import { AiChatRequestSchema } from "@/api/ai/aiChatModel";
import { anthropicErrorBody } from "@/api/ai/aiChatRateLimiter";
import { AiNotConfiguredError, openAiChatStream } from "@/api/ai/aiChatService";

/** Chỉ log số liệu (token, thời lượng), không bao giờ log nội dung tin nhắn. */
export const aiChatLogger = pino({ name: "ai-chat" });

const UNAVAILABLE = "Trợ lý AI tạm thời chưa sẵn sàng.";

function toSse(event: { type: string }): string {
	return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function upstreamStatus(err: unknown): number | undefined {
	const status = (err as { status?: unknown })?.status;
	return typeof status === "number" ? status : undefined;
}

export const postAiMessages: RequestHandler = async (req, res) => {
	const parsed = AiChatRequestSchema.safeParse(req.body);
	if (!parsed.success) {
		res
			.status(StatusCodes.BAD_REQUEST)
			.json(anthropicErrorBody("invalid_request_error", "Nội dung tin nhắn không hợp lệ."));
		return;
	}

	// Client ngắt kết nối giữa chừng thì hủy luôn stream upstream để khỏi tốn token.
	const controller = new AbortController();
	res.on("close", () => {
		if (!res.writableEnded) controller.abort();
	});

	let stream: ReturnType<typeof openAiChatStream>;
	try {
		stream = openAiChatStream(parsed.data.messages, controller.signal);
	} catch (err) {
		if (err instanceof AiNotConfiguredError) {
			res
				.status(StatusCodes.SERVICE_UNAVAILABLE)
				.json(anthropicErrorBody("api_error", "Trợ lý AI chưa được cấu hình."));
			return;
		}
		throw err;
	}

	const userId = res.locals.session.user.id;
	const startedAt = Date.now();
	const iterator = stream[Symbol.asyncIterator]();
	let first: IteratorResult<RawMessageStreamEvent>;
	try {
		first = await iterator.next();
	} catch (err) {
		if (!controller.signal.aborted) {
			aiChatLogger.error({ userId, status: upstreamStatus(err), phase: "before-first-event" }, "AI upstream error");
		}
		if (!res.headersSent && !res.writableEnded) {
			res.status(StatusCodes.SERVICE_UNAVAILABLE).json(anthropicErrorBody("api_error", UNAVAILABLE));
		}
		return;
	}

	res.setHeader("Content-Type", "text/event-stream");
	res.setHeader("Cache-Control", "no-cache, no-transform");
	res.setHeader("Connection", "keep-alive");
	res.setHeader("X-Accel-Buffering", "no");
	res.flushHeaders();

	let model: string | undefined;
	let inputTokens: number | undefined;
	let outputTokens: number | undefined;
	let stopReason: string | null | undefined;
	const record = (event: RawMessageStreamEvent) => {
		if (event.type === "message_start") {
			model = event.message.model;
			inputTokens = event.message.usage.input_tokens;
		} else if (event.type === "message_delta") {
			outputTokens = event.usage.output_tokens;
			stopReason = event.delta.stop_reason;
		}
	};

	try {
		let step = first;
		while (!step.done) {
			record(step.value);
			res.write(toSse(step.value));
			step = await iterator.next();
		}
	} catch (err) {
		// Lỗi do client hủy thì không còn ai để nhận event: error.
		if (!controller.signal.aborted) {
			aiChatLogger.error({ userId, status: upstreamStatus(err), phase: "mid-stream" }, "AI upstream error");
			res.write(toSse(anthropicErrorBody("api_error", UNAVAILABLE)));
		}
	}

	aiChatLogger.info(
		{
			userId,
			model,
			inputTokens,
			outputTokens,
			stopReason,
			durationMs: Date.now() - startedAt,
			aborted: controller.signal.aborted,
		},
		"AI chat done",
	);
	res.end();
};
