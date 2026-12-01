export interface EmailLimiter {
	/** Ghi nhận một lần dùng của email; trả `false` nếu đã hết lượt trong cửa sổ (khi đó không ghi nhận thêm). */
	allow(email: string): boolean;
}

/**
 * Giới hạn số lần theo email (chuẩn hóa trim + lowercase), lưu trong bộ nhớ.
 * Mỗi lần gọi bỏ các mốc quá `windowMs` và xóa khóa rỗng để Map không phình.
 */
export function createEmailLimiter({
	max,
	windowMs,
	now = Date.now,
}: {
	max: number;
	windowMs: number;
	now?: () => number;
}): EmailLimiter {
	const hits = new Map<string, number[]>();
	return {
		allow(email) {
			const key = email.trim().toLowerCase();
			const t = now();
			for (const [k, times] of hits) {
				const recent = times.filter((time) => t - time <= windowMs);
				if (recent.length === 0) hits.delete(k);
				else hits.set(k, recent);
			}
			const times = hits.get(key) ?? [];
			if (times.length >= max) return false;
			times.push(t);
			hits.set(key, times);
			return true;
		},
	};
}
