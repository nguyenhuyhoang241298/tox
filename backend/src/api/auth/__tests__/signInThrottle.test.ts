import { createSignInThrottle } from "@/api/auth/signInThrottle";

const EMAIL = "a@x.com";

let t = 0;
const now = () => t;

function fail(throttle: ReturnType<typeof createSignInThrottle>, email = EMAIL) {
	expect(throttle.begin(email)).toEqual({ blocked: false });
	throttle.end(email, "failure");
}

describe("createSignInThrottle", () => {
	beforeEach(() => {
		t = 0;
	});

	it("first four failures are not throttled", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("backoff after 5th..9th failure", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle);
		for (let k = 5; k <= 9; k++) {
			fail(throttle);
			const wait = 2 ** (k - 5);
			expect(throttle.begin(EMAIL)).toEqual({ blocked: "throttled", retryAfter: wait });
			t += wait * 1000;
		}
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("10th failure locks for 15 minutes", () => {
		const locked = createSignInThrottle({ now });
		for (let k = 1; k <= 10; k++) {
			fail(locked);
			if (k < 10) t += 2 ** Math.max(0, k - 5) * 1000;
		}
		expect(locked.begin(EMAIL)).toEqual({ blocked: "locked", retryAfter: 900 });
		t += 899_000;
		expect(locked.begin(EMAIL)).toEqual({ blocked: "locked", retryAfter: 1 });
		t += 1_000;
		expect(locked.begin(EMAIL)).toEqual({ blocked: false });
		locked.end(EMAIL, "aborted");
		for (let i = 0; i < 4; i++) fail(locked);
		expect(locked.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("a late failure while locked is not carried past the lock", () => {
		const throttle = createSignInThrottle({ now });
		for (let k = 1; k <= 9; k++) {
			fail(throttle);
			t += 2 ** Math.max(0, k - 5) * 1000;
		}
		// Lần thử này bị kẹt quá 30 giây, trong lúc đó lần thử khác sai lần thứ 10 và khóa email
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
		t += 30_000;
		fail(throttle);
		expect(throttle.begin(EMAIL)).toMatchObject({ blocked: "locked" });
		throttle.end(EMAIL, "failure");
		t += 900_000;
		for (let i = 0; i < 4; i++) fail(throttle);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("failures older than 15 minutes reset", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle);
		t += 900_001;
		for (let i = 0; i < 4; i++) fail(throttle);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("success clears", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle);
		for (let i = 0; i < 5; i++) {
			t += 20_000;
			fail(throttle);
		}
		throttle.end(EMAIL, "success");
		for (let i = 0; i < 4; i++) fail(throttle);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("clear clears", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle);
		for (let i = 0; i < 5; i++) {
			t += 20_000;
			fail(throttle);
		}
		throttle.clear(EMAIL);
		for (let i = 0; i < 4; i++) fail(throttle);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("aborted does not count", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 10; i++) {
			expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
			throttle.end(EMAIL, "aborted");
		}
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("parallel attempts on fresh email: only 5 pass", () => {
		const throttle = createSignInThrottle({ now });
		const results = Array.from({ length: 20 }, () => throttle.begin(EMAIL));
		expect(results.filter((r) => r.blocked === false)).toHaveLength(5);
		expect(results.filter((r) => r.blocked !== false)).toEqual(
			Array.from({ length: 15 }, () => ({ blocked: "throttled", retryAfter: 1 })),
		);
	});

	it("stale in-flight expires", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 5; i++) throttle.begin(EMAIL);
		expect(throttle.begin(EMAIL)).toEqual({ blocked: "throttled", retryAfter: 1 });
		t += 30_000;
		expect(throttle.begin(EMAIL)).toEqual({ blocked: false });
	});

	it("email is normalized", () => {
		const throttle = createSignInThrottle({ now });
		for (let i = 0; i < 4; i++) fail(throttle, i % 2 ? " A@X.com " : "a@x.com");
		fail(throttle, " A@X.com ");
		expect(throttle.begin("a@x.com")).toMatchObject({ blocked: "throttled" });
	});

	it("maxEntries evicts oldest unlocked entry", () => {
		const throttle = createSignInThrottle({ now, maxEntries: 2 });
		for (let k = 1; k <= 10; k++) {
			fail(throttle, "a@x.com");
			if (k < 10) t += 2 ** Math.max(0, k - 5) * 1000;
		}
		fail(throttle, "b@x.com");
		fail(throttle, "c@x.com");
		expect(throttle.begin("a@x.com")).toMatchObject({ blocked: "locked" });
		// b đã bị bỏ nên đếm lại từ 0: 4 lần sai nữa vẫn không bị chờ.
		for (let i = 0; i < 4; i++) fail(throttle, "b@x.com");
		expect(throttle.begin("b@x.com")).toEqual({ blocked: false });
	});
});
