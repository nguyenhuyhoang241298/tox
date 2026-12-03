import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { ORIGIN } from "@/api/auth/__tests__/helpers";

// Authenticator WebAuthn phần mềm cho test tích hợp passkey: tạo khóa ES256 (P-256) bằng node:crypto, trả response
// đúng dạng JSON mà trình duyệt (@simplewebauthn/browser) gửi lên, để SimpleWebAuthn ở server kiểm tra thật.
// Attestation `fmt: "none"`, counter luôn 0 (như passkey đồng bộ của Apple/Google).

/** Dạng JSON của response đăng ký (khớp `RegistrationResponseJSON` của SimpleWebAuthn). */
export interface RegistrationResponseJSON {
	id: string;
	rawId: string;
	type: "public-key";
	response: { clientDataJSON: string; attestationObject: string; transports: string[] };
	authenticatorAttachment: "platform";
	clientExtensionResults: Record<string, never>;
}

/** Dạng JSON của response đăng nhập (khớp `AuthenticationResponseJSON` của SimpleWebAuthn). */
export interface AuthenticationResponseJSON {
	id: string;
	rawId: string;
	type: "public-key";
	response: { clientDataJSON: string; authenticatorData: string; signature: string; userHandle?: string };
	authenticatorAttachment: "platform";
	clientExtensionResults: Record<string, never>;
}

export interface SoftAuthenticator {
	/** Nhận options của `/passkey/generate-register-options`, tạo credential. */
	register(options: { challenge: string; user: { id: string } }): RegistrationResponseJSON;
	/** Nhận options của `/passkey/generate-authenticate-options`, ký challenge bằng credential đã tạo. */
	authenticate(options: { challenge: string }): AuthenticationResponseJSON;
	/** Credential ID (base64url). */
	readonly credentialId: string;
}

// Cờ trong authenticatorData: User Present, User Verified, Attested credential data
const FLAG_UP = 0x01;
const FLAG_UV = 0x04;
const FLAG_AT = 0x40;
// COSE: kty EC2 = 2, alg ES256 = -7, crv P-256 = 1
const COSE_KTY = 1;
const COSE_ALG = 3;
const COSE_CRV = -1;
const COSE_X = -2;
const COSE_Y = -3;

type CborValue = number | string | Uint8Array | Map<CborValue, CborValue>;

/** Đầu CBOR: major type + độ dài/giá trị (chỉ cần tới 2^32). */
function cborHead(major: number, value: number): Buffer {
	const type = major << 5;
	if (value < 24) return Buffer.from([type | value]);
	if (value < 0x100) return Buffer.from([type | 24, value]);
	if (value < 0x10000) {
		const out = Buffer.alloc(3);
		out[0] = type | 25;
		out.writeUInt16BE(value, 1);
		return out;
	}
	const out = Buffer.alloc(5);
	out[0] = type | 26;
	out.writeUInt32BE(value, 1);
	return out;
}

/** Bộ mã hóa CBOR tối thiểu: số nguyên âm/dương, bytes, text, map. Đủ cho attestationObject và khóa COSE. */
function cbor(value: CborValue): Buffer {
	if (typeof value === "number") return value >= 0 ? cborHead(0, value) : cborHead(1, -1 - value);
	if (typeof value === "string") {
		const bytes = Buffer.from(value, "utf8");
		return Buffer.concat([cborHead(3, bytes.length), bytes]);
	}
	if (value instanceof Uint8Array) return Buffer.concat([cborHead(2, value.length), value]);
	const parts = [cborHead(5, value.size)];
	for (const [k, v] of value) parts.push(cbor(k), cbor(v));
	return Buffer.concat(parts);
}

function b64url(data: Uint8Array | string): string {
	return Buffer.from(data).toString("base64url");
}

function sha256(data: Uint8Array | string): Buffer {
	return createHash("sha256").update(data).digest();
}

export function createSoftAuthenticator(origin = ORIGIN, rpId = "localhost"): SoftAuthenticator {
	const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
	const jwk = publicKey.export({ format: "jwk" });
	if (!jwk.x || !jwk.y) throw new Error("Không xuất được khóa công khai");
	const coseKey = cbor(
		new Map<CborValue, CborValue>([
			[COSE_KTY, 2],
			[COSE_ALG, -7],
			[COSE_CRV, 1],
			[COSE_X, Buffer.from(jwk.x, "base64url")],
			[COSE_Y, Buffer.from(jwk.y, "base64url")],
		]),
	);
	const rawId = randomBytes(16);
	const credentialId = b64url(rawId);
	const rpIdHash = sha256(rpId);
	// Counter 4 byte, luôn 0
	const counter = Buffer.alloc(4);
	let userHandle: string | undefined;

	const clientData = (type: "webauthn.create" | "webauthn.get", challenge: string) =>
		Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }), "utf8");

	return {
		credentialId,
		register(options) {
			userHandle = options.user.id;
			const credentialIdLength = Buffer.alloc(2);
			credentialIdLength.writeUInt16BE(rawId.length);
			const authData = Buffer.concat([
				rpIdHash,
				Buffer.from([FLAG_UP | FLAG_UV | FLAG_AT]),
				counter,
				Buffer.alloc(16), // AAGUID toàn 0 (attestation "none")
				credentialIdLength,
				rawId,
				coseKey,
			]);
			const attestationObject = cbor(
				new Map<CborValue, CborValue>([
					["fmt", "none"],
					["attStmt", new Map()],
					["authData", authData],
				]),
			);
			return {
				id: credentialId,
				rawId: credentialId,
				type: "public-key",
				response: {
					clientDataJSON: b64url(clientData("webauthn.create", options.challenge)),
					attestationObject: b64url(attestationObject),
					transports: ["internal"],
				},
				authenticatorAttachment: "platform",
				clientExtensionResults: {},
			};
		},
		authenticate(options) {
			const clientDataJSON = clientData("webauthn.get", options.challenge);
			const authenticatorData = Buffer.concat([rpIdHash, Buffer.from([FLAG_UP | FLAG_UV]), counter]);
			// Chữ ký ECDSA (DER) trên authenticatorData || sha256(clientDataJSON)
			const signature = createSign("SHA256")
				.update(Buffer.concat([authenticatorData, sha256(clientDataJSON)]))
				.sign(privateKey);
			return {
				id: credentialId,
				rawId: credentialId,
				type: "public-key",
				response: {
					clientDataJSON: b64url(clientDataJSON),
					authenticatorData: b64url(authenticatorData),
					signature: b64url(signature),
					userHandle,
				},
				authenticatorAttachment: "platform",
				clientExtensionResults: {},
			};
		},
	};
}
