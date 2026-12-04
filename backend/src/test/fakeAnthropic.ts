import type { RawMessageStreamEvent } from "@anthropic-ai/sdk/resources/messages";

import type { aiClient } from "@/api/ai/aiChatService";

type FakeOptions = {
	events?: RawMessageStreamEvent[];
	/** Ném lỗi này ngay khi bắt đầu đọc stream, trước sự kiện đầu tiên. */
	failBeforeFirst?: Error;
	/** Ném lỗi sau khi đã phát chừng này sự kiện. */
	failAfter?: number;
	/** Sau sự kiện đầu thì chờ tới khi signal bị abort. */
	hold?: boolean;
	/** Chờ tới khi signal bị abort ngay từ trước sự kiện đầu tiên (rồi kết thúc stream). */
	holdBeforeFirst?: boolean;
};

const usage = { input_tokens: 10, output_tokens: 0 };

/** Một câu trả lời "Xin chào" đủ chuỗi sự kiện từ message_start tới message_stop. */
export const DEFAULT_EVENTS = [
	{
		type: "message_start",
		message: {
			id: "msg_fake",
			type: "message",
			role: "assistant",
			model: "claude-haiku-5-5",
			content: [],
			stop_reason: null,
			stop_sequence: null,
			usage,
		},
	},
	{ type: "content_block_start", index: 0, content_block: { type: "text", text: "", citations: null } },
	{ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Xin chào" } },
	{ type: "content_block_stop", index: 0 },
	{
		type: "message_delta",
		delta: { stop_reason: "end_turn", stop_sequence: null },
		usage: { output_tokens: 3 },
	},
	{ type: "message_stop" },
] as unknown as RawMessageStreamEvent[];

/** Anthropic giả cho test: không bao giờ gọi mạng. */
export function fakeAnthropic(opts: FakeOptions = {}) {
	const events = opts.events ?? DEFAULT_EVENTS;
	const calls: unknown[] = [];
	let aborted = false;

	const client: NonNullable<(typeof aiClient)["current"]> = {
		messages: {
			stream: (params: unknown, options?: { signal?: AbortSignal }) => {
				calls.push([params, options]);
				const signal = options?.signal;
				if (signal?.aborted) aborted = true;
				signal?.addEventListener("abort", () => {
					aborted = true;
				});
				return {
					async *[Symbol.asyncIterator]() {
						if (opts.failBeforeFirst) throw opts.failBeforeFirst;
						if (opts.holdBeforeFirst) {
							await new Promise<void>((resolve) => {
								if (signal?.aborted) return resolve();
								signal?.addEventListener("abort", () => resolve());
							});
							throw new Error("aborted");
						}
						for (const [i, event] of events.entries()) {
							if (opts.failAfter !== undefined && i === opts.failAfter) throw new Error("fake stream failure");
							yield event;
							if (opts.hold && i === 0) {
								await new Promise<void>((resolve) => {
									if (signal?.aborted) return resolve();
									signal?.addEventListener("abort", () => resolve());
								});
								return;
							}
						}
					},
					finalMessage: async () => ({ ...(events[0] as { message: object }).message }),
					abort: () => {
						aborted = true;
					},
				};
			},
		},
	} as never;

	return { client, calls, wasAborted: () => aborted };
}
