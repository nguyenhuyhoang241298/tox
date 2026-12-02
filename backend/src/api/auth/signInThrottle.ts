export type SignInOutcome = "failure" | "success" | "aborted";

export type BeginResult = { blocked: false } | { blocked: "throttled" | "locked"; retryAfter: number };

export interface SignInThrottle {
	/** Kiểm tra và giữ chỗ một lần thử. Bị chặn thì không giữ chỗ. */
	begin(email: string): BeginResult;
	/** Kết thúc một lần thử đã giữ chỗ: sai (`failure`), đúng (`success`) hoặc lỗi khác (`aborted`, không tính là sai). */
	end(email: string, outcome: SignInOutcome): void;
	/** Xóa hẳn bộ đếm của email (đặt lại mật khẩu thành công). */
	clear(email: string): void;
}

interface Entry {
	failures: number;
	lastFailureAt: number;
	lockedUntil: number;
	/** Mốc `begin` của các lần thử đang chạy, cũ nhất ở đầu. */
	inFlight: number[];
}

const WINDOW_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;
const FREE_ATTEMPTS = 5;
const LOCK_FAILURES = 10;

/**
 * Bộ đếm đăng nhập sai theo email (chuẩn hóa trim + lowercase), lưu trong bộ nhớ.
 * Từ lần sai thứ 5 phải chờ 2^(sai-5) giây; sai lần thứ 10 thì khóa 15 phút.
 * Lần thử đang chạy được tính như đã sai, và từ lần thứ 5 trở đi chỉ một lần chạy tại một thời điểm,
 * nên một loạt request song song trên email mới lọt tối đa 5 lần.
 */
export function createSignInThrottle({
	// Đọc Date.now lúc gọi (không giữ tham chiếu lúc import) để test giả được đồng hồ của singleton
	now = () => Date.now(),
	maxEntries = 100_000,
	inFlightTtlMs = 30_000,
}: {
	now?: () => number;
	maxEntries?: number;
	inFlightTtlMs?: number;
} = {}): SignInThrottle {
	// Map giữ thứ tự chèn: entry cũ nhất ở đầu.
	const entries = new Map<string, Entry>();
	let lastSweepAt = now();

	const normalize = (email: string) => email.trim().toLowerCase();

	/** Bỏ mốc in-flight quá hạn, hết khóa, và xóa entry không còn mang thông tin. Trả entry còn hiệu lực. */
	function refresh(key: string, t: number): Entry | undefined {
		const entry = entries.get(key);
		if (!entry) return undefined;
		while (entry.inFlight.length > 0 && t - (entry.inFlight[0] as number) >= inFlightTtlMs) entry.inFlight.shift();
		if (entry.lockedUntil <= t) entry.lockedUntil = 0;
		const unlocked = entry.lockedUntil === 0;
		const stale = entry.failures > 0 && t - entry.lastFailureAt > WINDOW_MS;
		if (unlocked && entry.inFlight.length === 0 && (stale || entry.failures === 0)) {
			entries.delete(key);
			return undefined;
		}
		return entry;
	}

	function sweep(t: number) {
		if (t - lastSweepAt < SWEEP_INTERVAL_MS) return;
		lastSweepAt = t;
		for (const key of [...entries.keys()]) refresh(key, t);
	}

	function create(key: string, t: number): Entry {
		if (entries.size >= maxEntries) {
			// Bỏ entry cũ nhất không khóa; nếu tất cả đều đang khóa thì chấp nhận vượt trần.
			for (const [k, e] of entries) {
				if (e.lockedUntil <= t) {
					entries.delete(k);
					break;
				}
			}
		}
		const entry: Entry = { failures: 0, lastFailureAt: 0, lockedUntil: 0, inFlight: [] };
		entries.set(key, entry);
		return entry;
	}

	return {
		begin(email) {
			const key = normalize(email);
			const t = now();
			sweep(t);
			const entry = refresh(key, t);
			if (entry) {
				if (entry.lockedUntil > t) {
					return { blocked: "locked", retryAfter: Math.ceil((entry.lockedUntil - t) / 1000) };
				}
				if (entry.failures + entry.inFlight.length >= FREE_ATTEMPTS) {
					if (entry.inFlight.length > 0) return { blocked: "throttled", retryAfter: 1 };
					const waitUntil = entry.lastFailureAt + 2 ** (entry.failures - FREE_ATTEMPTS) * 1000;
					if (t < waitUntil) return { blocked: "throttled", retryAfter: Math.ceil((waitUntil - t) / 1000) };
				}
			}
			(entry ?? create(key, t)).inFlight.push(t);
			return { blocked: false };
		},

		end(email, outcome) {
			const key = normalize(email);
			const t = now();
			sweep(t);
			if (outcome === "success") {
				entries.delete(key);
				return;
			}
			const entry = refresh(key, t);
			// Mốc in-flight đã hết hạn thì không còn gì để trừ (không trừ âm).
			entry?.inFlight.shift();
			if (outcome === "aborted") {
				if (entry) refresh(key, t);
				return;
			}
			const target = entry ?? create(key, t);
			// Lần sai về muộn khi đang khóa: khóa đã tính đủ, không để dư 1 lần sai sau khi hết khóa.
			if (target.lockedUntil > t) return;
			target.failures += 1;
			target.lastFailureAt = t;
			if (target.failures >= LOCK_FAILURES) {
				target.lockedUntil = t + LOCK_MS;
				target.failures = 0;
			}
		},

		clear(email) {
			entries.delete(normalize(email));
		},
	};
}

export const signInThrottle: SignInThrottle = createSignInThrottle();
