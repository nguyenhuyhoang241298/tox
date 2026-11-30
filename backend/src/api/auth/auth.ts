import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { CLIENT_IP_HEADER } from "@/api/auth/clientIp";
import { env } from "@/common/utils/envConfig";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	basePath: "/api/v1/auth",
	secret: env.BETTER_AUTH_SECRET,
	trustedOrigins: [env.CORS_ORIGIN],
	database: drizzleAdapter(db, { provider: "pg", schema }),
	advanced: {
		database: { generateId: "uuid" },
		// IP chỉ lấy từ header do server tự đặt (xem clientIp.ts), không tin X-Forwarded-For
		ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
	},
	emailAndPassword: { enabled: true },
});
