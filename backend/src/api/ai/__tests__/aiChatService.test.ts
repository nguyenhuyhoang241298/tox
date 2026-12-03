import { AiNotConfiguredError, aiClient, openAiChatStream } from "@/api/ai/aiChatService";
import { AI_CHAT_SYSTEM_PROMPT } from "@/api/ai/systemPrompt";
import { env } from "@/common/utils/envConfig";
import { fakeAnthropic } from "@/test/fakeAnthropic";

describe("openAiChatStream", () => {
	afterEach(() => {
		aiClient.current = null;
	});

	it("gọi messages.stream với tham số cố định và signal", () => {
		const fake = fakeAnthropic();
		aiClient.current = fake.client;
		const signal = new AbortController().signal;
		const messages = [{ role: "user" as const, content: "hi" }];

		openAiChatStream(messages, signal);

		expect(fake.calls).toHaveLength(1);
		const [params, options] = fake.calls[0] as [Record<string, unknown>, { signal: AbortSignal }];
		expect(params).toEqual({
			model: env.AI_CHAT_MODEL,
			max_tokens: 4096,
			output_config: { effort: "low" },
			system: AI_CHAT_SYSTEM_PROMPT,
			messages,
		});
		expect(params).not.toHaveProperty("thinking");
		expect(params).not.toHaveProperty("temperature");
		expect(options.signal).toBe(signal);
	});

	it("ném AiNotConfiguredError khi chưa có client", () => {
		aiClient.current = null;
		expect(() => openAiChatStream([{ role: "user", content: "hi" }], new AbortController().signal)).toThrow(
			AiNotConfiguredError,
		);
	});
});
