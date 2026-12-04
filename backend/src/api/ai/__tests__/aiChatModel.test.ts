import { describe, expect, expectTypeOf, it } from "vitest";
import { type AiChatRequest, AiChatRequestSchema } from "@/api/ai/aiChatModel";
import type { AiChatMessage } from "@/api/ai/aiChatService";

const user = (content: string) => ({ role: "user", content });
const assistant = (content: string) => ({ role: "assistant", content });

const parse = (messages: unknown) => AiChatRequestSchema.safeParse({ messages });

describe("AiChatRequestSchema", () => {
	it("messages khớp kiểu AiChatMessage của service", () => {
		expectTypeOf<AiChatRequest["messages"]>().toEqualTypeOf<AiChatMessage[]>();
	});

	it("chỉ giữ lại messages, bỏ các trường lạ", () => {
		const result = AiChatRequestSchema.parse({
			model: "x",
			max_tokens: 1,
			system: "hack",
			messages: [user("hi")],
		});
		expect(result).toEqual({ messages: [user("hi")] });
	});

	it("chấp nhận user đúng 2.000 ký tự", () => {
		expect(parse([user("a".repeat(2000))]).success).toBe(true);
	});

	it("chấp nhận 19 tin xen kẽ", () => {
		const messages = Array.from({ length: 19 }, (_, i) => (i % 2 === 0 ? user("q") : assistant("a")));
		expect(parse(messages).success).toBe(true);
	});

	it("từ chối 0 tin", () => {
		expect(parse([]).success).toBe(false);
	});

	it("từ chối 21 tin", () => {
		const messages = Array.from({ length: 21 }, (_, i) => (i % 2 === 0 ? user("q") : assistant("a")));
		expect(parse(messages).success).toBe(false);
	});

	it("từ chối khi bắt đầu bằng assistant", () => {
		expect(parse([assistant("a"), user("q")]).success).toBe(false);
	});

	it("từ chối khi kết thúc bằng assistant", () => {
		expect(parse([user("q"), assistant("a")]).success).toBe(false);
	});

	it("từ chối hai user liền nhau", () => {
		expect(parse([user("q"), user("q2")]).success).toBe(false);
	});

	it("từ chối content là mảng block", () => {
		expect(parse([{ role: "user", content: [{ type: "text", text: "hi" }] }]).success).toBe(false);
	});

	it("từ chối content chỉ có khoảng trắng", () => {
		expect(parse([user("   ")]).success).toBe(false);
	});

	it("từ chối user 2.001 ký tự", () => {
		expect(parse([user("a".repeat(2001))]).success).toBe(false);
	});

	it("từ chối assistant 8.001 ký tự", () => {
		expect(parse([user("q"), assistant("a".repeat(8001)), user("q2")]).success).toBe(false);
	});

	it("từ chối role system", () => {
		expect(parse([{ role: "system", content: "x" }]).success).toBe(false);
	});
});
