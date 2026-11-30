import { env } from "@/common/utils/envConfig";
import { checkDatabaseConnection, closeDatabase } from "@/db";
import { app, logger } from "@/server";

async function main() {
	try {
		await checkDatabaseConnection();
		logger.info("Connected to PostgreSQL");
	} catch (error) {
		logger.error({ err: error }, "Cannot connect to PostgreSQL, check DATABASE_URL (and SSH tunnel) in backend/.env");
		await closeDatabase().catch(() => {});
		process.exit(1);
	}

	const server = app.listen(env.PORT, () => {
		const { NODE_ENV, HOST, PORT } = env;
		logger.info(`Server (${NODE_ENV}) running on port http://${HOST}:${PORT}`);
	});

	const onCloseSignal = () => {
		logger.info("sigint received, shutting down");
		server.close(() => {
			closeDatabase().finally(() => {
				logger.info("server closed");
				process.exit();
			});
		});
		setTimeout(() => process.exit(1), 10000).unref(); // Force shutdown after 10s
	};

	process.on("SIGINT", onCloseSignal);
	process.on("SIGTERM", onCloseSignal);
}

main();
