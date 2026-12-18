// Luật thời gian và chế độ của phòng thi (ROOM-03, thiết kế phòng thi mục 3.1, 3.3).
import type { StudentExamMode } from "@/api/exams/studentExam";

/** Chế độ học viên chọn được lúc này. `full` mở khi có audio thật (ROOM-08). */
export const AVAILABLE_MODES = ["reading"] as const satisfies readonly StudentExamMode[];

/** Thời gian làm phần Reading. */
export const READING_DURATION_MS = 75 * 60_000;

/** Cho trễ vì mạng chậm: server vẫn nhận đáp án tới hạn chót + 30 giây. */
export const DEADLINE_GRACE_MS = 30_000;

export function isModeAvailable(mode: StudentExamMode): boolean {
	return (AVAILABLE_MODES as readonly StudentExamMode[]).includes(mode);
}

export function isPastDeadline(deadlineAt: Date, now: Date): boolean {
	return now.getTime() > deadlineAt.getTime() + DEADLINE_GRACE_MS;
}
