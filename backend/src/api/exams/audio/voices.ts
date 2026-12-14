// Bảng gán giọng mặc định (EXAM-08, thiết kế mục 2.4): mã giọng kiểu "W-Am" (giới-accent) → giọng Azure AI Speech.
// Tên giọng là mặc định đề xuất; khi cấu hình Azure thật cần kiểm tra giọng còn có ở region đã chọn.
import type { Accent, Gender } from "@/api/exams/blueprint";
import type { Speaker } from "@/api/exams/examContentModel";

/** Người dẫn (lời hướng dẫn, số câu, câu hỏi Part 3–4): một giọng Mỹ trung tính cố định cả đề. */
export const NARRATOR = "N" as const;
/** Vai của người dẫn trong kịch bản (khác vai "N" mà form dùng cho người đọc Part 1 và người nói Part 4). */
export const NARRATOR_ROLE = "narrator" as const;
/** Mã "-2" là giọng thứ hai cùng giới và giọng vùng, dùng khi một nhóm có hai người nói trùng giới và giọng vùng. */
export type VoiceCode = `${Gender}-${Accent}` | `${Gender}-${Accent}-2` | typeof NARRATOR;

export type VoiceProfile = {
	code: VoiceCode;
	provider: "azure";
	/** Tên giọng của nhà cung cấp, ví dụ "en-US-JennyNeural". */
	name: string;
	locale: string;
};

const azure = (code: VoiceCode, locale: string, name: string): VoiceProfile => ({
	code,
	provider: "azure",
	name: `${locale}-${name}Neural`,
	locale,
});

export const DEFAULT_VOICES: Record<VoiceCode, VoiceProfile> = {
	N: azure("N", "en-US", "Davis"),
	"M-Am": azure("M-Am", "en-US", "Guy"),
	"W-Am": azure("W-Am", "en-US", "Jenny"),
	"M-Br": azure("M-Br", "en-GB", "Ryan"),
	"W-Br": azure("W-Br", "en-GB", "Sonia"),
	"M-Cn": azure("M-Cn", "en-CA", "Liam"),
	"W-Cn": azure("W-Cn", "en-CA", "Clara"),
	"M-Au": azure("M-Au", "en-AU", "William"),
	"W-Au": azure("W-Au", "en-AU", "Natasha"),
	"M-Am-2": azure("M-Am-2", "en-US", "Andrew"),
	"W-Am-2": azure("W-Am-2", "en-US", "Aria"),
	"M-Br-2": azure("M-Br-2", "en-GB", "Thomas"),
	"W-Br-2": azure("W-Br-2", "en-GB", "Libby"),
	// Azure chỉ có hai giọng en-CA: giọng thứ hai mượn giọng Mỹ gần nhất
	"M-Cn-2": azure("M-Cn-2", "en-US", "Brandon"),
	"W-Cn-2": azure("W-Cn-2", "en-US", "Amber"),
	"M-Au-2": azure("M-Au-2", "en-AU", "Darren"),
	"W-Au-2": azure("W-Au-2", "en-AU", "Annette"),
};

export function voiceCodeOf(speaker: Speaker | undefined): VoiceCode {
	return speaker ? `${speaker.gender}-${speaker.accent}` : NARRATOR;
}

/**
 * Gán giọng cho các vai trong một nhóm: vai thứ hai trở đi trùng giới và giọng vùng với vai trước nhận giọng "-2"
 * để người nghe phân biệt được. Từ vai trùng thứ ba trở đi vẫn dùng "-2" (Azure không đủ giọng cho mọi vùng).
 */
export function assignVoices(speakers: readonly Speaker[]): Map<string, VoiceCode> {
	const used = new Set<string>();
	const result = new Map<string, VoiceCode>();
	for (const speaker of speakers) {
		const base = voiceCodeOf(speaker) as `${Gender}-${Accent}`;
		result.set(speaker.role, used.has(base) ? `${base}-2` : base);
		used.add(base);
	}
	return result;
}
