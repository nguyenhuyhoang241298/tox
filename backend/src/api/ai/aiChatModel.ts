import { z } from "zod";

export const AI_CHAT_MAX_MESSAGES = 20;
export const AI_CHAT_MAX_USER_CHARS = 2000;
export const AI_CHAT_MAX_ASSISTANT_CHARS = 8000;

// Độ dài tính theo chuỗi JS (UTF-16), áp dụng trên nội dung nguyên bản (chưa trim).
// "Không rỗng" nghĩa là content.trim().length > 0; content được giữ nguyên, không trim.
const MessageSchema = z
	.object({
		role: z.enum(["user", "assistant"]),
		content: z.string().refine((s) => s.trim().length > 0, "Nội dung không được rỗng"),
	})
	.superRefine((msg, ctx) => {
		const max = msg.role === "user" ? AI_CHAT_MAX_USER_CHARS : AI_CHAT_MAX_ASSISTANT_CHARS;
		if (msg.content.length > max) {
			ctx.addIssue({
				code: z.ZodIssueCode.too_big,
				type: "string",
				maximum: max,
				inclusive: true,
				path: ["content"],
				message: `Nội dung tối đa ${max} ký tự`,
			});
		}
	});

// Backend chỉ đọc `messages`; mọi trường khác bị bỏ (strip mặc định của z.object).
export const AiChatRequestSchema = z.object({
	messages: z
		.array(MessageSchema)
		.min(1)
		.max(AI_CHAT_MAX_MESSAGES)
		.superRefine((messages, ctx) => {
			if (messages[0]?.role !== "user") {
				ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tin đầu tiên phải của user" });
			}
			if (messages[messages.length - 1]?.role !== "user") {
				ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tin cuối cùng phải của user" });
			}
			for (let i = 1; i < messages.length; i++) {
				if (messages[i].role === messages[i - 1].role) {
					ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Các tin phải xen kẽ user/assistant", path: [i] });
					break;
				}
			}
		}),
});

export type AiChatRequest = z.infer<typeof AiChatRequestSchema>;
