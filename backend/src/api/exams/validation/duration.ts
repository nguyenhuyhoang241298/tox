import {
	DIRECTIONS_MS,
	GROUP_INTRO_MS,
	LISTENING_PARTS,
	OPTION_OVERHEAD_MS,
	QUESTION_NUMBER_MS,
	SILENCE_MS,
	WPM,
} from "@/api/exams/blueprint";
import type { GroupForValidation, ScriptedContent } from "@/api/exams/examContentModel";
import { wordCount } from "@/api/exams/validation/types";

const speechMs = (text: string, wpm: number) => (wordCount(text) / wpm) * 60_000;

/**
 * Ước lượng thời lượng phần nghe (ms) từ số từ / WPM mục tiêu và khoảng lặng chuẩn. Hằng số hướng dẫn và
 * khoảng nghỉ được chỉnh để đề mẫu đúng độ dài khuyến nghị rơi vào 44–46 phút như đề thật.
 * `content` là nội dung đã parse (null nếu không hợp lệ: nhóm đó chỉ tính khoảng lặng).
 */
export function estimateListeningMs(
	groups: readonly GroupForValidation[],
	contentOf: (group: GroupForValidation) => Record<string, unknown> | null,
): number {
	let total = 0;
	for (const part of LISTENING_PARTS) {
		const inPart = groups.filter((g) => g.part === part);
		if (inPart.length === 0) continue;
		total += DIRECTIONS_MS[part] + SILENCE_MS.nextPage;
		const wpm = WPM[part];
		for (const group of inPart) {
			if (part === 1 || part === 2) {
				for (const q of group.questions) {
					const options = Object.values(q.options ?? {});
					const spoken = [q.stem, ...options].join(" ");
					total +=
						QUESTION_NUMBER_MS +
						speechMs(spoken, wpm) +
						options.length * OPTION_OVERHEAD_MS +
						SILENCE_MS.afterShortQuestion;
				}
				continue;
			}
			const content = contentOf(group) as ScriptedContent | null;
			const turns = content?.script ?? [];
			total += GROUP_INTRO_MS + speechMs(turns.map((t) => t.text).join(" "), wpm);
			total += Math.max(0, turns.length - 1) * SILENCE_MS.betweenTurns;
			for (const q of group.questions) {
				const silence = q.extras?.isGraphic ? SILENCE_MS.graphicQuestion : SILENCE_MS.afterGroupQuestion;
				total += QUESTION_NUMBER_MS + speechMs(q.stem, wpm) + silence;
			}
		}
	}
	return Math.round(total);
}
