// Chạy backend ở local, tự mở SSH tunnel tới PostgreSQL trên VPS nếu cần.
//
// - DB_SSH_HOST (trong .env) là tên host trong ~/.ssh/config, ví dụ `tox-vps` có
//   `LocalForward 5433 127.0.0.1:5432`. Để trống thì không mở tunnel (ví dụ dùng Postgres local).
// - Cổng tunnel lấy từ DATABASE_URL. Nếu cổng đó đã mở sẵn (tunnel cũ, DBeaver...) thì dùng lại
//   và khi thoát không đóng nó; chỉ đóng tunnel do script này mở.
import { spawn } from "node:child_process";
import net from "node:net";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const sshHost = process.env.DB_SSH_HOST?.trim();
const databaseUrl = process.env.DATABASE_URL;
const TUNNEL_TIMEOUT_MS = 20_000;

const log = (msg) => console.log(`[dev] ${msg}`);

const isPortOpen = (host, port) =>
	new Promise((resolve) => {
		const socket = net.connect(port, host);
		socket.once("connect", () => {
			socket.end();
			resolve(true);
		});
		socket.once("error", () => resolve(false));
	});

const waitForPort = async (host, port, timeoutMs, isAlive) => {
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		if (!isAlive()) throw new Error("SSH tunnel đã thoát trước khi mở được cổng");
		if (await isPortOpen(host, port)) return;
		await new Promise((r) => setTimeout(r, 300));
	}
	throw new Error(`Tunnel không mở được cổng ${port} sau ${timeoutMs / 1000}s`);
};

let tunnel = null;
let api = null;
let closing = false;

function cleanup(code) {
	if (closing) return;
	closing = true;
	api?.kill();
	tunnel?.kill();
	process.exit(code);
}

process.on("SIGINT", () => cleanup(0));
process.on("SIGTERM", () => cleanup(0));

if (sshHost) {
	if (!databaseUrl) {
		console.error("[dev] Thiếu DATABASE_URL trong backend/.env");
		process.exit(1);
	}
	const { hostname, port } = new URL(databaseUrl);
	const dbHost = hostname === "localhost" ? "127.0.0.1" : hostname;
	const dbPort = Number(port || 5432);

	if (await isPortOpen(dbHost, dbPort)) {
		log(`Cổng ${dbPort} đã mở sẵn, dùng lại tunnel hiện có`);
	} else {
		log(`Đang mở SSH tunnel tới ${sshHost} (cổng local ${dbPort})...`);
		tunnel = spawn("ssh", ["-N", "-o", "ExitOnForwardFailure=yes", sshHost], { stdio: "inherit" });
		let tunnelAlive = true;
		tunnel.on("exit", (code) => {
			tunnelAlive = false;
			if (closing) return;
			console.error(`[dev] SSH tunnel đã đóng (code ${code})`);
			cleanup(1);
		});
		try {
			await waitForPort(dbHost, dbPort, TUNNEL_TIMEOUT_MS, () => tunnelAlive);
		} catch (error) {
			console.error(`[dev] ${error.message}`);
			cleanup(1);
		}
		log("Tunnel sẵn sàng");
	}
} else {
	log("DB_SSH_HOST trống, không mở SSH tunnel");
}

api = spawn(process.execPath, ["--import=tsx", "--watch", "src/index.ts"], { stdio: "inherit" });
api.on("exit", (code) => cleanup(code ?? 0));
