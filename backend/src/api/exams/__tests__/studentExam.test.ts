import { buildSnapshot, snapshotQuestionCount } from "@/api/exams/snapshot";
import { toStudentExam } from "@/api/exams/studentExam";
import { validExam } from "./fixtures";

const snapshot = () => buildSnapshot(validExam());

describe("buildSnapshot", () => {
	it("giữ đủ 200 câu theo thứ tự Part", () => {
		const s = snapshot();
		expect(snapshotQuestionCount(s)).toBe(200);
		expect(s.groups.map((g) => g.part)).toEqual([...s.groups.map((g) => g.part)].sort((a, b) => a - b));
	});
});

describe("toStudentExam", () => {
	it("không lộ đáp án, giải thích, kịch bản, người nói hay thông tin soạn đề", () => {
		const exam = toStudentExam(snapshot(), "full");
		const json = JSON.stringify(exam);
		for (const key of [
			"answer",
			"explanationVi",
			"extras",
			"difficulty",
			"skillTag",
			"script",
			"speakers",
			"speaker",
			"provenance",
			"talkType",
			"source",
			"license",
		]) {
			expect(json).not.toContain(`"${key}"`);
		}
		expect(json).not.toContain("Giải thích bằng tiếng Việt.");
		expect(json).not.toContain("That would be a stretch for us.");
	});

	it("Part 1–2 chỉ có chữ cái, không có chữ lựa chọn và câu hỏi", () => {
		const exam = toStudentExam(snapshot(), "full");
		const p1 = exam.groups.find((g) => g.part === 1);
		const p2 = exam.groups.find((g) => g.part === 2);
		expect(p1?.questions[0]).toMatchObject({ number: 1, stem: "", letters: ["A", "B", "C", "D"], options: null });
		expect(p1?.content).toEqual({ image: { url: "https://example.com/p1-0.jpg", altText: "Ảnh mẫu" } });
		expect(p2?.questions[0]).toMatchObject({ number: 7, stem: "", letters: ["A", "B", "C"], options: null });
		expect(p2?.content).toEqual({});
	});

	it("Part 3–7 in câu hỏi và lựa chọn; giữ đồ họa và chỗ trống Part 6", () => {
		const exam = toStudentExam(snapshot(), "full");
		const p3 = exam.groups.filter((g) => g.part === 3);
		expect(p3[0]?.questions[0]?.options).toEqual({
			A: "optA0 optA1 optA2 optA3",
			B: "optB0 optB1 optB2 optB3",
			C: "optC0 optC1 optC2 optC3",
			D: "optD0 optD1 optD2 optD3",
		});
		expect(p3[1]?.content).toEqual({ graphic: { type: "schedule", text: "9:00 Họp nhóm\n10:00 Gặp khách" } });
		const p6 = exam.groups.find((g) => g.part === 6);
		expect(p6?.content.passage?.text).toContain("{{1}}");
		expect(p6?.content.passage?.text).toContain("{{4}}");
		const lastP7 = exam.groups.at(-1);
		expect(lastP7?.content.passages).toHaveLength(3);
		expect(lastP7?.questions.at(-1)?.number).toBe(200);
	});

	it("chế độ reading chỉ có Part 5–7, giữ số câu 101–200", () => {
		const exam = toStudentExam(snapshot(), "reading");
		const numbers = exam.groups.flatMap((g) => g.questions.map((q) => q.number));
		expect(exam.questionCount).toBe(100);
		expect(new Set(exam.groups.map((g) => g.part))).toEqual(new Set([5, 6, 7]));
		expect(numbers[0]).toBe(101);
		expect(numbers.at(-1)).toBe(200);
	});

	it("content hỏng thì trả content rỗng, không ném lỗi", () => {
		const s = snapshot();
		const p6 = s.groups.find((g) => g.part === 6);
		if (!p6) throw new Error("thiếu Part 6");
		p6.content = { passage: "không phải object" };
		const exam = toStudentExam(s, "reading");
		expect(exam.groups.find((g) => g.id === p6.id)?.content).toEqual({});
	});
});
