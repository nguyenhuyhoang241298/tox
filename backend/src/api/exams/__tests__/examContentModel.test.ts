import { contentSchemaBySetType, speakerSchema } from "@/api/exams/examContentModel";

describe("examContentModel", () => {
	it("nhận nội dung Part 1 có ảnh", () => {
		const ok = contentSchemaBySetType.photo.safeParse({
			image: { url: "https://files.tox.io.vn/p1.jpg", source: "own", altText: "Người đàn ông đang tưới cây" },
		});
		expect(ok.success).toBe(true);
	});

	it("từ chối ảnh thiếu mô tả", () => {
		expect(contentSchemaBySetType.photo.safeParse({ image: { url: "https://x/y.jpg", source: "ai" } }).success).toBe(
			false,
		);
	});

	it("từ chối accent lạ", () => {
		expect(speakerSchema.safeParse({ role: "M", gender: "M", accent: "Vn" }).success).toBe(false);
	});

	it("Part 2 cần đúng hai giọng", () => {
		const one = contentSchemaBySetType.question_response.safeParse({
			speakers: [{ role: "W", gender: "W", accent: "Am" }],
		});
		expect(one.success).toBe(false);
	});

	it("nhận hội thoại có đồ họa", () => {
		const ok = contentSchemaBySetType.conversation.safeParse({
			speakers: [
				{ role: "M", gender: "M", accent: "Cn" },
				{ role: "W", gender: "W", accent: "Br" },
			],
			script: [
				{ speaker: "M", text: "Hi." },
				{ speaker: "W", text: "Hello." },
			],
			graphic: { type: "schedule", text: "9:00 Họp" },
		});
		expect(ok.success).toBe(true);
	});
});
