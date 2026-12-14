// Bảng gán giọng mặc định (EXAM-08, thiết kế mục 2.4): mã giọng kiểu "W-Am" (giới-accent) → giọng Azure AI Speech.
// Tên giọng là mặc định đề xuất; khi cấu hình Azure thật cần kiểm tra giọng còn có ở region đã chọn.
import type { Accent, Gender } from "@/api/exams/blueprint";
import type { Speaker } from "@/api/exams/examContentModel";

/** Người dẫn (lời hướng dẫn, số câu, câu hỏi Part 3–4): một giọng Mỹ trung tính cố định cả đề. */
export const NARRATOR = "N" as const;
export type VoiceCode = `${Gender}-${Accent}` | typeof NARRATOR;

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
};

export function voiceCodeOf(speaker: Speaker | undefined): VoiceCode {
	return speaker ? `${speaker.gender}-${speaker.accent}` : NARRATOR;
}
