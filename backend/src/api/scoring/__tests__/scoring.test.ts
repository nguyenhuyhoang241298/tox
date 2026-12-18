import { validExam } from "@/api/exams/sampleExam";
import { buildSnapshot } from "@/api/exams/snapshot";
import { numberQuestions } from "@/api/exams/validation";
import { gradeAttempt } from "@/api/scoring/grade";
import { estimateScore, SCALE_TABLES } from "@/api/scoring/scaleTable";

describe("bảng quy đổi ước tính", () => {
	it.each(["listening", "reading"] as const)("%s: 0 câu là 5, 100 câu là 495, không giảm, bội số 5", (skill) => {
		const table = SCALE_TABLES[skill];
		expect(table).toHaveLength(101);
		expect(table[0]).toBe(5);
		expect(table[100]).toBe(495);
		for (let i = 1; i < table.length; i++) expect(table[i]).toBeGreaterThanOrEqual(table[i - 1] ?? 0);
		for (const score of table) expect(score % 5).toBe(0);
	});

	it("ngoài khoảng thì kẹp lại", () => {
		expect(estimateScore("reading", -3)).toBe(5);
		expect(estimateScore("reading", 130)).toBe(495);
	});
});

describe("chấm lượt", () => {
	const snapshot = buildSnapshot({ title: "Đề", description: null, groups: validExam().groups });
	const numbered = numberQuestions(snapshot.groups);
	const reading = numbered.filter((n) => n.group.part >= 5);

	it("Reading đúng hết: 100 câu đúng, 495, không có điểm nghe và điểm tổng", () => {
		const grade = gradeAttempt(
			snapshot,
			"reading",
			reading.map((n) => ({ questionId: n.question.id, choice: n.question.answer })),
		);
		expect(grade.questions).toHaveLength(100);
		expect(grade.overall).toEqual({ correct: 100, wrong: 0, blank: 0, total: 100 });
		expect(grade).toMatchObject({ readingCorrect: 100, readingScore: 495, listeningScore: null, totalScore: null });
		expect(grade.byPart.map((p) => [p.part, p.total])).toEqual([
			[5, 30],
			[6, 16],
			[7, 54],
		]);
	});

	it("đúng, sai, bỏ trống tính riêng; đáp án của Part 1–4 không tính trong chế độ Reading", () => {
		const [first, second] = reading;
		const wrong = first?.question.answer === "A" ? "B" : "A";
		const answers = [
			{ questionId: first?.question.id ?? "", choice: wrong },
			{ questionId: second?.question.id ?? "", choice: second?.question.answer ?? "" },
			{ questionId: numbered[0]?.question.id ?? "", choice: numbered[0]?.question.answer ?? "" },
		];
		const grade = gradeAttempt(snapshot, "reading", answers);
		expect(grade.overall).toEqual({ correct: 1, wrong: 1, blank: 98, total: 100 });
		expect(grade.readingCorrect).toBe(1);
		expect(grade.questions[0]).toMatchObject({ number: 101, choice: wrong, correct: false });
		expect(grade.bySkillTag.reduce((sum, t) => sum + t.total, 0)).toBeLessThanOrEqual(100);
	});

	it("full test: điểm tổng là nghe cộng đọc", () => {
		const grade = gradeAttempt(
			snapshot,
			"full",
			numbered.map((n) => ({ questionId: n.question.id, choice: n.question.answer })),
		);
		expect(grade).toMatchObject({ listeningCorrect: 100, readingCorrect: 100, totalScore: 990 });
	});
});
