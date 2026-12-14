// Adapter đọc thành tiếng (EXAM-08). Chưa gọi nhà cung cấp thật: cần tài khoản Azure AI Speech (key + region) và
// nơi lưu file (object storage). Khi có, thêm AzureTtsProvider cài interface này; kịch bản audio không phải đổi.
import type { VoiceProfile } from "@/api/exams/audio/voices";

export interface TtsProvider {
	/** Đọc `text` bằng giọng `voice`, trả âm thanh (ví dụ MP3). */
	synthesize(text: string, voice: VoiceProfile): Promise<Uint8Array>;
}

export class TtsNotConfiguredError extends Error {
	constructor() {
		super("Chưa cấu hình nhà cung cấp giọng đọc (TTS): cần tài khoản Azure AI Speech để tạo audio thật");
		this.name = "TtsNotConfiguredError";
	}
}

/** Mặc định khi chưa cấu hình: luôn báo lỗi rõ ràng thay vì tạo audio giả. */
export const stubTtsProvider: TtsProvider = {
	async synthesize() {
		throw new TtsNotConfiguredError();
	},
};
