import { e2eSeedRefusal } from "../e2eSeedGuard";

describe("e2eSeedRefusal", () => {
	it("refuses without the explicit opt-in", () => {
		expect(e2eSeedRefusal({ NODE_ENV: "development" })).toMatch(/E2E_SEED=1/);
		expect(e2eSeedRefusal({ NODE_ENV: "development", E2E_SEED: "true" })).toMatch(/E2E_SEED=1/);
	});

	it("refuses in production or when NODE_ENV is unset (envConfig default)", () => {
		expect(e2eSeedRefusal({ E2E_SEED: "1", NODE_ENV: "production" })).toMatch(/production/);
		expect(e2eSeedRefusal({ E2E_SEED: "1" })).toMatch(/production/);
		expect(e2eSeedRefusal({ E2E_SEED: "1", NODE_ENV: "" })).toMatch(/production/);
	});

	it("allows opt-in outside production", () => {
		expect(e2eSeedRefusal({ E2E_SEED: "1", NODE_ENV: "development" })).toBeNull();
		expect(e2eSeedRefusal({ E2E_SEED: "1", NODE_ENV: "test" })).toBeNull();
	});
});
