// Kho đề cho học viên (ROOM-03, thiết kế phòng thi mục 4 và 6): đề đang xuất bản (bản chụp mới nhất) kèm tiến độ
// của người đang xem. Đọc đề qua examService, lượt làm qua attemptService.
import { StatusCodes } from "http-status-codes";
import { attemptService, type ExamProgress } from "@/api/attempts/attemptService";
import { AVAILABLE_MODES, READING_DURATION_MS } from "@/api/attempts/rules";
import type { PartNumber } from "@/api/exams/blueprint";
import type { ExamVersionRow } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { toStudentExam } from "@/api/exams/studentExam";
import { ServiceResponse } from "@/common/models/serviceResponse";

const EMPTY_PROGRESS: ExamProgress = { inProgress: null, lastSubmitted: null };

function toCatalogExam(version: ExamVersionRow, progress: ExamProgress | undefined) {
	const reading = toStudentExam(version.snapshot, "reading");
	const parts = new Map<PartNumber, number>();
	for (const group of reading.groups) parts.set(group.part, (parts.get(group.part) ?? 0) + group.questions.length);
	return {
		id: version.examId ?? "",
		title: version.title,
		description: version.snapshot.description,
		modes: AVAILABLE_MODES.map((mode) => ({
			mode,
			questionCount: reading.questionCount,
			durationMinutes: READING_DURATION_MS / 60_000,
			parts: [...parts].map(([part, questionCount]) => ({ part, questionCount })),
		})),
		progress: progress ?? EMPTY_PROGRESS,
	};
}

export const catalogService = {
	async list(userId: string) {
		const [versions, progress] = await Promise.all([
			examService.publishedVersions(),
			attemptService.progressByExam(userId),
		]);
		return ServiceResponse.success(
			"Kho đề",
			versions.map((v) => toCatalogExam(v, progress.get(v.examId ?? ""))),
		);
	},

	async get(userId: string, examId: string) {
		const version = await examService.publishedVersion(examId);
		if (!version) return ServiceResponse.failure("Không tìm thấy đề", null, StatusCodes.NOT_FOUND);
		const progress = await attemptService.progressByExam(userId);
		return ServiceResponse.success("Đề thi", toCatalogExam(version, progress.get(examId)));
	},
};
