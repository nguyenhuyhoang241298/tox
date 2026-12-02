export type ChangePasswordOutcome = "failure" | "success" | "aborted";

/** `attempt`: mã của lần đã giữ chỗ, truyền lại cho `end` để nhả đúng lần đó. */
export type ChangePasswordBegin = { blocked: false; attempt: number } | { blocked: true; retryAfter: number };

export interface ChangePasswordThrottle {
	/** Kiểm tra và giữ chỗ một lần đổi mật khẩu. Bị chặn thì không giữ chỗ. */
	begin(userId: string): ChangePasswordBegin;
	/** Kết thúc lần `attempt` đã giữ chỗ: sai mật khẩu hiện tại (`failure`), đổi được (`success`) hoặc lỗi khác (`aborted`). */
	end(userId: string, attempt: number, outcome: ChangePasswordOutcome): void;
	/** Xóa hẳn bộ đếm của user. */
	clear(userId: string): void;
}

interface Entry {
	/** Mốc các lần sai còn trong cửa sổ, cũ nhất ở đầu. */
	failures: number[];
	/** Các lần đang chạy (mã + mốc `begin`), cũ nhất ở đầu. */
	inFlight: { attempt: number; at: number }[];
}

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 5;

/**
 * Bộ đếm nhập sai mật khẩu hiện tại khi đổi mật khẩu, theo userId, lưu trong bộ nhớ (restart thì về 0, xem AUTH-52).
 * Tối đa 5 lần sai trong cửa sổ trượt 15 phút. Lần đang chạy được tính như đã sai, nên một loạt request song song
 * cũng chỉ đoán được tối đa 5 lần. Tách riêng với `signInThrottle`: kẻ đã có phiên không làm khóa được đăng nhập
 * của chủ tài khoản.
 */
export function createChangePasswordThrottle({
	// Đọc Date.now lúc gọi để test giả được đồng hồ của singleton
	now = () => Date.now(),
	inFlightTtlMs = 30_000,
	maxEntries = 100_000,
}: {
	now?: () => number;
	inFlightTtlMs?: number;
	maxEntries?: number;
} = {}): ChangePasswordThrottle {
	// Map giữ thứ tự chèn: entry cũ nhất ở đầu
	const entries = new Map<string, Entry>();
	let nextAttempt = 1;

	/** Bỏ mốc quá hạn; xóa entry rỗng. Trả entry còn hiệu lực. */
	function refresh(userId: string, t: number): Entry | undefined {
		const entry = entries.get(userId);
		if (!entry) return undefined;
		while (entry.failures.length > 0 && t - (entry.failures[0] as number) > WINDOW_MS) entry.failures.shift();
		while (entry.inFlight.length > 0 && t - (entry.inFlight[0] as { at: number }).at >= inFlightTtlMs)
			entry.inFlight.shift();
		if (entry.failures.length === 0 && entry.inFlight.length === 0) {
			entries.delete(userId);
			return undefined;
		}
		return entry;
	}

	function create(userId: string): Entry {
		if (entries.size >= maxEntries) {
			const oldest = entries.keys().next();
			if (!oldest.done) entries.delete(oldest.value);
		}
		const entry: Entry = { failures: [], inFlight: [] };
		entries.set(userId, entry);
		return entry;
	}

	return {
		begin(userId) {
			const t = now();
			const entry = refresh(userId, t);
			if (entry && entry.failures.length + entry.inFlight.length >= MAX_FAILURES) {
				const oldestFailure = entry.failures[0];
				const retryAfter =
					oldestFailure === undefined
						? Math.ceil(inFlightTtlMs / 1000)
						: Math.max(1, Math.ceil((oldestFailure + WINDOW_MS - t) / 1000));
				return { blocked: true, retryAfter };
			}
			const attempt = nextAttempt++;
			(entry ?? create(userId)).inFlight.push({ attempt, at: t });
			return { blocked: false, attempt };
		},

		end(userId, attempt, outcome) {
			const t = now();
			if (outcome === "success") {
				entries.delete(userId);
				return;
			}
			const entry = refresh(userId, t);
			// Chỉ nhả đúng lần này; lần đã hết hạn thì không còn gì để nhả (không đụng tới lần khác đang chạy)
			if (entry) entry.inFlight = entry.inFlight.filter((f) => f.attempt !== attempt);
			if (outcome === "failure") (entry ?? create(userId)).failures.push(t);
			else refresh(userId, t);
		},

		clear(userId) {
			entries.delete(userId);
		},
	};
}

export const changePasswordThrottle: ChangePasswordThrottle = createChangePasswordThrottle();
