// Kịch bản audio phần nghe (EXAM-08, thiết kế mục 2.4). Hàm thuần: từ các nhóm Part 1–4 dựng danh sách đoạn
// lời nói và khoảng lặng theo trình tự đề nghe (lời hướng dẫn, số câu, lựa chọn, khoảng lặng 5/8/12 giây).
// Thời lượng lời nói ước lượng theo số từ / WPM của Part, cùng công thức với `estimateListeningMs`.
// Lời hướng dẫn tự viết, không chép của ETS.

import {
	assignVoices,
	DEFAULT_VOICES,
	NARRATOR,
	NARRATOR_ROLE,
	type VoiceCode,
	voiceCodeOf,
} from "@/api/exams/audio/voices";
import {
	DIRECTIONS_MS,
	GROUP_INTRO_MS,
	LISTENING_DURATION_MS,
	LISTENING_PARTS,
	OPTION_OVERHEAD_MS,
	type PartNumber,
	QUESTION_NUMBER_MS,
	SILENCE_MS,
	WPM,
} from "@/api/exams/blueprint";
import type { ExamForValidation, ScriptedContent, Speaker } from "@/api/exams/examContentModel";
import { numberQuestions, orderGroups } from "@/api/exams/validation/numbering";
import { parseGroupContents } from "@/api/exams/validation/parseContent";
import { sanitizeGroups } from "@/api/exams/validation/sanitize";
import { wordCount } from "@/api/exams/validation/types";

type ListeningPart = 1 | 2 | 3 | 4;

export type SilenceReason = "after_question" | "graphic_question" | "between_turns" | "next_page";

export type AudioSegment =
	| {
			kind: "speech";
			part: PartNumber;
			questionNumber: number | null;
			/** Vai trong kịch bản ("N" là người dẫn). */
			role: string;
			voice: VoiceCode;
			text: string;
			durationMs: number;
	  }
	| {
			kind: "silence";
			part: PartNumber;
			questionNumber: number | null;
			reason: SilenceReason;
			durationMs: number;
	  };

export type VoiceUsage = {
	code: VoiceCode;
	provider: string;
	name: string;
	locale: string;
	segments: number;
	durationMs: number;
};

export type AudioScript = {
	segments: AudioSegment[];
	/** Tổng thời lượng ước lượng (ms). */
	totalMs: number;
	/** Khoảng mục tiêu khi đủ 100 câu nghe (ms). */
	targetMs: [number, number];
	listeningQuestions: number;
	voices: VoiceUsage[];
};

const DIRECTIONS: Record<ListeningPart, string> = {
	1: "Part 1. You will see a photograph and hear four statements about it. The statements are spoken only once and are not printed. Choose the statement that best describes the photograph.",
	2: "Part 2. You will hear a question or statement followed by three responses. They are spoken only once and are not printed. Choose the best response.",
	3: "Part 3. You will hear conversations between two or more people and answer three questions about each one. The conversations are spoken only once.",
	4: "Part 4. You will hear short talks given by a single speaker and answer three questions about each one. The talks are spoken only once.",
};

const speechMs = (text: string, part: ListeningPart) => (wordCount(text) / WPM[part]) * 60_000;

function introText(setType: string, numbers: readonly number[], hasGraphic: boolean): string {
	const kind =
		setType === "talk"
			? "talk"
			: setType === "conversation_three_speakers"
				? "conversation with three speakers"
				: "conversation";
	const which =
		numbers.length > 0
			? `Questions ${Math.min(...numbers)} through ${Math.max(...numbers)}`
			: "The following questions";
	return `${which} refer to the following ${kind}${hasGraphic ? " and graphic" : ""}.`;
}

export function buildAudioScript(exam: Pick<ExamForValidation, "groups">): AudioScript {
	const groups = orderGroups(sanitizeGroups(exam.groups).groups).filter((g) => g.part <= 4);
	const { parsed } = parseGroupContents(groups);
	// Khóa theo chính đối tượng câu hỏi: id dự phòng của dữ liệu hỏng có thể trùng giữa các nhóm
	const numberOf = new Map(numberQuestions(groups).map((n) => [n.question, n.number]));
	const raw: { segment: AudioSegment; ms: number }[] = [];

	const speech = (
		part: ListeningPart,
		questionNumber: number | null,
		role: string,
		voice: VoiceCode,
		text: string,
		ms: number,
	) =>
		raw.push({
			segment: { kind: "speech", part, questionNumber, role, voice, text, durationMs: Math.round(ms) },
			ms,
		});
	const silence = (part: ListeningPart, questionNumber: number | null, reason: SilenceReason, ms: number) =>
		raw.push({ segment: { kind: "silence", part, questionNumber, reason, durationMs: ms }, ms });
	const narrate = (part: ListeningPart, n: number | null, text: string, ms: number) =>
		speech(part, n, NARRATOR_ROLE, NARRATOR, text, ms);

	for (const part of LISTENING_PARTS) {
		const inPart = groups.filter((g) => g.part === part);
		if (inPart.length === 0) continue;
		narrate(part, null, DIRECTIONS[part], DIRECTIONS_MS[part]);

		for (const group of inPart) {
			const content = parsed.get(group.id) ?? null;
			const questions = [...group.questions].sort((a, b) => a.position - b.position);

			if (part === 1 || part === 2) {
				const speakers = (content?.speakers as Speaker[] | undefined) ?? [];
				const asker = part === 1 ? (content?.speaker as Speaker | undefined) : speakers[0];
				const responder = part === 1 ? asker : speakers[1];
				const voices = assignVoices(speakers);
				const voiceFor = (speaker: Speaker | undefined) =>
					part === 2 && speaker ? (voices.get(speaker.role) ?? voiceCodeOf(speaker)) : voiceCodeOf(speaker);
				for (const q of questions) {
					const n = numberOf.get(q) ?? null;
					narrate(part, n, `Number ${n}.`, QUESTION_NUMBER_MS);
					if (q.stem.trim()) {
						speech(part, n, asker?.role ?? NARRATOR_ROLE, voiceFor(asker), q.stem, speechMs(q.stem, part));
					}
					const options = Object.entries(q.options ?? {}).sort(([a], [b]) => a.localeCompare(b));
					for (const [letter, text] of options) {
						speech(
							part,
							n,
							responder?.role ?? NARRATOR_ROLE,
							voiceFor(responder),
							`(${letter}) ${text ?? ""}`,
							speechMs(text ?? "", part) + OPTION_OVERHEAD_MS,
						);
					}
					silence(part, n, "after_question", SILENCE_MS.afterShortQuestion);
				}
				continue;
			}

			const scripted = content as ScriptedContent | null;
			const voiceOf = assignVoices(scripted?.speakers ?? []);
			const numbers = questions.flatMap((q) => numberOf.get(q) ?? []);
			const intro =
				(part === 4 && typeof content?.intro === "string" && content.intro.trim()) ||
				introText(group.setType, numbers, !!scripted?.graphic);
			narrate(part, null, intro, GROUP_INTRO_MS);
			const turns = scripted?.script ?? [];
			turns.forEach((turn, index) => {
				if (index > 0) silence(part, null, "between_turns", SILENCE_MS.betweenTurns);
				speech(part, null, turn.speaker, voiceOf.get(turn.speaker) ?? NARRATOR, turn.text, speechMs(turn.text, part));
			});
			for (const q of questions) {
				const n = numberOf.get(q) ?? null;
				narrate(part, n, `Number ${n}. ${q.stem}`.trim(), QUESTION_NUMBER_MS + speechMs(q.stem, part));
				const graphic = q.extras?.isGraphic === true;
				silence(
					part,
					n,
					graphic ? "graphic_question" : "after_question",
					graphic ? SILENCE_MS.graphicQuestion : SILENCE_MS.afterGroupQuestion,
				);
			}
		}
		silence(part, null, "next_page", SILENCE_MS.nextPage);
	}

	const usage = new Map<VoiceCode, VoiceUsage>();
	for (const { segment } of raw) {
		if (segment.kind !== "speech") continue;
		const profile = DEFAULT_VOICES[segment.voice];
		const entry = usage.get(segment.voice) ?? { ...profile, segments: 0, durationMs: 0 };
		entry.segments += 1;
		entry.durationMs += segment.durationMs;
		usage.set(segment.voice, entry);
	}

	return {
		segments: raw.map((r) => r.segment),
		totalMs: Math.round(raw.reduce((sum, r) => sum + r.ms, 0)),
		targetMs: [...LISTENING_DURATION_MS],
		listeningQuestions: numberOf.size,
		voices: [...usage.values()],
	};
}
