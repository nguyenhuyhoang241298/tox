import { ACCENTS, LENGTH_TARGETS, LISTENING_DURATION_MS, type PartNumber } from "@/api/exams/blueprint";
import type { GroupForValidation, ScriptedContent, Speaker } from "@/api/exams/examContentModel";
import { estimateListeningMs } from "@/api/exams/validation/duration";
import type { NumberedQuestion } from "@/api/exams/validation/numbering";
import type { ParsedContent } from "@/api/exams/validation/parseContent";
import { containsQuote } from "@/api/exams/validation/textMatch";
import { error, type ValidationIssue, warning, wordCount } from "@/api/exams/validation/types";

const MAX_GENDER_SHARE = 0.7;
const MIN_GENDER_SAMPLE = 10;
const MIN_P2_INDIRECT = 0.3;
const MINUTE = 60_000;

function outOfRange(value: number, [min, max]: readonly [number, number]): boolean {
	return value < min || value > max;
}

/** Văn bản nguồn để kiểm câu trích hàm ý: từng lượt thoại (Part 3–4) hoặc từng văn bản (Part 6–7). */
function sourceTexts(content: Record<string, unknown> | null): string[] {
	if (!content) return [];
	const parts: string[] = [];
	const script = content.script as ScriptedContent["script"] | undefined;
	if (script) parts.push(...script.map((t) => t.text));
	const passage = content.passage as { text: string } | undefined;
	if (passage) parts.push(passage.text);
	const passages = content.passages as { text: string }[] | undefined;
	if (passages) parts.push(...passages.map((p) => p.text));
	return parts;
}

export function listeningRules(
	groups: readonly GroupForValidation[],
	parsed: ParsedContent,
	numbered: readonly NumberedQuestion[],
): ValidationIssue[] {
	const issues: ValidationIssue[] = [];
	const contentOf = (group: GroupForValidation) => parsed.get(group.id) ?? null;
	const voices: Speaker[] = [];

	for (const group of groups) {
		const content = contentOf(group);
		if (!content) continue;
		const where = { part: group.part, groupId: group.id };

		if (group.setType === "photo") {
			if (content.speaker) voices.push(content.speaker as Speaker);
			if (!content.image) issues.push(error("p1_missing_image", "Câu Part 1 chưa có ảnh", where));
			for (const q of group.questions) {
				for (const text of Object.values(q.options ?? {})) {
					if (text?.trim() && outOfRange(wordCount(text), LENGTH_TARGETS.p1Statement)) {
						issues.push(warning("length_out_of_range", "Câu mô tả Part 1 nên dài 5–10 từ", where));
						break;
					}
				}
			}
		}

		if (group.setType === "question_response") {
			const [asker, responder] = content.speakers as [Speaker, Speaker];
			voices.push(asker, responder);
			if (asker.gender === responder.gender && asker.accent === responder.accent) {
				issues.push(error("p2_same_voice", `Người hỏi và người đáp cùng giọng ${asker.gender}-${asker.accent}`, where));
			}
			for (const q of group.questions) {
				const responses = Object.values(q.options ?? {}).filter((t): t is string => !!t?.trim());
				if (
					outOfRange(wordCount(q.stem), LENGTH_TARGETS.p2Prompt) ||
					responses.some((t) => outOfRange(wordCount(t), LENGTH_TARGETS.p2Response))
				) {
					issues.push(warning("length_out_of_range", "Part 2: câu hỏi nên dài 5–12 từ, phản hồi 3–10 từ", where));
				}
			}
		}

		if (group.part === 3 || group.part === 4) {
			const { speakers, script } = content as ScriptedContent;
			voices.push(...speakers);
			const expected = group.setType === "conversation_three_speakers" ? 3 : group.part === 3 ? 2 : 1;
			if (speakers.length !== expected) {
				const hint =
					group.setType === "conversation" && speakers.length === 3 ? ": hãy chọn loại hội thoại 3 người" : "";
				issues.push(
					error(
						group.part === 3 ? "p3_speaker_count" : "p4_speaker_count",
						`Nhóm này cần ${expected} người nói, hiện có ${speakers.length}${hint}`,
						where,
					),
				);
			}
			const roles = new Set(speakers.map((s) => s.role));
			const unknown = [...new Set(script.map((t) => t.speaker).filter((role) => !roles.has(role)))];
			if (unknown.length > 0) {
				issues.push(
					error(
						"turn_unknown_speaker",
						`Lượt thoại gán cho vai không có trong danh sách: ${unknown.join(", ")}`,
						where,
					),
				);
			}
			const words = wordCount(script.map((t) => t.text).join(" "));
			const range = group.part === 3 ? LENGTH_TARGETS.p3Script : LENGTH_TARGETS.p4Script;
			if (outOfRange(words, range)) {
				issues.push(
					warning("length_out_of_range", `Kịch bản nên dài ${range[0]}–${range[1]} từ, hiện có ${words}`, where),
				);
			}
			if (group.part === 3 && outOfRange(script.length, LENGTH_TARGETS.p3Turns)) {
				issues.push(warning("p3_turn_count", `Hội thoại Part 3 nên có 4–8 lượt, hiện có ${script.length}`, where));
			}
		}
	}

	for (const { group, question, number } of numbered) {
		const where = { part: group.part, groupId: group.id, questionNumber: number };
		const content = contentOf(group);
		if (!content) continue;
		const quote = question.extras?.implicationQuote;
		if (quote?.trim() && !sourceTexts(content).some((text) => containsQuote(text, quote))) {
			issues.push(
				error(
					"implication_quote_missing",
					`Câu trích ở câu ${number} không có nguyên văn trong kịch bản/văn bản`,
					where,
				),
			);
		}
		if (question.extras?.isGraphic && !content.graphic) {
			issues.push(error("graphic_missing", `Câu ${number} là câu đồ họa nhưng nhóm chưa có đồ họa`, where));
		}
	}

	const p3 = groups.filter((g) => g.part === 3);
	if (p3.length > 0 && !p3.some((g) => g.setType === "conversation_three_speakers")) {
		issues.push(warning("p3_no_three_speakers", "Part 3 chưa có hội thoại 3 người", { part: 3 }));
	}
	for (const part of [3, 4] as const satisfies readonly PartNumber[]) {
		const inPart = numbered.filter((n) => n.group.part === part);
		if (inPart.length === 0) continue;
		if (!inPart.some((n) => n.question.extras?.isGraphic)) {
			issues.push(warning("no_graphic_question", `Part ${part} chưa có câu hỏi đồ họa`, { part }));
		}
		if (!inPart.some((n) => n.question.extras?.implicationQuote?.trim())) {
			issues.push(warning("no_implication_question", `Part ${part} chưa có câu hỏi hàm ý`, { part }));
		}
	}

	if (voices.length > 0) {
		const missing = ACCENTS.filter((accent) => !voices.some((v) => v.accent === accent));
		if (missing.length > 0) {
			issues.push(warning("accent_missing", `Phần nghe chưa có giọng ${missing.join(", ")}`));
		}
	}
	if (voices.length >= MIN_GENDER_SAMPLE) {
		const men = voices.filter((v) => v.gender === "M").length;
		const share = Math.max(men, voices.length - men) / voices.length;
		if (share > MAX_GENDER_SHARE) {
			issues.push(
				warning("gender_imbalance", `Tỉ lệ giọng nam/nữ lệch quá 70/30 (${men} nam, ${voices.length - men} nữ)`),
			);
		}
	}

	const p2 = numbered.filter((n) => n.group.part === 2);
	const tagged = p2.filter((n) => typeof n.question.extras?.isIndirect === "boolean");
	if (tagged.length > 0) {
		const indirect = p2.filter((n) => n.question.extras?.isIndirect).length;
		if (indirect / p2.length < MIN_P2_INDIRECT) {
			issues.push(
				warning("p2_indirect_low", `Part 2 có ${indirect}/${p2.length} đáp án gián tiếp, nên từ 30% trở lên`, {
					part: 2,
				}),
			);
		}
	}

	const listeningQuestions = numbered.filter((n) => n.group.part <= 4).length;
	if (listeningQuestions === 100) {
		const ms = estimateListeningMs(groups, contentOf);
		const [min, max] = LISTENING_DURATION_MS;
		if (ms < min || ms > max) {
			issues.push(
				warning("listening_duration", `Phần nghe ước lượng ${(ms / MINUTE).toFixed(1)} phút, nên trong 44–46 phút`),
			);
		}
	}

	return issues;
}
