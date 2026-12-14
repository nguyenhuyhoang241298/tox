import { buildAudioScript } from "@/api/exams/audio/audioScript";
import { stubTtsProvider, TtsNotConfiguredError } from "@/api/exams/audio/tts";
import { assignVoices, DEFAULT_VOICES, voiceCodeOf } from "@/api/exams/audio/voices";
import { LISTENING_DURATION_MS, SILENCE_MS } from "@/api/exams/blueprint";
import { estimateListeningMs } from "@/api/exams/validation";
import { parseGroupContents } from "@/api/exams/validation/parseContent";
import { firstGroup, validExam } from "./fixtures";

describe("buildAudioScript", () => {
	const exam = validExam();
	const script = buildAudioScript(exam);
	const speech = script.segments.filter((s) => s.kind === "speech");
	const silences = script.segments.filter((s) => s.kind === "silence");

	it("đề đủ 100 câu nghe: tổng thời lượng khớp ước lượng của validator và nằm trong 44–46 phút", () => {
		const { parsed } = parseGroupContents(exam.groups);
		expect(script.listeningQuestions).toBe(100);
		expect(script.totalMs).toBe(estimateListeningMs(exam.groups, (g) => parsed.get(g.id) ?? null));
		expect(script.totalMs).toBeGreaterThanOrEqual(LISTENING_DURATION_MS[0]);
		expect(script.totalMs).toBeLessThanOrEqual(LISTENING_DURATION_MS[1]);
		expect(script.targetMs).toEqual([...LISTENING_DURATION_MS]);
	});

	it("không đưa Part 5–7 vào kịch bản, mỗi Part nghe mở đầu bằng lời hướng dẫn và kết thúc bằng khoảng lặng chuyển trang", () => {
		expect(script.segments.every((s) => s.part <= 4)).toBe(true);
		for (const part of [1, 2, 3, 4]) {
			const inPart = script.segments.filter((s) => s.part === part);
			expect(inPart[0]).toMatchObject({
				kind: "speech",
				role: "narrator",
				text: expect.stringMatching(`^Part ${part}\\.`),
			});
			expect(inPart.at(-1)).toEqual({
				kind: "silence",
				part,
				questionNumber: null,
				reason: "next_page",
				durationMs: SILENCE_MS.nextPage,
			});
		}
	});

	it("đúng khoảng lặng: 5 giây sau mỗi câu Part 1–2, 8 giây sau câu Part 3–4, 12 giây sau câu đồ họa", () => {
		const silenceAfter = (n: number) => silences.find((s) => s.questionNumber === n && s.reason !== "between_turns");
		expect(silenceAfter(1)).toMatchObject({ reason: "after_question", durationMs: 5000 });
		expect(silenceAfter(31)).toMatchObject({ reason: "after_question", durationMs: 5000 });
		expect(silenceAfter(32)).toMatchObject({ reason: "after_question", durationMs: 8000 });
		// Nhóm Part 3 thứ 2 (câu 35–37): câu 36 là câu đồ họa; Part 4 nhóm đầu: câu 71
		expect(silenceAfter(36)).toMatchObject({ reason: "graphic_question", durationMs: 12000 });
		expect(silenceAfter(71)).toMatchObject({ reason: "graphic_question", durationMs: 12000 });
		const questionSilences = silences.filter((s) => s.reason === "after_question" || s.reason === "graphic_question");
		expect(questionSilences).toHaveLength(100);
	});

	it("Part 1: số câu do người dẫn đọc, 4 câu mô tả bằng giọng người đọc của nhóm", () => {
		const q1 = speech.filter((s) => s.questionNumber === 1);
		const reader = (firstGroup(exam, 1).content as { speaker: { gender: "M" | "W"; accent: "Am" } }).speaker;
		expect(q1.map((s) => s.text.slice(0, 4))).toEqual(["Numb", "(A) ", "(B) ", "(C) ", "(D) "]);
		expect(q1[0]).toMatchObject({ role: "narrator", voice: "N", text: "Number 1." });
		expect(q1.slice(1).every((s) => s.voice === voiceCodeOf(reader as never))).toBe(true);
	});

	it("Part 2: câu hỏi giọng người hỏi, 3 phản hồi giọng người đáp", () => {
		const q7 = speech.filter((s) => s.questionNumber === 7);
		const [asker, responder] = (firstGroup(exam, 2).content as { speakers: [never, never] }).speakers;
		expect(q7).toHaveLength(5);
		expect(q7[1]?.voice).toBe(voiceCodeOf(asker));
		expect(q7.slice(2).map((s) => s.voice)).toEqual(Array(3).fill(voiceCodeOf(responder)));
		expect(q7.slice(2).map((s) => s.text.slice(0, 3))).toEqual(["(A)", "(B)", "(C)"]);
	});

	it("Part 3: câu giới thiệu, lượt thoại theo giọng từng vai, 400 ms giữa các lượt, câu hỏi do người dẫn đọc", () => {
		const firstIntro = speech.find((s) => s.part === 3 && s.text.startsWith("Questions"));
		expect(firstIntro?.text).toBe("Questions 32 through 34 refer to the following conversation with three speakers.");
		const graphicIntro = speech.find((s) => s.text.startsWith("Questions 35"));
		expect(graphicIntro?.text).toBe("Questions 35 through 37 refer to the following conversation and graphic.");
		const group = firstGroup(exam, 3) as { content: { speakers: { role: string }[]; script: { speaker: string }[] } };
		const turns = speech.filter((s) => s.part === 3 && s.questionNumber === null && s.role !== "narrator").slice(0, 6);
		expect(turns.map((t) => t.role)).toEqual(group.content.script.map((t) => t.speaker));
		expect(turns.every((t) => t.voice !== "N")).toBe(true);
		const between = silences.filter((s) => s.reason === "between_turns");
		expect(between.every((s) => s.durationMs === 400)).toBe(true);
		expect(between).toHaveLength(13 * 5 + 10 * 4);
		expect(speech.find((s) => s.questionNumber === 32 && s.role === "narrator")?.text).toMatch(/^Number 32\. What is/);
	});

	it("bảng gán giọng: mỗi mã giọng dùng trong đề kèm giọng Azure, số đoạn và thời lượng", () => {
		const codes = script.voices.map((v) => v.code).sort();
		expect(codes).toEqual(["M-Am", "M-Cn", "N", "W-Au", "W-Br"]);
		const narrator = script.voices.find((v) => v.code === "N");
		expect(narrator).toMatchObject({ provider: "azure", name: DEFAULT_VOICES.N.name, locale: "en-US" });
		expect(script.voices.reduce((sum, v) => sum + v.segments, 0)).toBe(speech.length);
	});

	it("Part 4 dùng câu giới thiệu người soạn nhập nếu có", () => {
		const custom = validExam();
		(firstGroup(custom, 4).content as Record<string, unknown>).intro = "Listen to the following announcement.";
		const result = buildAudioScript(custom);
		expect(result.segments.some((s) => s.kind === "speech" && s.text === "Listen to the following announcement.")).toBe(
			true,
		);
	});

	it("đề chưa có phần nghe hoặc nội dung hỏng: không ném lỗi", () => {
		expect(buildAudioScript({ groups: [] })).toMatchObject({
			segments: [],
			totalMs: 0,
			listeningQuestions: 0,
			voices: [],
		});
		const broken = validExam();
		firstGroup(broken, 3).content = { script: "sai kiểu" };
		firstGroup(broken, 1).content = null;
		const result = buildAudioScript(broken);
		expect(result.listeningQuestions).toBe(100);
		expect(
			result.segments
				.filter((s) => s.questionNumber === 1 && s.kind === "speech")
				.every((s) => s.kind === "speech" && s.voice === "N"),
		).toBe(true);
	});
});

describe("buildAudioScript: trường hợp biên", () => {
	it("nhóm Part 3–4 không có câu hỏi: câu giới thiệu không có số câu", () => {
		const exam = validExam();
		firstGroup(exam, 4).questions = [];
		const intro = buildAudioScript(exam).segments.find(
			(s) => s.kind === "speech" && s.part === 4 && s.text.includes("refer to the following"),
		);
		expect(intro).toMatchObject({ text: expect.not.stringMatching(/Infinity/) });
	});

	it("id câu hỏi trùng giữa các nhóm: vẫn đếm đủ số câu như validator", () => {
		const exam = validExam();
		for (const group of exam.groups) for (const q of group.questions) q.id = "trung";
		expect(buildAudioScript(exam).listeningQuestions).toBe(100);
	});

	it("hai người nói trùng giới và giọng vùng trong một nhóm: người sau nhận giọng thứ hai", () => {
		const voices = assignVoices([
			{ role: "M", gender: "M", accent: "Am" },
			{ role: "W", gender: "W", accent: "Br" },
			{ role: "M2", gender: "M", accent: "Am" },
		] as never);
		expect([...voices.entries()]).toEqual([
			["M", "M-Am"],
			["W", "W-Br"],
			["M2", "M-Am-2"],
		]);
		expect(DEFAULT_VOICES["M-Am-2"].name).not.toBe(DEFAULT_VOICES["M-Am"].name);

		const exam = validExam();
		const group = firstGroup(exam, 3) as { content: { speakers: { gender: string; accent: string }[] } };
		for (const speaker of group.content.speakers) Object.assign(speaker, { gender: "W", accent: "Au" });
		const turns = buildAudioScript(exam).segments.filter(
			(s) => s.kind === "speech" && s.part === 3 && s.questionNumber === null && s.role !== "narrator",
		);
		const used = new Set(turns.slice(0, 3).map((t) => t.kind === "speech" && t.voice));
		expect(used.has("W-Au") && used.has("W-Au-2")).toBe(true);
	});
});

describe("TTS", () => {
	it("stub báo chưa cấu hình thay vì tạo audio giả", async () => {
		await expect(stubTtsProvider.synthesize("Hello", DEFAULT_VOICES["W-Am"])).rejects.toBeInstanceOf(
			TtsNotConfiguredError,
		);
	});
});
