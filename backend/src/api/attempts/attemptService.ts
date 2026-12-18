// Quy tắc lượt làm bài (ROOM-03, thiết kế phòng thi mục 3.3, 4, 6): mỗi đề một lượt dở, hạn giờ do server giữ,
// lượt của người khác trả 404, đáp án chỉ nhận cho câu có trong đề của lượt.
// Tự nộp khi quá hạn và chấm điểm thuộc ROOM-04: tới lúc đó lượt quá hạn vẫn ở in_progress nhưng không nhận đáp án.
import { StatusCodes } from "http-status-codes";
import type { AnswerInput } from "@/api/attempts/attemptModel";
import { type AttemptRow, attemptRepository } from "@/api/attempts/attemptRepository";
import { isModeAvailable, isPastDeadline, READING_DURATION_MS } from "@/api/attempts/rules";
import type { ExamVersionRow } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { type StudentExamMode, toStudentExam } from "@/api/exams/studentExam";
import { ServiceResponse } from "@/common/models/serviceResponse";

const NOT_FOUND = "Không tìm thấy lượt làm bài";
const notFound = () => ServiceResponse.failure(NOT_FOUND, null, StatusCodes.NOT_FOUND);
const conflict = (message: string) => ServiceResponse.failure(message, null, StatusCodes.CONFLICT);

function toSummary(row: AttemptRow, version: Pick<ExamVersionRow, "title">) {
	return {
		id: row.id,
		examId: row.examId,
		title: version.title,
		mode: row.mode as StudentExamMode,
		status: row.status as "in_progress" | "submitted",
		startedAt: row.startedAt.toISOString(),
		deadlineAt: row.deadlineAt.toISOString(),
		submittedAt: row.submittedAt?.toISOString() ?? null,
	};
}

/** Lượt dở và lượt nộp gần nhất của một đề, cho kho đề. */
export type ExamProgress = {
	inProgress: { id: string; deadlineAt: string } | null;
	lastSubmitted: { id: string; submittedAt: string; readingScore: number | null; totalScore: number | null } | null;
};

export const attemptService = {
	async start(userId: string, input: { examId: string; mode: StudentExamMode }) {
		if (!isModeAvailable(input.mode)) {
			return conflict("Đề chưa có phần nghe, hiện chỉ làm được chế độ Reading");
		}
		const version = await examService.publishedVersion(input.examId);
		if (!version) return ServiceResponse.failure("Không tìm thấy đề", null, StatusCodes.NOT_FOUND);

		const existing = await attemptRepository.findInProgress(userId, input.examId);
		if (existing) return this.summaryOf(existing, "Đang có lượt làm dở", StatusCodes.OK);

		const now = new Date();
		const created = await attemptRepository.createIfNoneInProgress({
			userId,
			startedAt: now,
			sectionStartedAt: now,
			examId: input.examId,
			examVersionId: version.id,
			mode: input.mode,
			section: "reading",
			deadlineAt: new Date(now.getTime() + READING_DURATION_MS),
		});
		if (created) return ServiceResponse.success("Bắt đầu làm bài", toSummary(created, version), StatusCodes.CREATED);
		// Bấm hai lần cùng lúc: lần kia đã tạo lượt.
		const raced = await attemptRepository.findInProgress(userId, input.examId);
		return raced
			? this.summaryOf(raced, "Đang có lượt làm dở", StatusCodes.OK)
			: conflict("Chưa tạo được lượt, thử lại");
	},

	async summaryOf(row: AttemptRow, message: string, statusCode: number) {
		const version = await examService.versionById(row.examVersionId);
		return ServiceResponse.success(message, toSummary(row, version ?? { title: "" }), statusCode);
	},

	async get(userId: string, id: string) {
		const row = await attemptRepository.findOwned(id, userId);
		if (!row) return notFound();
		const version = await examService.versionById(row.examVersionId);
		if (!version) return notFound();
		const answers = await attemptRepository.answersOf(id);
		return ServiceResponse.success("Lượt làm bài", {
			...toSummary(row, version),
			serverNow: new Date().toISOString(),
			exam: toStudentExam(version.snapshot, row.mode as StudentExamMode),
			answers,
		});
	},

	async saveAnswers(userId: string, id: string, answers: AnswerInput[]) {
		// Đọc đề trước khi mở transaction: bản chụp không đổi, và không giữ khóa lâu.
		const current = await attemptRepository.findOwned(id, userId);
		if (!current) return notFound();
		const version = await examService.versionById(current.examVersionId);
		if (!version) return notFound();
		const exam = toStudentExam(version.snapshot, current.mode as StudentExamMode);
		const lettersById = new Map(exam.groups.flatMap((g) => g.questions.map((q) => [q.id, q.letters] as const)));
		const invalid = answers.filter((a) => {
			const letters = lettersById.get(a.questionId);
			return !letters || (a.choice !== null && !letters.includes(a.choice));
		});
		if (invalid.length > 0) {
			return ServiceResponse.failure(
				"Có câu không thuộc đề này hoặc lựa chọn không hợp lệ",
				{ questionIds: invalid.map((a) => a.questionId) },
				StatusCodes.BAD_REQUEST,
			);
		}

		return attemptRepository.transaction(async (tx) => {
			// Khóa lượt để lưu và nộp (ROOM-04) chạy lần lượt; kiểm tra trạng thái và hạn giờ trên dòng đã khóa.
			const row = await attemptRepository.lockOwned(tx, id, userId);
			if (!row) return notFound();
			if (row.status !== "in_progress") return conflict("Bài đã nộp, không sửa đáp án được nữa");
			const now = new Date();
			if (isPastDeadline(row.deadlineAt, now)) return conflict("Đã hết giờ làm bài");
			await attemptRepository.upsertAnswers(tx, id, answers);
			return ServiceResponse.success("Đã lưu", { saved: answers.length, serverNow: now.toISOString() });
		});
	},

	/** Theo từng đề: lượt dở và lượt nộp gần nhất của người này. */
	async progressByExam(userId: string): Promise<Map<string, ExamProgress>> {
		const rows = await attemptRepository.listByUser(userId);
		const result = new Map<string, ExamProgress>();
		for (const row of rows) {
			if (!row.examId) continue;
			const entry = result.get(row.examId) ?? { inProgress: null, lastSubmitted: null };
			if (row.status === "in_progress" && !entry.inProgress) {
				entry.inProgress = { id: row.id, deadlineAt: row.deadlineAt.toISOString() };
			}
			if (row.status === "submitted" && row.submittedAt) {
				const prev = entry.lastSubmitted;
				if (!prev || prev.submittedAt < row.submittedAt.toISOString()) {
					entry.lastSubmitted = {
						id: row.id,
						submittedAt: row.submittedAt.toISOString(),
						readingScore: row.readingScore,
						totalScore: row.totalScore,
					};
				}
			}
			result.set(row.examId, entry);
		}
		return result;
	},
};
