import { createHash } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { APIError } from "better-auth/api";
import { pino } from "pino";
import { COMMON_PASSWORDS } from "@/api/auth/data/commonPasswords";
import { env } from "@/common/utils/envConfig";

const logger = pino({ name: "password" });

// Tham số Argon2id theo khuyến nghị OWASP (19 MiB, 2 vòng, 1 luồng). Không log mật khẩu hay hash.
const ARGON2_OPTIONS = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

const COMMON_SET = new Set(COMMON_PASSWORDS.map((p) => p.toLowerCase()));
const BLOCKED_WORDS = ["tox", "toeic", "vietlearn"];
const MIN_LOCAL_PART_LENGTH = 4;

export type PasswordPolicyCode = "PASSWORD_TOO_COMMON" | "PASSWORD_CONTAINS_BLOCKED_WORD" | "PASSWORD_MATCHES_EMAIL";

export function hashPassword(password: string): Promise<string> {
	return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword({
	hash: storedHash,
	password,
}: {
	hash: string;
	password: string;
}): Promise<boolean> {
	try {
		return await verify(storedHash, password);
	} catch {
		// Hash sai định dạng thì coi như không khớp
		return false;
	}
}

// Độ dài (12–128) do Better Auth kiểm tra; không trim, không quy tắc thành phần.
export function checkPasswordPolicy(password: string, email: string): PasswordPolicyCode | null {
	const lower = password.toLowerCase();
	if (COMMON_SET.has(lower)) return "PASSWORD_TOO_COMMON";
	if (BLOCKED_WORDS.some((word) => lower.includes(word))) return "PASSWORD_CONTAINS_BLOCKED_WORD";
	const lowerEmail = email.toLowerCase();
	const localPart = lowerEmail.split("@")[0] ?? "";
	if (lower === lowerEmail || (localPart.length >= MIN_LOCAL_PART_LENGTH && lower.includes(localPart))) {
		return "PASSWORD_MATCHES_EMAIL";
	}
	return null;
}

// Kiểm tra HIBP bằng k-anonymity (chỉ gửi 5 ký tự đầu của SHA-1). Lỗi/timeout thì fail-open (false).
export async function isPwnedPassword(
	password: string,
	opts: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<boolean> {
	const { fetchFn = fetch, timeoutMs = 2000 } = opts;
	const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
	const prefix = sha1.slice(0, 5);
	const suffix = sha1.slice(5);
	const controller = new AbortController();
	let timer: NodeJS.Timeout | undefined;
	try {
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(() => {
				controller.abort();
				reject(new Error("HIBP timeout"));
			}, timeoutMs);
		});
		const run = async () => {
			const res = await fetchFn(`https://api.pwnedpasswords.com/range/${prefix}`, {
				headers: { "Add-Padding": "true" },
				signal: controller.signal,
			});
			if (!res.ok) throw new Error(`HIBP HTTP ${res.status}`);
			const body = await res.text();
			return body.split(/\r?\n/).some((line) => {
				const [candidate, count] = line.trim().split(":");
				return candidate === suffix && Number(count) > 0;
			});
		};
		return await Promise.race([run(), timeout]);
	} catch (error) {
		logger.warn({ err: error instanceof Error ? error.message : String(error) }, "Không kiểm tra được HIBP, bỏ qua");
		return false;
	} finally {
		clearTimeout(timer);
	}
}

/**
 * Chính sách mật khẩu dùng chung cho đăng ký và đặt lại: policy rồi HIBP (chỉ khi `env.HIBP_ENABLED`).
 * Ném APIError BAD_REQUEST kèm mã lỗi. Độ dài 12–128 do nơi gọi kiểm tra trước.
 */
export async function assertPasswordAllowed(password: string, email: string): Promise<void> {
	const policyCode = checkPasswordPolicy(password, email);
	if (policyCode) {
		throw new APIError("BAD_REQUEST", { code: policyCode, message: "Mật khẩu không đạt yêu cầu" });
	}
	if (env.HIBP_ENABLED && (await isPwnedPassword(password))) {
		throw new APIError("BAD_REQUEST", {
			code: "PASSWORD_COMPROMISED",
			message: "Mật khẩu đã xuất hiện trong các vụ lộ dữ liệu",
		});
	}
}
