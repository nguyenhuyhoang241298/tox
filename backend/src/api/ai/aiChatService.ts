import Anthropic from "@anthropic-ai/sdk";
import type { MessageStream } from "@anthropic-ai/sdk/lib/MessageStream";

import { AI_CHAT_SYSTEM_PROMPT } from "@/api/ai/systemPrompt";
import { env } from "@/common/utils/envConfig";

export type AiChatMessage = { role: "user" | "assistant"; content: string };

/** Chưa cấu hình ANTHROPIC_API_KEY (dev/test); route chat trả 503. */
export class AiNotConfiguredError extends Error {
	constructor() {
		super("ANTHROPIC_API_KEY chưa được cấu hình");
		this.name = "AiNotConfiguredError";
	}
}

/** Client Anthropic dùng chung; test gán `aiClient.current` bằng bản giả để không gọi API thật. */
export const aiClient: { current: Pick<Anthropic, "messages"> | null } = {
	current: env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null,
};

/** Mở stream trả lời chat. Không gửi thinking/temperature/prefill/cache_control (Haiku 5.5 từ chối hoặc không cần). */
export function openAiChatStream(messages: AiChatMessage[], signal: AbortSignal): MessageStream {
	const client = aiClient.current;
	if (!client) throw new AiNotConfiguredError();
	return client.messages.stream(
		{
			model: env.AI_CHAT_MODEL,
			max_tokens: 4096,
			output_config: { effort: "low" },
			system: AI_CHAT_SYSTEM_PROMPT,
			messages,
		},
		{ signal },
	);
}
