import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		coverage: {
			exclude: ["**/node_modules/**", "**/index.ts, ", "vite.config.mts"],
		},
		// Pool chỉ kết nối khi có query, nên test không cần DB thật
		env: {
			DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/tox_test",
			BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
			BETTER_AUTH_URL: "http://localhost:8080",
			TRUST_PROXY: "1",
			HIBP_ENABLED: "false",
			// Bật provider Google trong test; endpoint token của Google được giả lập (src/test/googleStub.ts)
			GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
			GOOGLE_CLIENT_SECRET: "test-google-secret",
		},
		globals: true,
		restoreMocks: true,
		setupFiles: ["./src/test/setup.ts"],
	},
	plugins: [tsconfigPaths()],
});
