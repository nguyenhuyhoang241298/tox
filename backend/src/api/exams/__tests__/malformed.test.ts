// Dữ liệu đọc từ DB có thể sai kiểu (JSONB cũ, sửa tay): validateExam không được ném lỗi.
import { firstGroup, validExam } from "@/api/exams/__tests__/fixtures";
import type { ExamForValidation, GroupForValidation } from "@/api/exams/examContentModel";
import { validateExam } from "@/api/exams/validation";

const codes = (exam: ExamForValidation) => validateExam(exam).map((i) => i.code);
// biome-ignore lint/suspicious/noExplicitAny: cố ý đưa dữ liệu sai kiểu vào
const loose = (value: unknown) => value as any;

describe("validateExam với dữ liệu sai kiểu", () => {
	it("set type không thuộc Part: báo lỗi, không ném", () => {
		const exam = validExam();
		firstGroup(exam, 3).setType = "photo";
		firstGroup(exam, 4).setType = "incomplete_sentence";
		expect(codes(exam)).toContain("set_type_mismatch");
	});

	it("set type lạ hoặc Part ngoài 1–7", () => {
		const exam = validExam();
		firstGroup(exam, 5).setType = loose("cloze");
		firstGroup(exam, 6).part = loose(8);
		const issues = validateExam(exam).filter((i) => i.code === "invalid_group");
		expect(issues).toHaveLength(2);
	});

	it("lựa chọn, câu hỏi và extras sai kiểu", () => {
		const exam = validExam();
		const p2 = firstGroup(exam, 2).questions[0];
		if (p2) {
			p2.stem = loose(null);
			p2.options = loose({ A: 1, B: "Yes, I will.", C: "No, thanks." });
		}
		const p3 = firstGroup(exam, 3, 2).questions[1];
		if (p3) p3.extras = loose({ implicationQuote: 42 });
		const p5: GroupForValidation = firstGroup(exam, 5, 1);
		p5.questions = loose(null);
		const result = codes(exam);
		expect(result).toContain("invalid_question");
		expect(result).toContain("part_question_count");
	});

	it("options là null", () => {
		const exam = validExam();
		const q = firstGroup(exam, 7).questions[0];
		if (q) q.options = loose(null);
		expect(codes(exam)).toContain("invalid_question");
	});
});
