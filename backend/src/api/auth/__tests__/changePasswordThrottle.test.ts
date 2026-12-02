import { type ChangePasswordThrottle, createChangePasswordThrottle } from "@/api/auth/changePasswordThrottle";

const MINUTE = 60_000;

let t: number;
let throttle: ChangePasswordThrottle;

beforeEach(() => {
	t = 1_000_000;
	throttle = createChangePasswordThrottle({ now: () => t });
});

/** Mã lượt của một lần `begin` không bị chặn. */
function ok(result: ReturnType<ChangePasswordThrottle["begin"]>): number {
	if (result.blocked) throw new Error("bị chặn");
	return result.attempt;
}

function fail(userId: string, times: number) {
	for (let i = 0; i < times; i++) {
		throttle.end(userId, ok(throttle.begin(userId)), "failure");
	}
}

describe("bộ đếm nhập sai mật khẩu hiện tại", () => {
	it("5 lần sai thì lần thứ 6 bị chặn với retryAfter 900", () => {
		fail("u1", 5);
		expect(throttle.begin("u1")).toEqual({ blocked: true, retryAfter: 900 });
	});

	it("hết 15 phút kể từ lần sai đầu thì thử lại được", () => {
		fail("u1", 5);
		t += 15 * MINUTE + 1;
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});

	it("retryAfter tính tới lúc lần sai cũ nhất hết hạn", () => {
		fail("u1", 1);
		t += 5 * MINUTE;
		fail("u1", 4);
		expect(throttle.begin("u1")).toEqual({ blocked: true, retryAfter: 600 });
	});

	it("lần đang chạy được tính", () => {
		for (let i = 0; i < 5; i++) expect(throttle.begin("u1")).toMatchObject({ blocked: false });
		expect(throttle.begin("u1")).toMatchObject({ blocked: true });
	});

	it("lần đang chạy quá hạn thì không còn giữ chỗ", () => {
		for (let i = 0; i < 5; i++) throttle.begin("u1");
		t += 30_000;
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});

	it("lần đang chạy đã quá hạn kết thúc thì không nhả chỗ của lần khác", () => {
		const a = ok(throttle.begin("u1")); // A, t0
		t += 20_000;
		for (let i = 0; i < 4; i++) throttle.begin("u1"); // B..E, t0+20s
		t += 11_000; // A quá hạn (31s), B..E còn chạy
		throttle.end("u1", a, "aborted"); // A kết thúc muộn
		throttle.begin("u1"); // F: lượt thứ 5 hợp lệ (A đã hết hạn)
		expect(throttle.begin("u1")).toMatchObject({ blocked: true });
	});

	it("aborted trả lại lượt", () => {
		for (let i = 0; i < 5; i++) {
			throttle.end("u1", ok(throttle.begin("u1")), "aborted");
		}
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});

	it("success xóa bộ đếm", () => {
		fail("u1", 4);
		throttle.end("u1", ok(throttle.begin("u1")), "success");
		fail("u1", 4);
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});

	it("user khác không bị ảnh hưởng", () => {
		fail("u1", 5);
		expect(throttle.begin("u2")).toMatchObject({ blocked: false });
	});

	it("clear mở khóa ngay", () => {
		fail("u1", 5);
		throttle.clear("u1");
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});

	it("giới hạn số user được giữ, bỏ user cũ nhất", () => {
		throttle = createChangePasswordThrottle({ now: () => t, maxEntries: 2 });
		fail("u1", 5);
		fail("u2", 1);
		fail("u3", 1);
		expect(throttle.begin("u1")).toMatchObject({ blocked: false });
	});
});
