// Quy tắc lượt làm bài (ROOM-03, ROOM-04; thiết kế phòng thi mục 3.3, 4, 6, 7): mỗi đề một lượt dở, hạn giờ do
// server giữ, lượt của người khác trả 404, đáp án chỉ nhận cho câu có trong đề của lượt.
// Không có tác vụ nền: request nào chạm vào lượt đã quá hạn (đọc lượt, lưu, nộp, kết quả, kho đề, lịch sử) thì tự
// nộp lượt đó trước (lý do "timeout"), rồi mới trả lời.
// pglite trong test chỉ có một kết nối: đọc bản chụp (examService) TRƯỚC khi mở transaction, trong transaction chỉ
// dùng `tx`.
import { StatusCodes } from "http-status-codes";
import type { AnswerInput } from "@/api/attempts/attemptModel";
import { type AttemptRow, attemptRepository } from "@/api/attempts/attemptRepository";
import { isModeAvailable, isPastDeadline, READING_DURATION_MS } from "@/api/attempts/rules";
import type { ExamVersionRow } from "@/api/exams/examRepository";
import { examService } from "@/api/exams/examService";
import { type StudentExamMode, toStudentExam } from "@/api/exams/studentExam";
import { numberQuestions } from "@/api/exams/validation";
import { gradeAttempt } from "@/api/scoring/grade";
import { ServiceResponse } from "@/common/models/serviceResponse";

const NOT_FOUND = "Không tìm thấy lượt làm bài";
const notFound = () => ServiceResponse.failure(NOT_FOUND, null, StatusCodes.NOT_FOUND);
const conflict = (message: string) => ServiceResponse.failure(message, null, StatusCodes.CONFLICT);
const NOT_SUBMITTED = "Bài chưa nộp: nộp bài rồi mới xem được kết quả";

type SubmitReason = "user" | "timeout";
const modeOf = (row: AttemptRow) => row.mode as StudentExamMode;

function toSummary(row: AttemptRow, version: Pick<ExamVersionRow, "title">) {
	return {
		id: row.id,
		examId: row.examId,
		title: version.title,
		mode: modeOf(row),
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

/** Nộp và chấm lượt (lần nộp sau trả lượt đã nộp, không chấm lại). */
async function finalize(row: AttemptRow, reason: SubmitReason): Promise<AttemptRow> {
	const version = await examService.versionById(row.examVersionId);
	if (!version) throw new Error(`Lượt ${row.id} trỏ tới bản chụp không còn`);
	return attemptRepository.transaction(async (tx) => {
		const locked = await attemptRepository.lockOwned(tx, row.id, row.userId);
		if (!locked) throw new Error(`Không thấy lượt ${row.id}`);
		if (locked.status === "submitted") return locked;
		const answers = await attemptRepository.answersOf(row.id, tx);
		const grade = gradeAttempt(version.snapshot, modeOf(locked), answers);
		const now = new Date();
		return attemptRepository.markSubmitted(tx, row.id, {
			// Tự nộp: tính giờ nộp là hạn chót, không phải lúc có request tới.
			submittedAt: reason === "timeout" && locked.deadlineAt < now ? locked.deadlineAt : now,
			submitReason: reason,
			listeningCorrect: grade.listeningCorrect,
			readingCorrect: grade.readingCorrect,
			listeningScore: grade.listeningScore,
			readingScore: grade.readingScore,
			totalScore: grade.totalScore,
			scoreTableVersion: grade.scoreTableVersion,
		});
	});
}

/** Lượt dở đã quá hạn chót + 30 giây thì tự nộp; còn lại giữ nguyên. */
async function settle(row: AttemptRow): Promise<AttemptRow> {
	if (row.status === "in_progress" && isPastDeadline(row.deadlineAt, new Date())) return finalize(row, "timeout");
	return row;
}

async function ownedSettled(userId: string, id: string) {
	const row = await attemptRepository.findOwned(id, userId);
	if (!row) return undefined;
	const settled = await settle(row);
	const version = await examService.versionById(settled.examVersionId);
	return version ? { row: settled, version } : undefined;
}

async function resultOf(row: AttemptRow, version: ExamVersionRow) {
	const answers = await attemptRepository.answersOf(row.id);
	const grade = gradeAttempt(version.snapshot, modeOf(row), answers);
	return {
		...toSummary(row, version),
		submitReason: row.submitReason as SubmitReason | null,
		durationMs: (row.submittedAt ?? new Date()).getTime() - row.startedAt.getTime(),
		scoreIsEstimate: true,
		// Điểm lấy từ lượt (chấm lúc nộp), để đổi bảng quy đổi sau này không làm sai điểm cũ.
		scoreTableVersion: row.scoreTableVersion,
		listeningCorrect: row.listeningCorrect,
		readingCorrect: row.readingCorrect,
		listeningScore: row.listeningScore,
		readingScore: row.readingScore,
		totalScore: row.totalScore,
		overall: grade.overall,
		byPart: grade.byPart,
		bySkillTag: grade.bySkillTag,
	};
}

export const attemptService = {
	async start(userId: string, input: { examId: string; mode: StudentExamMode }) {
		if (!isModeAvailable(input.mode)) {
			return conflict("Đề chưa có phần nghe, hiện chỉ làm được chế độ Reading");
		}
		const version = await examService.publishedVersion(input.examId);
		if (!version) return ServiceResponse.failure("Không tìm thấy đề", null, StatusCodes.NOT_FOUND);

		const existing = await attemptRepository.findInProgress(userId, input.examId);
		if (existing) {
			const settled = await settle(existing);
			if (settled.status === "in_progress") return this.summaryOf(settled, "Đang có lượt làm dở", StatusCodes.OK);
		}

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
		const found = await ownedSettled(userId, id);
		if (!found) return notFound();
		const answers = await attemptRepository.answersOf(id);
		return ServiceResponse.success("Lượt làm bài", {
			...toSummary(found.row, found.version),
			serverNow: new Date().toISOString(),
			exam: toStudentExam(found.version.snapshot, modeOf(found.row)),
			answers,
		});
	},

	async saveAnswers(userId: string, id: string, answers: AnswerInput[]) {
		const found = await ownedSettled(userId, id);
		if (!found) return notFound();
		if (found.row.status !== "in_progress") {
			return conflict(
				found.row.submitReason === "timeout" ? "Đã hết giờ làm bài" : "Bài đã nộp, không sửa đáp án được nữa",
			);
		}
		const exam = toStudentExam(found.version.snapshot, modeOf(found.row));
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
			// Khóa lượt để lưu và nộp chạy lần lượt; kiểm tra lại trạng thái và hạn giờ trên dòng đã khóa.
			const row = await attemptRepository.lockOwned(tx, id, userId);
			if (!row) return notFound();
			if (row.status !== "in_progress") return conflict("Bài đã nộp, không sửa đáp án được nữa");
			const now = new Date();
			if (isPastDeadline(row.deadlineAt, now)) return conflict("Đã hết giờ làm bài");
			await attemptRepository.upsertAnswers(tx, id, answers);
			return ServiceResponse.success("Đã lưu", { saved: answers.length, serverNow: now.toISOString() });
		});
	},

	async submit(userId: string, id: string) {
		const row = await attemptRepository.findOwned(id, userId);
		if (!row) return notFound();
		const reason: SubmitReason =
			row.status === "in_progress" && isPastDeadline(row.deadlineAt, new Date()) ? "timeout" : "user";
		const submitted = await finalize(row, reason);
		const version = await examService.versionById(submitted.examVersionId);
		if (!version) return notFound();
		return ServiceResponse.success("Đã nộp bài", await resultOf(submitted, version));
	},

	async result(userId: string, id: string) {
		const found = await ownedSettled(userId, id);
		if (!found) return notFound();
		if (found.row.status !== "submitted") return conflict(NOT_SUBMITTED);
		return ServiceResponse.success("Kết quả", await resultOf(found.row, found.version));
	},

	/** Đáp án, giải thích, bằng chứng: chỉ sau khi nộp. */
	async review(userId: string, id: string) {
		const found = await ownedSettled(userId, id);
		if (!found) return notFound();
		if (found.row.status !== "submitted") return conflict(NOT_SUBMITTED);
		const { row, version } = found;
		const answers = await attemptRepository.answersOf(row.id);
		const grade = gradeAttempt(version.snapshot, modeOf(row), answers);
		const details = new Map(numberQuestions(version.snapshot.groups).map((n) => [n.question.id, n.question]));
		return ServiceResponse.success("Xem lại bài", {
			...toSummary(row, version),
			exam: toStudentExam(version.snapshot, modeOf(row)),
			questions: grade.questions.map((q) => {
				const source = details.get(q.questionId);
				return {
					questionId: q.questionId,
					number: q.number,
					part: q.part,
					choice: q.choice,
					answer: q.answer,
					correct: q.correct,
					explanationVi: source?.explanationVi ?? null,
					evidence: source?.extras?.evidence ?? [],
				};
			}),
		});
	},

	/** Lịch sử lượt đã nộp, mới nhất trước (tự nộp các lượt dở đã quá hạn trước). */
	async history(userId: string) {
		await this.settleAll(userId);
		const rows = await attemptRepository.listSubmitted(userId);
		const items = await Promise.all(
			rows.map(async (row) => {
				const version = await examService.versionById(row.examVersionId);
				return {
					...toSummary(row, version ?? { title: "" }),
					submitReason: row.submitReason as SubmitReason | null,
					readingCorrect: row.readingCorrect,
					readingScore: row.readingScore,
					listeningScore: row.listeningScore,
					totalScore: row.totalScore,
				};
			}),
		);
		return ServiceResponse.success("Lịch sử làm bài", items);
	},

	/** Tự nộp mọi lượt dở đã quá hạn của người này. */
	async settleAll(userId: string): Promise<AttemptRow[]> {
		const rows = await attemptRepository.listByUser(userId);
		const settled: AttemptRow[] = [];
		// Lần lượt: mỗi lần nộp là một transaction khóa dòng lượt.
		for (const row of rows) settled.push(await settle(row));
		return settled;
	},

	/** Theo từng đề: lượt dở và lượt nộp gần nhất của người này. */
	async progressByExam(userId: string): Promise<Map<string, ExamProgress>> {
		const rows = await this.settleAll(userId);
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
