import { firstGroup, question, validExam, words } from "@/api/exams/__tests__/fixtures";
import type { ExamForValidation, ScriptedContent } from "@/api/exams/examContentModel";
import { estimateListeningMs, hasBlockingErrors, numberQuestions, validateExam } from "@/api/exams/validation";
import { containsQuote } from "@/api/exams/validation/textMatch";

const codes = (exam: ExamForValidation) => validateExam(exam).map((i) => i.code);
const errorsOf = (exam: ExamForValidation) => validateExam(exam).filter((i) => i.severity === "error");

describe("validateExam: đề mẫu", () => {
	it("đề mẫu đầy đủ không có lỗi", () => {
		const issues = validateExam(validExam());
		expect(hasBlockingErrors(issues)).toBe(false);
		expect(issues).toEqual([]);
	});

	it("đánh số câu 1–200 theo Part và vị trí, không theo thứ tự lưu", () => {
		const exam = validExam();
		exam.groups.reverse();
		const numbered = numberQuestions(exam.groups);
		expect(numbered).toHaveLength(200);
		expect(numbered[0]?.group.part).toBe(1);
		expect(numbered[6]?.group.part).toBe(2);
		expect(numbered[31]?.group.part).toBe(3);
		expect(numbered[100]?.group.part).toBe(5);
		expect(numbered[199]?.number).toBe(200);
	});

	it("đề rỗng báo thiếu câu cho cả 7 Part và không ném lỗi", () => {
		const issues = validateExam({ title: "Đề trống", description: null, groups: [] });
		const parts = issues.filter((i) => i.code === "part_question_count").map((i) => i.part);
		expect(parts).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(issues.map((i) => i.code)).not.toContain("answer_distribution");
	});
});

describe("validateExam: cấu trúc", () => {
	it("thiếu một câu Part 5", () => {
		const exam = validExam();
		exam.groups = exam.groups.filter((g) => g !== firstGroup(exam, 5));
		const issue = validateExam(exam).find((i) => i.code === "part_question_count");
		expect(issue).toMatchObject({ severity: "error", part: 5, message: "Part 5 cần 30 câu, hiện có 29" });
	});

	it("nội dung hỏng: đúng một lỗi invalid_content cho nhóm đó", () => {
		const exam = validExam();
		const group = firstGroup(exam, 3);
		group.content = { speakers: "không phải mảng" };
		const issues = validateExam(exam).filter((i) => i.groupId === group.id && i.severity === "error");
		expect(issues.map((i) => i.code)).toEqual(["invalid_content"]);
	});

	it("set type không thuộc Part", () => {
		const exam = validExam();
		firstGroup(exam, 5).setType = "talk";
		expect(codes(exam)).toContain("set_type_mismatch");
	});

	it("nhóm Part 3 có 2 câu", () => {
		const exam = validExam();
		firstGroup(exam, 3).questions.pop();
		expect(codes(exam)).toContain("group_question_count");
	});

	it("Part 7 thiếu bộ nhiều văn bản", () => {
		const exam = validExam();
		const multi = exam.groups.find((g) => g.setType === "multiple_passages");
		if (multi) multi.setType = "single_passage";
		expect(codes(exam)).toEqual(expect.arrayContaining(["p7_single_count", "p7_multiple_count"]));
	});
});

describe("validateExam: câu hỏi", () => {
	it("Part 2 có lựa chọn D", () => {
		const exam = validExam();
		const q = firstGroup(exam, 2).questions[0];
		if (q) q.options = { ...q.options, D: "Một lựa chọn thừa ở đây" };
		expect(codes(exam)).toContain("option_count");
	});

	it("đáp án D ở Part 2", () => {
		const exam = validExam();
		const q = firstGroup(exam, 2).questions[0];
		if (q) q.answer = "D";
		const issue = validateExam(exam).find((i) => i.code === "answer_not_in_options");
		expect(issue).toMatchObject({ severity: "error", part: 2, questionNumber: 7 });
	});

	it("lựa chọn rỗng và trùng nhau", () => {
		const exam = validExam();
		const [q1, q2] = firstGroup(exam, 4).questions;
		if (q1) q1.options = { ...q1.options, B: "  " };
		if (q2) q2.options = { ...q2.options, C: q2.options.A?.toUpperCase() };
		expect(codes(exam)).toEqual(expect.arrayContaining(["option_empty", "option_duplicate"]));
	});

	it("độ dài lựa chọn chênh nhau và đáp án luôn dài nhất", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 7)) {
			for (const q of group.questions) q.options = { ...q.options, [q.answer]: words(12, "long") };
		}
		expect(codes(exam)).toEqual(expect.arrayContaining(["option_length_spread", "answer_always_longest"]));
	});

	it("thiếu giải thích gộp theo Part", () => {
		const exam = validExam();
		for (const q of firstGroup(exam, 6).questions) q.explanationVi = null;
		const issue = validateExam(exam).find((i) => i.code === "missing_explanation");
		expect(issue).toMatchObject({
			severity: "warning",
			part: 6,
			message: "Part 6: 4 câu chưa có giải thích tiếng Việt (câu 131, 132, 133, 134)",
		});
	});
});

describe("validateExam: phần nghe", () => {
	it("Part 1 chưa có ảnh", () => {
		const exam = validExam();
		firstGroup(exam, 1).content = {};
		expect(errorsOf(exam).map((i) => i.code)).toEqual(["p1_missing_image"]);
	});

	it("Part 2 người hỏi và người đáp cùng giọng", () => {
		const exam = validExam();
		const voice = { role: "W", gender: "W", accent: "Am" };
		firstGroup(exam, 2).content = { speakers: [voice, { ...voice, role: "W2" }] };
		expect(codes(exam)).toContain("p2_same_voice");
	});

	it("Part 3 chỉ có một người nói và lượt thoại của vai lạ", () => {
		const exam = validExam();
		const content = firstGroup(exam, 3, 1).content as ScriptedContent;
		content.speakers = content.speakers.slice(0, 1);
		expect(codes(exam)).toEqual(expect.arrayContaining(["p3_speaker_count", "turn_unknown_speaker"]));
	});

	it("Part 4 có hai người nói", () => {
		const exam = validExam();
		const content = firstGroup(exam, 4).content as ScriptedContent;
		content.speakers.push({ role: "X", gender: "W", accent: "Br" });
		expect(codes(exam)).toContain("p4_speaker_count");
	});

	it("câu trích hàm ý không có trong kịch bản", () => {
		const exam = validExam();
		const q = firstGroup(exam, 3, 2).questions[1];
		if (q) q.extras = { implicationQuote: "We should cancel the order." };
		expect(codes(exam)).toContain("implication_quote_missing");
	});

	it("câu trích khác dấu nháy cong và khoảng trắng vẫn khớp, khác chữ thì không", () => {
		expect(containsQuote("He said: I don't  think so.", "I don’t think so.")).toBe(true);
		expect(containsQuote("He said: I don't think so.", "i don't think so.")).toBe(false);
	});

	it("câu đồ họa nhưng nhóm không có đồ họa", () => {
		const exam = validExam();
		const q = firstGroup(exam, 4, 3).questions[0];
		if (q) q.extras = { isGraphic: true };
		expect(codes(exam)).toContain("graphic_missing");
	});

	it("cảnh báo khi Part 3 không có hội thoại 3 người, câu đồ họa, câu hàm ý", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 3)) {
			group.setType = "conversation";
			const content = group.content as ScriptedContent;
			content.speakers = content.speakers.slice(0, 2);
			content.script = content.script.map((t, i) => ({ ...t, speaker: content.speakers[i % 2]?.role ?? "M" }));
			for (const q of group.questions) q.extras = null;
		}
		expect(codes(exam)).toEqual(
			expect.arrayContaining(["p3_no_three_speakers", "no_graphic_question", "no_implication_question"]),
		);
		expect(errorsOf(exam)).toEqual([]);
	});

	it("kịch bản quá ngắn và quá ít lượt", () => {
		const exam = validExam();
		const content = firstGroup(exam, 3, 3).content as ScriptedContent;
		content.script = content.script.slice(0, 2);
		expect(codes(exam)).toEqual(expect.arrayContaining(["length_out_of_range", "p3_turn_count"]));
	});

	it("thiếu accent và lệch giới", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part <= 4)) {
			const content = group.content as { speakers?: { gender: string; accent: string }[]; speaker?: object };
			if (group.part === 1) content.speaker = { role: "M", gender: "M", accent: "Am" };
			content.speakers?.forEach((s, i) => {
				s.accent = "Am";
				s.gender = group.part === 2 && i === 1 ? "W" : "M";
			});
		}
		const issues = validateExam(exam);
		expect(issues.find((i) => i.code === "accent_missing")?.message).toBe("Phần nghe chưa có giọng Br, Cn, Au");
		expect(issues.map((i) => i.code)).toContain("gender_imbalance");
	});

	it("Part 2 ít đáp án gián tiếp khi đã gắn tag", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 2)) {
			for (const q of group.questions) q.extras = { isIndirect: false };
		}
		expect(codes(exam)).toContain("p2_indirect_low");
	});

	it("không cảnh báo gián tiếp khi chưa gắn tag", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 2)) {
			for (const q of group.questions) q.extras = null;
		}
		expect(codes(exam)).not.toContain("p2_indirect_low");
	});

	it("thời lượng ước lượng tăng theo độ dài kịch bản và câu đồ họa", () => {
		const exam = validExam();
		const contentOf = (g: { content: unknown }) => g.content as Record<string, unknown>;
		const before = estimateListeningMs(exam.groups, contentOf);
		const q = firstGroup(exam, 4, 5).questions[0];
		if (q) q.extras = { isGraphic: true };
		expect(estimateListeningMs(exam.groups, contentOf) - before).toBe(4000);
		expect(estimateListeningMs([], contentOf)).toBe(0);
	});

	it("cảnh báo thời lượng khi kịch bản Part 3–4 quá ngắn", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 3 || g.part === 4)) {
			const content = group.content as ScriptedContent;
			content.script = content.script.map((t) => ({ ...t, text: words(5) }));
		}
		expect(codes(exam)).toContain("listening_duration");
	});

	it("chỉ ước lượng thời lượng khi đủ 100 câu nghe", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 4)) {
			const content = group.content as ScriptedContent;
			content.script = content.script.map((t) => ({ ...t, text: words(5) }));
		}
		exam.groups = exam.groups.filter((g) => g !== firstGroup(exam, 1));
		expect(codes(exam)).not.toContain("listening_duration");
	});

	it("hội thoại 2 người có 3 người nói gợi ý đổi loại", () => {
		const exam = validExam();
		const group = firstGroup(exam, 3, 4);
		(group.content as ScriptedContent).speakers.push({ role: "X", gender: "W", accent: "Au" });
		expect(validateExam(exam).find((i) => i.code === "p3_speaker_count")?.message).toBe(
			"Nhóm này cần 2 người nói, hiện có 3: hãy chọn loại hội thoại 3 người",
		);
	});

	it("câu trích nối qua hai lượt thoại không tính là nguyên văn", () => {
		const exam = validExam();
		const group = firstGroup(exam, 3, 5);
		const content = group.content as ScriptedContent;
		const firstEnd = content.script[0]?.text.split(" ").at(-1);
		const secondStart = content.script[1]?.text.split(" ")[0];
		const q = group.questions[1];
		if (q) q.extras = { implicationQuote: `${firstEnd} ${secondStart}` };
		expect(codes(exam)).toContain("implication_quote_missing");
	});
});

describe("validateExam: phần đọc", () => {
	it("Part 6 chỗ trống trùng số", () => {
		const exam = validExam();
		firstGroup(exam, 6).content = { passage: { kind: "email", text: `${words(5)} {{1}} {{1}} {{3}} {{4}}` } };
		expect(codes(exam)).toContain("p6_blanks");
	});

	it("Part 7 bộ nhiều văn bản chỉ có một văn bản", () => {
		const exam = validExam();
		const multi = exam.groups.find((g) => g.setType === "multiple_passages");
		if (multi) multi.content = { passages: [{ kind: "email", text: words(50) }] };
		expect(codes(exam)).toContain("p7_passage_count");
	});

	it("câu trích hàm ý Part 7 kiểm trong văn bản", () => {
		const exam = validExam();
		const group = firstGroup(exam, 7);
		const q = group.questions[0];
		if (q) q.extras = { implicationQuote: "word3 word4" };
		expect(codes(exam)).not.toContain("implication_quote_missing");
		if (q) q.extras = { implicationQuote: "We are fully booked." };
		expect(codes(exam)).toContain("implication_quote_missing");
	});
});

describe("validateExam: phân bố đáp án và tiêu đề", () => {
	it("5 đáp án A liền nhau", () => {
		const exam = validExam();
		for (const group of exam.groups.filter((g) => g.part === 5).slice(0, 5)) {
			const q = group.questions[0];
			if (q) q.answer = "A";
		}
		const issue = validateExam(exam).find((i) => i.code === "answer_streak");
		expect(issue).toMatchObject({ severity: "warning", questionNumber: 101 });
	});

	it("Part 5 dồn đáp án vào B", () => {
		const exam = validExam();
		exam.groups
			.filter((g) => g.part === 5)
			.forEach((group, i) => {
				group.questions = [question({ answer: i % 3 === 0 ? "A" : "B", stem: words(8) })];
			});
		const issue = validateExam(exam).find((i) => i.code === "answer_distribution");
		expect(issue?.part).toBe(5);
	});

	it('"TOEIC" thiếu ® trong tiêu đề', () => {
		const exam = validExam();
		exam.title = "Đề TOEIC 01";
		expect(codes(exam)).toContain("trademark_symbol");
		exam.title = "Đề TOEIC® 01";
		expect(codes(exam)).not.toContain("trademark_symbol");
	});
});
