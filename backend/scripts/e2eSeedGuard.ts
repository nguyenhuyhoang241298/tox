// Chặn seed E2E chạy nhầm vào DB thật. Seed tạo user e2e@tox.test đã xác minh với mật khẩu mặc định công khai
// trong repo, nên chạy trên DB dùng chung/production là mở cửa sau. Không thể dựa vào host trong DATABASE_URL:
// DB trên VPS cũng đi qua SSH tunnel ở 127.0.0.1 (xem .env.template). Vì vậy phải bật rõ E2E_SEED=1 (job CI và
// web/e2e/helpers.ts đặt sẵn) và NODE_ENV khác production (envConfig coi NODE_ENV trống là production).

/** Trả câu lỗi nếu không được seed, `null` nếu được. */
export function e2eSeedRefusal(env: Record<string, string | undefined>): string | null {
	if (env.E2E_SEED !== "1") {
		return "Từ chối seed E2E: chưa đặt E2E_SEED=1. Chỉ chạy trên Postgres local hoặc của CI, không bao giờ trên DB trên VPS (kể cả qua SSH tunnel).";
	}
	if ((env.NODE_ENV || "production") === "production") {
		return "Từ chối seed E2E: NODE_ENV đang là production (hoặc chưa đặt). Đặt NODE_ENV=development và chỉ chạy trên Postgres local hoặc của CI.";
	}
	return null;
}
