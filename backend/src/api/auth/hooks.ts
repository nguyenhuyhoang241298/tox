import {
	APIError,
	createAuthMiddleware,
	createEmailVerificationToken,
	getSessionFromCtx,
	isAPIError,
} from "better-auth/api";
import { and, eq } from "drizzle-orm";
import pino from "pino";
import { changePasswordThrottle } from "@/api/auth/changePasswordThrottle";
import {
	buildVerifyUrl,
	googleUnlinkedMessage,
	passkeyAddedMessage,
	passkeyRemovedMessage,
	passwordChangedMessage,
	verifyEmailMessage,
} from "@/api/auth/emails";
import { isValidPasskeyName } from "@/api/auth/passkey";
import { assertPasswordAllowed, hashPassword } from "@/api/auth/password";
import { pendingResetPasswords, RESET_PASSWORD_PREFIX, resetRequestLimiter } from "@/api/auth/resetPassword";
import { FRESH_SESSION_MAX_AGE_SECONDS, isSessionFresh, SESSION_NOT_FRESH } from "@/api/auth/sessionFreshness";
import { type SignInOutcome, signInThrottle } from "@/api/auth/signInThrottle";
import { sendInBackground } from "@/common/mailer";
import { env } from "@/common/utils/envConfig";
import { db } from "@/db";
import { account, passkey, user } from "@/db/schema";

/** Độ dài tối đa của một địa chỉ email (RFC 5321). */
const MAX_EMAIL_LENGTH = 254;

const SIGN_UP_PATH = "/sign-up/email";
const SIGN_IN_PATH = "/sign-in/email";
const REQUEST_RESET_PATH = "/request-password-reset";
// Body thành công của Better Auth cho /request-password-reset (giữ nguyên để không lộ email có tồn tại)
const REQUEST_RESET_RESPONSE = {
	status: true,
	message: "If this email exists in our system, check your email for the reset link",
};
const RESET_PASSWORD_PATH = "/reset-password";
const RESET_PASSWORD_GET_PREFIX = "/reset-password/";
const CHANGE_PASSWORD_PATH = "/change-password";
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const MAX_NAME_LENGTH = 100;
// Ký tự điều khiển (gồm xuống dòng, tab): không cho vào tên vì tên được chèn vào email
const CONTROL_CHAR = /\p{Cc}/u;
// Link xác minh hết hạn sau 24 giờ
export const VERIFY_EMAIL_EXPIRES_IN = 86400;

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const logger = pino({ name: "auth-hooks" });

interface PendingPasswordReplace {
	userId: string;
	email: string;
	// Tên trong request hiện tại (người đăng ký lại), không phải tên đang lưu
	name: string;
	hash: string;
}

/** Tên hợp lệ: chuỗi, sau khi trim không rỗng, tối đa 100 ký tự, không có ký tự điều khiển. */
export function isValidName(name: unknown): name is string {
	return (
		typeof name === "string" && name.trim().length > 0 && name.length <= MAX_NAME_LENGTH && !CONTROL_CHAR.test(name)
	);
}

/**
 * Dữ liệu chuyển từ before hook sang after hook của cùng một request.
 * Khóa là `ctx.context`: Better Auth tạo object này mới cho mỗi request (dispatchAuthEndpoint:
 * `context: { ...input.context, returned, responseHeaders, session }`) và truyền nguyên tham chiếu
 * cho before hook, endpoint và after hook. Nếu vì lý do nào đó không khớp thì after hook không làm gì
 * (an toàn: không đổi mật khẩu).
 */
const pendingReplaces = new WeakMap<object, PendingPasswordReplace>();

/**
 * Email (đã chuẩn hóa) của lần đăng nhập đã giữ chỗ trong `signInThrottle`, chuyển từ before hook sang after hook.
 * Khóa `ctx.context` cùng lý do như `pendingReplaces`.
 */
const pendingSignIns = new WeakMap<object, string>();

/** User của lần đổi mật khẩu đã giữ chỗ trong `changePasswordThrottle`, chuyển từ before hook sang after hook. */
const pendingChangePasswords = new WeakMap<object, { userId: string; attempt: number; email: string; name: string }>();

/** Chuỗi có thể là email (≤ 254 ký tự, có "@"). Chỉ lọc thô trước khi Better Auth kiểm tra body. */
function isPlausibleEmail(value: unknown): value is string {
	return typeof value === "string" && value.length <= MAX_EMAIL_LENGTH && value.includes("@");
}

/**
 * Chạy trước mọi endpoint, phân nhánh theo đường dẫn: `/request-password-reset` giới hạn theo email,
 * `/sign-in/email` chặn theo bộ đếm đăng nhập sai, `/sign-up/email` như dưới đây:
 * - Kiểm tra tên trước mọi truy vấn DB, nên lỗi INVALID_NAME giống hệt nhau cho email mới và đã có.
 * - Kiểm tra chính sách mật khẩu (+ HIBP) giống hệt nhau cho email mới và email đã có.
 * - Luôn băm mật khẩu đúng một lần ở mọi nhánh để thời gian phản hồi không lộ email đã tồn tại.
 * - KHÔNG ghi gì vào DB: lúc này body chưa được Better Auth kiểm tra (schema, origin/CSRF chạy
 *   bên trong endpoint, sau before hook). Chỉ ghi nhớ hash để after hook dùng.
 */
const LINK_SOCIAL_PATH = "/link-social";
const UNLINK_ACCOUNT_PATH = "/unlink-account";

/**
 * Liên kết / hủy liên kết Google chỉ cho phiên vừa đăng nhập (10 phút, AUTH-33): `freshAge: 0` (auth.ts) làm Better Auth
 * bỏ kiểm tra này ở `/unlink-account`, còn `/link-social` vốn không kiểm tra. Trả phiên để dùng tiếp; chưa đăng nhập thì
 * trả `null` để endpoint tự trả 401.
 */
async function assertFreshSession(ctx: HookContext) {
	const current = await getSessionFromCtx(ctx);
	if (current && !isSessionFresh(new Date(current.session.createdAt), FRESH_SESSION_MAX_AGE_SECONDS)) {
		throw new APIError("FORBIDDEN", { code: SESSION_NOT_FRESH, message: "Vì an toàn, hãy đăng nhập lại" });
	}
	return current;
}

/**
 * Ngoài kiểm tra fresh: chỉ cho liên kết qua chuyển trang tới Google. Đường `idToken` của Better Auth gắn tài khoản ngay
 * không qua OAuth state, nên không có thư báo "đã liên kết" (googleLinkNotice.ts); web không dùng đường này.
 */
async function beforeLinkSocial(ctx: HookContext) {
	await assertFreshSession(ctx);
	if ((ctx.body as { idToken?: unknown } | undefined)?.idToken !== undefined) {
		throw new APIError("BAD_REQUEST", { code: "ID_TOKEN_LINK_DISABLED", message: "Liên kết qua Google" });
	}
}

/**
 * Ngoài kiểm tra fresh: không cho hủy tài khoản `credential` (gỡ mật khẩu là tính năng khác). Chỉ xét tài khoản của
 * chính user, nên `accountId` của người khác vẫn ra `ACCOUNT_NOT_FOUND` của Better Auth (không lộ đó là mật khẩu).
 * Hủy cách đăng nhập cuối cùng do Better Auth chặn (`FAILED_TO_UNLINK_LAST_ACCOUNT`).
 */
async function beforeUnlinkAccount(ctx: HookContext) {
	const current = await assertFreshSession(ctx);
	if (!current) return;
	const { accountId } = (ctx.body ?? {}) as { accountId?: unknown };
	if (typeof accountId !== "string") return;
	const accounts = await ctx.context.internalAdapter.findAccounts(current.user.id);
	const target = accounts.find((a) => a.id === accountId);
	if (target?.providerId === "credential") {
		throw new APIError("BAD_REQUEST", { code: "CANNOT_UNLINK_PASSWORD", message: "Không hủy được mật khẩu" });
	}
	if (target?.providerId === "google") {
		pendingGoogleUnlinks.set(ctx.context, { email: current.user.email, name: current.user.name });
	}
}

/** Chủ tài khoản của lần hủy liên kết Google, chuyển từ before hook sang after hook (khóa `ctx.context` như trên). */
const pendingGoogleUnlinks = new WeakMap<object, { email: string; name: string }>();

/** Hủy liên kết Google thành công thì gửi thư báo; lỗi (cách cuối cùng...) thì không. */
function afterUnlinkAccount(ctx: HookContext) {
	const owner = pendingGoogleUnlinks.get(ctx.context);
	if (!owner) return;
	pendingGoogleUnlinks.delete(ctx.context);
	if (isAPIError(ctx.context.returned)) return;
	sendInBackground(googleUnlinkedMessage(owner));
}

const PASSKEY_REGISTER_OPTIONS_PATH = "/passkey/generate-register-options";
const PASSKEY_VERIFY_REGISTRATION_PATH = "/passkey/verify-registration";
const PASSKEY_VERIFY_AUTHENTICATION_PATH = "/passkey/verify-authentication";
const PASSKEY_UPDATE_PATH = "/passkey/update-passkey";
const PASSKEY_DELETE_PATH = "/passkey/delete-passkey";

/** Kiểm tra tên passkey (1–50 ký tự sau trim, không ký tự điều khiển); trả body với tên đã trim để endpoint lưu. */
function withValidPasskeyName(body: Record<string, unknown>) {
	if (!isValidPasskeyName(body.name)) {
		throw new APIError("BAD_REQUEST", { code: "INVALID_PASSKEY_NAME", message: "Tên passkey không hợp lệ" });
	}
	return { context: { body: { ...body, name: body.name.trim() } } };
}

/**
 * Đăng ký passkey chỉ cho phiên vừa đăng nhập (10 phút, AUTH-40): `freshAge: 0` làm `freshSessionMiddleware` của plugin
 * luôn qua. Không cho `createSession` (đăng ký passkey không phải cách đăng nhập, phiên đã có sẵn). Tên chỉ kiểm tra khi
 * client gửi (không gửi thì plugin lưu không tên).
 */
async function beforeVerifyPasskeyRegistration(ctx: HookContext) {
	await assertFreshSession(ctx);
	const body = (ctx.body ?? {}) as Record<string, unknown>;
	if (body.createSession !== undefined && body.createSession !== false) {
		throw new APIError("BAD_REQUEST", { code: "CREATE_SESSION_DISABLED", message: "Không tạo phiên khi thêm passkey" });
	}
	if (body.name === undefined) return;
	return withValidPasskeyName(body);
}

/** Tên hiển thị trong thư khi passkey không có tên. */
const UNNAMED_PASSKEY = "không tên";

/** Chủ và tên passkey sắp xóa, chuyển từ before hook sang after hook (khóa `ctx.context` như trên). */
const pendingPasskeyDeletes = new WeakMap<object, { email: string; name: string; passkeyName: string }>();

/**
 * Ngoài kiểm tra fresh: ghi nhớ tên passkey trước khi xóa (sau đó không tra được nữa) để gửi thư báo. Tra theo `id` VÀ
 * `userId` của phiên nên passkey của người khác không bao giờ được ghi nhớ (endpoint tự từ chối việc xóa).
 */
async function beforeDeletePasskey(ctx: HookContext) {
	const current = await assertFreshSession(ctx);
	if (!current) return;
	const { id } = (ctx.body ?? {}) as { id?: unknown };
	if (typeof id !== "string") return;
	const [row] = await db
		.select({ name: passkey.name })
		.from(passkey)
		.where(and(eq(passkey.id, id), eq(passkey.userId, current.user.id)));
	if (!row) return;
	pendingPasskeyDeletes.set(ctx.context, {
		email: current.user.email,
		name: current.user.name,
		passkeyName: row.name || UNNAMED_PASSKEY,
	});
}

/** Xóa passkey thành công thì gửi thư báo; lỗi thì không. */
function afterDeletePasskey(ctx: HookContext) {
	const pending = pendingPasskeyDeletes.get(ctx.context);
	if (!pending) return;
	pendingPasskeyDeletes.delete(ctx.context);
	if (isAPIError(ctx.context.returned)) return;
	sendInBackground(passkeyRemovedMessage(pending, pending.passkeyName));
}

/** Đăng ký passkey thành công thì gửi thư báo kèm tên passkey vừa tạo (có trong `returned`); lỗi thì không. */
async function afterVerifyPasskeyRegistration(ctx: HookContext) {
	const returned = ctx.context.returned;
	if (!returned || isAPIError(returned) || returned instanceof Response) return;
	const current = await getSessionFromCtx(ctx);
	if (!current) return;
	const { name } = returned as { name?: unknown };
	const passkeyName = typeof name === "string" && name !== "" ? name : UNNAMED_PASSKEY;
	sendInBackground(
		passkeyAddedMessage(current.user, passkeyName, { at: new Date(), ipAddress: current.session.ipAddress }),
	);
}

/** Đổi tên không cần phiên fresh (không đổi được cách đăng nhập), chỉ kiểm tra tên. */
function beforeUpdatePasskey(ctx: HookContext) {
	return withValidPasskeyName((ctx.body ?? {}) as Record<string, unknown>);
}

export const authBeforeHook = createAuthMiddleware(async (ctx) => {
	// Chặn GET /reset-password/:token (Better Auth chuyển hướng kèm token). `disabledPaths` so nguyên chuỗi nên
	// không tắt được đường có tham số, còn route Express chặn trước thì bị vượt bằng dấu chấm (`/x/../reset-password/abc`,
	// `%2e`) vì Better Auth chuẩn hóa URL lại. Hook này chạy sau khi định tuyến nên không bị vượt. Link của TOX
	// trỏ thẳng về web; POST /reset-password (không có :token) vẫn dùng bình thường.
	if (ctx.method === "GET" && ctx.path.startsWith(RESET_PASSWORD_GET_PREFIX)) {
		throw new APIError("NOT_FOUND");
	}
	if (ctx.path === REQUEST_RESET_PATH) return beforeRequestReset(ctx);
	if (ctx.method === "POST" && ctx.path === RESET_PASSWORD_PATH) return beforeResetPassword(ctx);
	if (ctx.method === "POST" && ctx.path === SIGN_IN_PATH) return beforeSignIn(ctx);
	if (ctx.method === "POST" && ctx.path === CHANGE_PASSWORD_PATH) return beforeChangePassword(ctx);
	if (ctx.path === SIGN_UP_PATH) return beforeSignUp(ctx);
	if (ctx.method === "POST" && ctx.path === LINK_SOCIAL_PATH) return beforeLinkSocial(ctx);
	if (ctx.method === "POST" && ctx.path === UNLINK_ACCOUNT_PATH) return beforeUnlinkAccount(ctx);
	if (ctx.path === PASSKEY_DELETE_PATH) return beforeDeletePasskey(ctx);
	if (ctx.path === PASSKEY_REGISTER_OPTIONS_PATH) {
		await assertFreshSession(ctx);
		return;
	}
	if (ctx.path === PASSKEY_VERIFY_REGISTRATION_PATH) return beforeVerifyPasskeyRegistration(ctx);
	if (ctx.path === PASSKEY_UPDATE_PATH) return beforeUpdatePasskey(ctx);
});

/**
 * Siết `/change-password` của Better Auth:
 * - giới hạn nhập sai mật khẩu hiện tại theo user (5 lần/15 phút, `changePasswordThrottle`), bị chặn thì 429
 *   `CHANGE_PASSWORD_THROTTLED` và không so mật khẩu;
 * - mật khẩu mới qua cùng chính sách như đăng ký/đặt lại (blocklist, trùng email, HIBP), vi phạm thì không tính là sai;
 * - luôn thu hồi các phiên khác: ghi đè `revokeOtherSessions` của client (Better Auth gộp `context` mà before hook
 *   trả về vào context của endpoint, xem `runBeforeHooks`).
 * Không có phiên thì để endpoint tự trả 401.
 */
async function beforeChangePassword(ctx: HookContext) {
	const session = await getSessionFromCtx(ctx);
	if (!session) return;
	const { id: userId, email, name } = session.user;
	const result = changePasswordThrottle.begin(userId);
	if (result.blocked) {
		const { retryAfter } = result;
		logger.warn({ userId, retryAfter }, "Đổi mật khẩu bị chặn do nhập sai mật khẩu hiện tại nhiều lần");
		throw new APIError(
			"TOO_MANY_REQUESTS",
			{ code: "CHANGE_PASSWORD_THROTTLED", message: "Too many wrong current password attempts", retryAfter },
			{ "Retry-After": String(retryAfter) },
		);
	}
	const { attempt } = result;
	pendingChangePasswords.set(ctx.context, { userId, attempt, email, name });

	const body = (ctx.body ?? {}) as Record<string, unknown>;
	const { newPassword } = body;
	if (
		typeof newPassword === "string" &&
		newPassword.length >= MIN_PASSWORD_LENGTH &&
		newPassword.length <= MAX_PASSWORD_LENGTH
	) {
		try {
			await assertPasswordAllowed(newPassword, email);
		} catch (err) {
			pendingChangePasswords.delete(ctx.context);
			changePasswordThrottle.end(userId, attempt, "aborted");
			throw err;
		}
	}
	return { context: { body: { ...body, revokeOtherSessions: true } } };
}

/**
 * Áp chính sách mật khẩu + HIBP cho mật khẩu mới của /reset-password, trước khi Better Auth tiêu thụ token.
 * Token sai/hết hạn hoặc dữ liệu sai kiểu/độ dài thì bỏ qua để endpoint tự trả lỗi chuẩn (INVALID_TOKEN,
 * PASSWORD_TOO_SHORT...). Vi phạm chính sách ném lỗi trước khi endpoint chạy nên token chưa bị tiêu thụ.
 * Qua kiểm tra thì ghi nhớ mật khẩu rõ theo request để `onPasswordReset` (gửi thư báo đổi) dùng.
 */
async function beforeResetPassword(ctx: HookContext) {
	const { token: bodyToken, newPassword } = (ctx.body ?? {}) as { token?: unknown; newPassword?: unknown };
	// Lấy token đúng như endpoint (`ctx.body.token || ctx.query?.token`): body rỗng thì rơi về query. Nếu chỉ đọc body,
	// gửi token qua query (hoặc body token "" kèm query) sẽ lọt qua hook và đặt mật khẩu không qua chính sách.
	const queryToken = (ctx.query as { token?: unknown } | undefined)?.token;
	const token = typeof bodyToken === "string" && bodyToken !== "" ? bodyToken : queryToken;
	if (typeof token !== "string" || typeof newPassword !== "string") return;
	if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) return;

	const adapter = ctx.context.internalAdapter;
	const verification = await adapter.findVerificationValue(RESET_PASSWORD_PREFIX + token);
	if (!verification || verification.expiresAt < new Date()) return;
	const found = await adapter.findUserById(verification.value);
	if (!found) return;

	await assertPasswordAllowed(newPassword, found.email);
	if (ctx.request) pendingResetPasswords.set(ctx.request, newPassword);
}

/**
 * Giới hạn xin link theo email: vượt thì trả nguyên body thành công của Better Auth (Better Auth trả response
 * này, không chạy endpoint) nên không tạo token, không gửi thư, không ghi DB và không lộ email có tồn tại.
 * Chạy trước khi Better Auth kiểm tra body, nên chỉ xét khi `email` là chuỗi có thể là email (≤ 254 ký tự, có "@"):
 * chuỗi tùy ý không được giữ trong bộ đếm (tránh phình bộ nhớ) mà để Better Auth trả 400 như thường.
 */
function beforeRequestReset(ctx: HookContext) {
	const { email } = (ctx.body ?? {}) as { email?: unknown };
	if (!isPlausibleEmail(email)) return;
	if (resetRequestLimiter.allow(email)) return;
	// Không ghi email đầy đủ vào log
	logger.warn({ domain: email.split("@")[1] }, "Email xin link đặt lại quá giới hạn");
	return ctx.json(REQUEST_RESET_RESPONSE);
}

/**
 * Chờ tăng dần / khóa tạm theo email đăng nhập. Chạy trước endpoint, nên lần thử bị chặn không truy vấn DB
 * và không băm mật khẩu. Email không có tài khoản được đếm y hệt (không lộ email có tồn tại).
 * Chỉ xét chuỗi có thể là email; chuỗi khác để Better Auth trả 400, không giữ chỗ trong bộ đếm.
 */
function beforeSignIn(ctx: HookContext) {
	const { email } = (ctx.body ?? {}) as { email?: unknown };
	if (!isPlausibleEmail(email)) return;
	const normalized = email.trim().toLowerCase();
	const result = signInThrottle.begin(normalized);
	if (result.blocked === false) {
		pendingSignIns.set(ctx.context, normalized);
		return;
	}
	const { blocked, retryAfter } = result;
	// Không ghi email đầy đủ vào log
	logger.warn({ domain: normalized.split("@")[1], blocked, retryAfter }, "Đăng nhập bị chặn do sai nhiều lần");
	const body =
		blocked === "locked"
			? { code: "ACCOUNT_LOCKED", message: "Account temporarily locked", retryAfter }
			: { code: "SIGN_IN_THROTTLED", message: "Too many failed sign-in attempts", retryAfter };
	throw new APIError("TOO_MANY_REQUESTS", body, { "Retry-After": String(retryAfter) });
}

async function beforeSignUp(ctx: HookContext) {
	const { name, email, password } = (ctx.body ?? {}) as { name?: unknown; email?: unknown; password?: unknown };
	if (!isValidName(name)) {
		throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message: "Tên không hợp lệ" });
	}
	// Dữ liệu sai kiểu hoặc độ dài ngoài 12–128: để Better Auth tự trả lỗi chuẩn (PASSWORD_TOO_SHORT/LONG...)
	if (typeof email !== "string" || typeof password !== "string") return;
	if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) return;

	await assertPasswordAllowed(password, email);

	const hash = await hashPassword(password);
	// Chuẩn hóa email giống Better Auth trước khi tra cứu (chỉ đọc)
	const existing = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
	if (existing?.user && existing.user.emailVerified === false) {
		pendingReplaces.set(ctx.context, {
			userId: existing.user.id,
			email: existing.user.email,
			name,
			hash,
		});
	}
}

/** Chạy sau mọi endpoint, phân nhánh theo đường dẫn như `authBeforeHook`. */
export const authAfterHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path === SIGN_IN_PATH) return afterSignIn(ctx);
	if (ctx.path === CHANGE_PASSWORD_PATH) return afterChangePassword(ctx);
	if (ctx.path === SIGN_UP_PATH) return afterSignUp(ctx);
	if (ctx.path === UNLINK_ACCOUNT_PATH) return afterUnlinkAccount(ctx);
	if (ctx.path === PASSKEY_VERIFY_AUTHENTICATION_PATH) return afterVerifyPasskeyAuthentication(ctx);
	if (ctx.path === PASSKEY_VERIFY_REGISTRATION_PATH) return afterVerifyPasskeyRegistration(ctx);
	if (ctx.path === PASSKEY_DELETE_PATH) return afterDeletePasskey(ctx);
});

/**
 * Đăng nhập bằng passkey thành công thì ghi `lastUsedAt` của passkey vừa dùng: tìm theo `credentialID` (= `response.id`
 * trong body) và `userId` của phiên vừa tạo. Ghi lỗi thì chỉ log, không làm hỏng lần đăng nhập.
 */
async function afterVerifyPasskeyAuthentication(ctx: HookContext) {
	if (isAPIError(ctx.context.returned)) return;
	const userId = ctx.context.newSession?.user.id;
	const credentialID = (ctx.body as { response?: { id?: unknown } } | undefined)?.response?.id;
	if (!userId || typeof credentialID !== "string") return;
	try {
		await db
			.update(passkey)
			.set({ lastUsedAt: new Date() })
			.where(and(eq(passkey.credentialID, credentialID), eq(passkey.userId, userId)));
	} catch (err) {
		logger.error({ err, userId }, "Không ghi được lần dùng cuối của passkey");
	}
}

/**
 * Kết thúc lần đổi mật khẩu đã giữ chỗ: sai mật khẩu hiện tại (INVALID_PASSWORD) tính là sai; lỗi khác không tính;
 * đổi được thì xóa bộ đếm, mở khóa đăng nhập theo email (chủ tài khoản vừa chứng minh biết mật khẩu) và gửi thư báo.
 */
function afterChangePassword(ctx: HookContext) {
	const pending = pendingChangePasswords.get(ctx.context);
	if (!pending) return;
	pendingChangePasswords.delete(ctx.context);
	const returned = ctx.context.returned;
	if (isAPIError(returned)) {
		const code = (returned.body as { code?: unknown } | undefined)?.code;
		changePasswordThrottle.end(pending.userId, pending.attempt, code === "INVALID_PASSWORD" ? "failure" : "aborted");
		return;
	}
	changePasswordThrottle.end(pending.userId, pending.attempt, "success");
	signInThrottle.clear(pending.email);
	sendInBackground(passwordChangedMessage(pending));
}

/**
 * Kết thúc lần thử đã giữ chỗ ở `beforeSignIn`: sai email/mật khẩu tính là sai; đăng nhập được hoặc đúng mật khẩu
 * nhưng chưa xác minh (EMAIL_NOT_VERIFIED) xóa bộ đếm; lỗi khác (body sai, origin...) không tính.
 * Endpoint ném lỗi không phải APIError thì hook này không chạy; mốc giữ chỗ tự hết hạn trong bộ đếm.
 */
function afterSignIn(ctx: HookContext) {
	const email = pendingSignIns.get(ctx.context);
	if (email === undefined) return;
	pendingSignIns.delete(ctx.context);
	signInThrottle.end(email, signInOutcome(ctx.context.returned));
}

function signInOutcome(returned: unknown): SignInOutcome {
	if (!isAPIError(returned)) return "success";
	const code = (returned.body as { code?: unknown } | undefined)?.code;
	if (code === "INVALID_EMAIL_OR_PASSWORD") return "failure";
	if (code === "EMAIL_NOT_VERIFIED") return "success";
	return "aborted";
}

/**
 * Chống chiếm trước tài khoản: đăng ký lại email đã có nhưng chưa xác minh thì thay mật khẩu,
 * thay tên bằng tên mới, xóa ảnh (có thể do kẻ chiếm trước đặt) và gửi link xác minh mới
 * (chào bằng tên mới) cho chủ hộp thư.
 * Ghi ở after hook vì after hook chỉ chạy sau khi endpoint đã kiểm tra body và origin; endpoint lỗi
 * thì `ctx.context.returned` là APIError và ta bỏ qua, nên request không hợp lệ không đổi được mật khẩu.
 * Link mới chỉ gửi sau khi đã cập nhật mật khẩu xong, và chỉ khi lúc ghi tài khoản vẫn chưa xác minh.
 */
async function afterSignUp(ctx: HookContext) {
	const pending = pendingReplaces.get(ctx.context);
	if (!pending) return;
	pendingReplaces.delete(ctx.context);

	const returned = ctx.context.returned;
	if (!returned || isAPIError(returned) || returned instanceof Response) return;

	// Chủ thật có thể vừa xác minh giữa before hook và lúc này: khi đó không ghi, không gửi link
	if (!(await replacePasswordIfUnverified(pending.userId, pending.hash, pending.name))) return;
	// Token gắn userId giống Better Auth để bước xác minh đối chiếu đúng user
	const token = await createEmailVerificationToken(
		env.BETTER_AUTH_SECRET,
		pending.email,
		undefined,
		VERIFY_EMAIL_EXPIRES_IN,
		{ userId: pending.userId },
	);
	sendInBackground(verifyEmailMessage(pending, buildVerifyUrl(token)));
}

/**
 * Thay mật khẩu credential, tên và xóa ảnh của user chỉ khi user vẫn chưa xác minh tại thời điểm ghi.
 * Khóa dòng user (FOR UPDATE) trong cùng transaction để không lọt giữa lúc kiểm tra và lúc ghi;
 * bước xác minh (verifyEmailPlugin) cũng khóa dòng này trước khi đặt emailVerified, nên hai việc
 * chạy tuần tự. Trả về `true` nếu đã ghi.
 */
export async function replacePasswordIfUnverified(userId: string, hash: string, name: string): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.select({ emailVerified: user.emailVerified })
			.from(user)
			.where(eq(user.id, userId))
			.for("update");
		if (!row || row.emailVerified) return false;
		// Ghi thẳng bằng drizzle, KHÔNG qua internalAdapter.updateUser/updatePassword của Better Auth:
		// databaseHooks (user.update, account.update) và các callback của Better Auth sẽ KHÔNG chạy.
		// Nếu sau này cấu hình databaseHooks cho user/account thì phải gọi tương ứng ở đây.
		// Cùng điều kiện với internalAdapter.updatePassword của Better Auth
		const updated = await tx
			.update(account)
			.set({ password: hash })
			.where(and(eq(account.userId, userId), eq(account.providerId, "credential"), eq(account.accountId, userId)))
			.returning({ id: account.id });
		if (updated.length === 0) return false;
		await tx.update(user).set({ name, image: null, updatedAt: new Date() }).where(eq(user.id, userId));
		return true;
	});
}
