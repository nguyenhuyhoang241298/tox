// Bảng quy đổi ƯỚC TÍNH số câu đúng → điểm 5–495 cho từng kỹ năng (ROOM-04, thiết kế phòng thi mục 7).
// ETS không công bố bảng chính thức; bảng này nội suy tuyến tính giữa vài mốc, làm tròn tới bội số 5. Màn hình phải
// ghi "điểm ước tính". Đổi mốc thì tăng SCORE_TABLE_VERSION: điểm đã lưu trên lượt cũ không đổi.

export const SCORE_TABLE_VERSION = 1;

export type Skill = "listening" | "reading";

/** [số câu đúng, điểm]; mốc đầu là 0 câu, mốc cuối là 100 câu. */
const ANCHORS: Record<Skill, readonly (readonly [number, number])[]> = {
	listening: [
		[0, 5],
		[10, 30],
		[20, 85],
		[30, 140],
		[40, 190],
		[50, 240],
		[60, 290],
		[70, 340],
		[80, 395],
		[90, 450],
		[96, 495],
		[100, 495],
	],
	reading: [
		[0, 5],
		[10, 25],
		[20, 70],
		[30, 120],
		[40, 175],
		[50, 225],
		[60, 275],
		[70, 330],
		[80, 385],
		[90, 440],
		[96, 480],
		[100, 495],
	],
};

export const QUESTIONS_PER_SKILL = 100;

function buildTable(anchors: readonly (readonly [number, number])[]): number[] {
	const table: number[] = [];
	for (let correct = 0; correct <= QUESTIONS_PER_SKILL; correct++) {
		const upper = anchors.findIndex(([c]) => c >= correct);
		const [c1, s1] = anchors[upper] ?? [QUESTIONS_PER_SKILL, 495];
		const [c0, s0] = anchors[Math.max(upper - 1, 0)] ?? [0, 5];
		const raw = c1 === c0 ? s1 : s0 + ((s1 - s0) * (correct - c0)) / (c1 - c0);
		table.push(Math.min(495, Math.max(5, Math.round(raw / 5) * 5)));
	}
	return table;
}

export const SCALE_TABLES: Record<Skill, readonly number[]> = {
	listening: buildTable(ANCHORS.listening),
	reading: buildTable(ANCHORS.reading),
};

/** Điểm ước tính của một kỹ năng từ số câu đúng (0–100, ngoài khoảng thì kẹp lại). */
export function estimateScore(skill: Skill, correct: number): number {
	const index = Math.min(QUESTIONS_PER_SKILL, Math.max(0, Math.round(correct)));
	return SCALE_TABLES[skill][index] ?? 5;
}
