// Giả lập endpoint token của Google cho test đăng nhập Google: không gọi mạng thật.
// Better Auth đổi `code` lấy token trực tiếp với Google (qua TLS) rồi đọc claims trong `id_token` (không verify chữ ký,
// đúng OIDC Core 3.1.3.7 cho luồng code), nên chỉ cần trả một `id_token` dựng sẵn.

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface GoogleClaims {
	sub: string;
	email: string;
	email_verified: boolean;
	name?: string;
	hd?: string;
}

function base64url(value: unknown): string {
	return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function requestUrl(input: Parameters<typeof fetch>[0]): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

/**
 * Cho request tới endpoint token của Google trả `id_token` mang `claims`. Chạy sau stub Turnstile (setup.ts): giữ
 * nguyên cách xử lý cũ cho mọi URL khác. Trả mảng body các lần gọi để test kiểm `code_verifier`.
 */
export function stubGoogleToken(claims: GoogleClaims, audience: string): URLSearchParams[] {
	const calls: URLSearchParams[] = [];
	const previous = vi.mocked(globalThis.fetch).getMockImplementation?.() ?? globalThis.fetch.bind(globalThis);
	const now = Math.floor(Date.now() / 1000);
	const idToken = [
		base64url({ alg: "RS256", typ: "JWT", kid: "test" }),
		base64url({ iss: "https://accounts.google.com", aud: audience, iat: now, exp: now + 3600, ...claims }),
		"signature",
	].join(".");
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
		if (!requestUrl(input).startsWith(GOOGLE_TOKEN_URL)) return previous(input, init);
		calls.push(new URLSearchParams(String(init?.body ?? "")));
		const body = {
			access_token: "google-access-token",
			refresh_token: "google-refresh-token",
			id_token: idToken,
			token_type: "Bearer",
			expires_in: 3599,
			scope: "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
		};
		return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
	});
	return calls;
}
