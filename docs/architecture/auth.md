# Xác thực (đăng ký, đăng nhập, quên mật khẩu)

| Thuộc tính | Giá trị |
| --- | --- |
| Trạng thái | Đề xuất (chờ chốt) |
| Ngày | 22/11/2026 |
| Yêu cầu | CB-01, PF-05 trong [spec](../spec/yeu-cau-ban-dau.md) |
| Liên quan | [Kiến trúc v1](./v1.md) (module `auth`), [task triển khai](../tasks/auth.md) |

Tài liệu này mô tả cách TOX triển khai:

- **Đăng nhập:** email + mật khẩu, Google (OAuth 2.0 / OpenID Connect), passkey (WebAuthn).
- **Đăng ký:** email + mật khẩu, có CAPTCHA, xác minh email.
- **Quên mật khẩu / đặt lại mật khẩu.**

## 1. Quyết định chính (ADR)

### 1.1 Dùng Better Auth, không tự viết từ đầu

| Phương án | Kết luận |
| --- | --- |
| **Better Auth** (mã nguồn mở, tự host) | **Chọn.** Có sẵn email/mật khẩu, Google, passkey (plugin `@better-auth/passkey`, chạy trên SimpleWebAuthn), CAPTCHA (plugin `captcha`), kiểm tra mật khẩu bị lộ (plugin `haveIBeenPwned`), rate limit. Có handler cho Express và client cho React. Dữ liệu nằm trong PostgreSQL của TOX. |
| Tự viết (`@node-rs/argon2`, `openid-client`, `@simplewebauthn/server`) | Kiểm soát tối đa nhưng tốn 3–5 tuần và nhiều chỗ dễ sai (account linking, token reset, challenge WebAuthn). |
| Passport.js | Chỉ lo phần OAuth, phần còn lại vẫn phải tự viết. |
| Auth.js (NextAuth) | Gắn với Next.js; dự án đã nhập về Better Auth và chỉ còn nhận bản vá bảo mật. |
| Lucia | v3 đã ngừng phát triển (03/2025), giờ chỉ là tài liệu tham khảo. Dùng để hiểu cách tự viết. |
| Clerk / Auth0 / Supabase Auth | Nhanh nhưng dữ liệu người dùng ở bên thứ ba, tính phí theo MAU, phụ thuộc nhà cung cấp. |
| Keycloak | Quá nặng cho MVP (thêm một server Java phải vận hành). |

Điều kiện khi dùng Better Auth:

- Phiên bản **≥ 1.6.11** (bản sửa lỗ hổng pre-account hijacking GHSA-g38m-r43w-p2q7). Đang pin **`1.7.29`** (không dùng `^`). Pin phiên bản, bật Renovate, theo dõi GitHub Security Advisories của dự án.
- Đội vẫn phải review cấu hình theo checklist ở [mục 10](#10-checklist-review-bảo-mật). Thư viện làm thay phần code, không làm thay phần cấu hình.

### 1.2 Session lưu trong DB + cookie HttpOnly, thay cho JWT

[Kiến trúc v1](./v1.md) và PF-05 đang ghi "JWT access token 15 phút + refresh token trong cookie". Tài liệu này đề xuất đổi sang **session lưu DB, ID gửi qua cookie** vì:

- Web là SPA, chạy cùng site với API, nên cookie là đủ và đơn giản nhất.
- Thu hồi được ngay (đăng xuất, đổi mật khẩu, khóa tài khoản), không phải chờ token hết hạn.
- JavaScript không đọc được cookie HttpOnly, nên XSS không lấy được phiên.
- Không phải tự làm refresh token rotation và phát hiện token bị dùng lại.

Khi có app mobile hoặc bên thứ ba gọi API, bật thêm plugin `bearer`/`jwt` của Better Auth. Khi chốt tài liệu này, cập nhật lại PF-05 trong spec.

### 1.3 Các lựa chọn khác

| Hạng mục | Lựa chọn | Lý do ngắn |
| --- | --- | --- |
| Băm mật khẩu | Argon2id, m=19 MiB, t=2, p=1 (mức tối thiểu của OWASP) | Better Auth mặc định dùng scrypt (OWASP cũng chấp nhận); override sang Argon2id bằng `@node-rs/argon2`. Benchmark trên server thật trước khi chốt. |
| CAPTCHA | Cloudflare Turnstile | Gói free không giới hạn lượt; thường không bắt giải ảnh; không cần chuyển DNS sang Cloudflare. reCAPTCHA chỉ miễn phí 10.000 lượt/tháng, dễ vượt vào mùa thi. |
| Email | Resend + React Email | API gọn. Gói free 3.000 email/tháng, tối đa 100/ngày: khi lượng đăng ký tăng thì lên gói trả phí hoặc chuyển Amazon SES. |
| Google | Redirect flow phía server (Authorization Code + PKCE) | Server giữ client secret, có sẵn trong Better Auth. Google One Tap để sau (đã chốt, AUTH-50). |
| Passkey | `@better-auth/passkey` (chạy trên SimpleWebAuthn, cần Node ≥ 22; repo đang dùng Node 24) | SimpleWebAuthn là v13 (bản plugin kéo vào), không phải v14 như thiết kế ban đầu |
| Độ dài mật khẩu tối thiểu | **12 ký tự** (đã chốt, AUTH-01) | NIST SP 800-63B-4 yêu cầu 15 khi mật khẩu là yếu tố duy nhất. TOX chọn 12 để dễ dùng, bù lại bằng kiểm tra HIBP, thanh đo độ mạnh và khuyến khích passkey/Google. Nếu muốn theo đúng NIST thì đặt 15. |

## 2. Tổng quan hệ thống

```mermaid
flowchart LR
    FE[Web React SPA<br/>better-auth/react] -->|cookie session<br/>/api/v1/auth/*| BA[Better Auth handler<br/>trong Express]
    FE -->|cookie session<br/>/api/v1/*| API[Các module khác<br/>requireSession]
    BA --> DB[(PostgreSQL<br/>user, account, session,<br/>passkey, verification)]
    API --> DB
    BA -->|siteverify| TS[Cloudflare Turnstile]
    BA -->|range/prefix| HIBP[Pwned Passwords API]
    BA -->|OIDC| GG[Google]
    BA -->|gửi mail| RS[Resend]
```

### 2.1 Cùng site là bắt buộc

Cookie session và cookie `state` của OAuth không đi qua được giữa hai domain khác nhau. Web và API phải cùng site:

- **Production:** `tox.vn` phục vụ SPA, `tox.vn/api/*` đi qua reverse proxy tới backend (khuyến nghị). Hoặc `api.tox.vn` (cùng domain gốc `tox.vn`).
- **Local:** `localhost:5173` và `localhost:8080` là cùng site (cổng không tính), chạy được ngay.

### 2.2 Gắn vào Express

Better Auth chạy dưới `/api/v1/auth/*` (đặt `basePath: "/api/v1/auth"`) để giữ tiền tố API thống nhất.

Thứ tự middleware trong `backend/src/server.ts` phải đổi: handler của Better Auth đặt **trước** `express.json()`, nếu không request sẽ bị treo.

```ts
app.set("trust proxy", env.TRUST_PROXY);
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(helmet());
app.all("/api/v1/auth/*splat", toNodeHandler(auth)); // Express 5
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(rateLimiter);
// ... các route /api/v1 khác
```

Các route khác lấy người dùng hiện tại bằng middleware:

```ts
// backend/src/common/middleware/requireSession.ts
const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
if (!session) return res.status(401).json(/* ServiceResponse.failure */);
req.user = session.user;
```

IP client: Better Auth không đọc `req.ip` của Express, nên server gắn header nội bộ `x-tox-client-ip` (lấy từ `req.ip`, tôn trọng `TRUST_PROXY`, ghi đè giá trị client gửi) trước khi chuyển request cho `toNodeHandler(auth)`; rate limit của Better Auth đọc IP từ header này (`backend/src/api/auth/clientIp.ts`).

`requireFreshSession` giống trên, nhưng chỉ nhận session vừa tạo gần đây (ví dụ trong 10 phút). Dùng cho thao tác nhạy cảm: đổi email, đổi mật khẩu, thêm/xóa passkey, liên kết/hủy liên kết Google.

Đã triển khai (AUTH-06) ở `backend/src/common/middleware/requireSession.ts`: `requireSession` trả 401 (`ServiceResponse.failure`) hoặc gắn `res.locals.session`; `requireFreshSession({ maxAgeSeconds = 600 })` trả 403 `responseObject.code = "SESSION_NOT_FRESH"`; `isSessionFresh(createdAt, maxAgeSeconds)` dùng lại được trong before hook. Ngưỡng này **riêng**: Better Auth đặt `session.freshAge: 0` (AUTH-19) để `/list-sessions` luôn dùng được, nên các endpoint có sẵn dùng `freshSessionMiddleware` của Better Auth không còn tự kiểm tra fresh: `/unlink-account` được before hook chặn bằng `isSessionFresh` (`api/auth/sessionFreshness.ts`); `/delete-user` đang tắt, nếu bật phải thêm chặn tương tự.

### 2.3 Cấu hình trung tâm (phác thảo)

```ts
// backend/src/api/auth/auth.ts
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,          // dựng mọi link trong email từ đây, không từ header Host
  basePath: "/api/v1/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.CORS_ORIGIN],
  database: drizzleAdapter(db, { provider: "pg" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 30 * 60,  // 30 phút
    password: { hash: argon2Hash, verify: argon2Verify },
    sendResetPassword: async ({ user, url }) => mailQueue.resetPassword(user, url),
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => mailQueue.verifyEmail(user, url),
    expiresIn: 24 * 60 * 60,               // 24 giờ
  },
  socialProviders: {                       // chỉ khi có đủ GOOGLE_CLIENT_ID/SECRET
    google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" },
  },
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      // KHÔNG đặt trustedProviders: Better Auth sẽ bỏ qua email_verified khi tự gộp (mục 4.3)
      requireLocalEmailVerified: true,     // KHÔNG tắt
      allowDifferentEmails: false,
    },
  },
  user: { validateUserInfo },              // quy tắc @gmail.com / hd (googleLinking.ts, mục 4.3)
  session: { freshAge: 0 },              // AUTH-19: fresh do requireFreshSession kiểm tra; expiresIn 7 ngày, updateAge 1 ngày (mặc định)
  rateLimit: { enabled: true, storage: "database", customRules: { /* mục 3.3 */ } },
  plugins: [
    captcha({ provider: "cloudflare-turnstile", secretKey: env.TURNSTILE_SECRET_KEY }),
    haveIBeenPwned(),
    passkey({ rpID: env.PASSKEY_RP_ID, rpName: "TOX", origin: env.CORS_ORIGIN }),
    passkeyUsage(), // plugin nhỏ của TOX: ghi last_used_at sau khi đăng nhập passkey thành công
  ],
});
```

Tên tùy chọn có thể khác giữa các phiên bản. Đối chiếu với tài liệu Better Auth đúng phiên bản đã pin trước khi code.

### 2.4 Biến môi trường mới

| Biến | Ở đâu | Ghi chú |
| --- | --- | --- |
| `DATABASE_URL` | backend | PostgreSQL |
| `BETTER_AUTH_SECRET` | backend | Chuỗi ngẫu nhiên ≥ 32 byte, khác nhau giữa các môi trường |
| `BETTER_AUTH_URL` | backend | URL gốc công khai, ví dụ `https://tox.vn` |
| `CORS_ORIGIN` | backend | Địa chỉ web, dùng cho CORS, `trustedOrigins` và link trong email. **Bắt buộc** khi `NODE_ENV=production` (dev/test mặc định `http://localhost:5173`); dấu `/` ở cuối bị bỏ |
| `HIBP_ENABLED` | backend | Bật kiểm tra mật khẩu đã lộ qua HIBP; mặc định bật, chỉ chuỗi `"false"` mới tắt (test đặt `false`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | backend | Từ Google Cloud Console. Không bắt buộc: thiếu một trong hai (hoặc chuỗi rỗng) thì tắt Google |
| `VITE_GOOGLE_ENABLED` | web | `"true"` thì hiện nút "Tiếp tục với Google" (biến repo `GOOGLE_ENABLED`, nhúng lúc build); mặc định ẩn |
| `TURNSTILE_SECRET_KEY` | backend | **Bắt buộc** khi `NODE_ENV=production`; dev/test mặc định secret test luôn pass `1x0000000000000000000000000000000AA` |
| `VITE_TURNSTILE_SITE_KEY` | web | Site key công khai, nhúng lúc build (biến repo `TURNSTILE_SITE_KEY`); mặc định site key test luôn pass `1x00000000000000000000AA` |
| `RESEND_API_KEY`, `MAIL_FROM` | backend | **Bắt buộc** khi `NODE_ENV=production` (thiếu thì không khởi động). `MAIL_FROM` dạng `TOX <no-reply@mail.tox.io.vn>`; dev/test mặc định `TOX <no-reply@localhost>`. Key Resend chỉ cần quyền gửi |
| `SMTP_URL` | backend | Chỉ đọc ở development: gửi thư tới Mailpit (`smtp://localhost:1025`, chạy bằng `backend/compose.dev.yaml`). Không đặt thì thư in ra log |
| `PASSKEY_RP_ID` | backend | **Bắt buộc** khi `NODE_ENV=production`, giá trị `tox.io.vn`; ở nơi khác mặc định là hostname của `CORS_ORIGIN` (`localhost`). **Không đổi sau khi chạy thật, đổi là mất toàn bộ passkey.** |

## 3. Đăng nhập bằng email + mật khẩu

### 3.1 Luồng

```mermaid
sequenceDiagram
    participant FE as Web
    participant BA as Better Auth
    participant DB as PostgreSQL
    FE->>BA: POST /sign-in/email {email, password} + x-captcha-response
    BA->>BA: Rate limit theo IP
    BA->>BA: Kiểm tra token Turnstile (plugin captcha, mục 6.2); sai thì 400/403, không tính là lần sai
    BA->>BA: Kiểm tra bộ đếm theo email (before hook, trong bộ nhớ)
    alt Đang chờ hoặc đang khóa
        BA-->>FE: 429 {code: SIGN_IN_THROTTLED / ACCOUNT_LOCKED, message, retryAfter} + Retry-After (không băm mật khẩu, không truy vấn DB)
    else Được thử
        BA->>DB: Tìm account 'credential' theo email (đã trim, lowercase)
    end
    alt Không có tài khoản
        BA->>BA: Vẫn verify với một hash giả (thời gian phản hồi như nhau)
        BA-->>FE: 401 "Email hoặc mật khẩu không đúng"
    else Sai mật khẩu
        BA->>BA: Tăng bộ đếm lần sai của email (after hook)
        BA-->>FE: 401 "Email hoặc mật khẩu không đúng"
    else Đúng
        BA->>DB: Tạo session MỚI
        BA->>BA: Xóa bộ đếm của email
        BA-->>FE: 200 + Set-Cookie (HttpOnly, Secure, SameSite=Lax)
    end
```

### 3.2 Best practices

- **Thông báo lỗi chung** cho mọi trường hợp thất bại (sai email, sai mật khẩu): "Email hoặc mật khẩu không đúng." Cùng HTTP status, cùng thời gian phản hồi. Không bao giờ trả "không tìm thấy người dùng".
- **Đang chờ hoặc đang khóa thì báo rõ** (quyết định B, AUTH-16), không dùng câu chung: "Bạn nhập sai nhiều lần. Vui lòng chờ X giây rồi thử lại." (429 `SIGN_IN_THROTTLED`) và "Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Thử lại sau X phút hoặc đặt lại mật khẩu." kèm link `/forgot-password` (429 `ACCOUNT_LOCKED`). Không lộ email có tài khoản hay không vì email không có tài khoản cũng bị đếm, chờ và khóa y hệt (cùng status, mã lỗi, thông điệp). Lý do chọn báo rõ: người dùng là học sinh/sinh viên hay dùng chung máy ở lớp; bị khóa mà không biết thì bối rối và đi xin hỗ trợ, còn biết trạng thái khóa không giúp kẻ tấn công đoán nhanh hơn.
- **Session ID mới** sau mỗi lần đăng nhập hoặc đổi quyền (chống session fixation).
- **Cookie:** `HttpOnly`, `Secure` (production), `SameSite=Lax`, không đặt `Domain` rộng nếu không cần.
- **CSRF:** `SameSite=Lax` + kiểm tra `Origin` theo `trustedOrigins` (Better Auth đã làm). Mọi thao tác thay đổi dữ liệu dùng POST/PUT/DELETE, không dùng GET.
- **Form:** cho phép dán (paste) và password manager, có nút hiện/ẩn mật khẩu, `autocomplete="username webauthn"` cho ô email và `autocomplete="current-password"` cho ô mật khẩu.
- **Rate limit chạy trước bước băm mật khẩu.** Argon2id tốn RAM (19 MiB mỗi lần), không chặn trước thì endpoint đăng nhập thành chỗ để tấn công DoS.
- **Không log** mật khẩu, token, cookie.

### 3.3 Rate limit và khóa tạm thời

OWASP không đưa ngưỡng cố định. Đề xuất ban đầu, tinh chỉnh theo log thực tế:

| Đối tượng | Ngưỡng |
| --- | --- |
| Theo tài khoản | Đã triển khai (AUTH-16): đề xuất ban đầu và cách làm thực tế ở bảng **Khóa theo tài khoản** bên dưới. Không khóa vĩnh viễn (tránh bị lợi dụng để khóa tài khoản người khác) |
| `/sign-in/*` theo IP | 20 request/phút (đã triển khai cho `/sign-in/email`, thay mặc định 3 request/10 giây của Better Auth) |
| `/sign-up/email` theo IP | 20 request/giờ (đã triển khai; lớp học dùng chung IP nên không đặt ~5). Giữ nguyên sau AUTH-12: chặn bot do Turnstile lo, lớp học vẫn cần chỗ |
| `/send-verification-email` | 3 request/giờ (đã triển khai) |
| `/verify-email-with-password` | 10 request/15 phút (đã triển khai) |
| `/request-password-reset` | Đã triển khai: 10 request/IP/giờ và 3 request/email/giờ (vượt giới hạn theo email vẫn trả 200 cùng body, không tạo token, không gửi thư) |
| `/reset-password` | 10 request/IP/15 phút (đã triển khai) |
| `/change-password` | 10 request/IP/15 phút, thay mặc định 3 request/10 giây của Better Auth; cộng giới hạn nhập sai mật khẩu hiện tại theo user, xem mục 7.4 (AUTH-18) |

**Khóa theo tài khoản (AUTH-16, đã triển khai):** `backend/src/api/auth/signInThrottle.ts`, gắn vào `beforeSignIn` / `authAfterHook` trong `hooks.ts`.

| Đề xuất | Thực tế | Ghi chú |
| --- | --- | --- |
| Bộ đếm theo tài khoản | Theo email đăng nhập (trim + lowercase), kể cả email không có tài khoản | Email viết hoa dùng chung bộ đếm. Email có khoảng trắng hai đầu vẫn tới hook và đi qua bộ đếm (đang khóa thì bị 429 `ACCOUNT_LOCKED` như email gốc), nhưng Better Auth trả 400 ở bước kiểm tra body nên không bị tính là lần sai |
| Từ lần sai thứ 5: trễ 1s, 2s, 4s… | Lần sai 5…9 phải chờ 1, 2, 4, 8, 16 giây tính từ lần sai gần nhất; thử sớm bị 429 `SIGN_IN_THROTTLED` ngay, không băm mật khẩu | Từ chối sớm, không giữ kết nối |
| Sai 10 lần: khóa 15 phút | Khóa 15 phút, mọi lần thử trong lúc khóa bị 429 `ACCOUNT_LOCKED` (kể cả đúng mật khẩu); hết khóa thì đếm lại từ 0 | Xem dạng phản hồi 429 bên dưới bảng |
| Bắt CAPTCHA từ lần sai thứ 5 | Bắt CAPTCHA **mọi lần** đăng nhập (AUTH-12, plugin `captcha` nguyên bản) | Turnstile thường không hiện gì với người dùng thật; không phải tự viết nhánh "từ lần thứ 5". CAPTCHA sai bị chặn trước before hook nên không tăng bộ đếm |
| Mở khóa bằng quên mật khẩu | Đặt lại mật khẩu thành công thì xóa bộ đếm (`onPasswordReset` trong `resetPassword.ts`) | Đăng nhập đúng cũng xóa bộ đếm |
| (không nêu) Lưu bộ đếm | **Trong bộ nhớ** sau một interface; restart/deploy thì bộ đếm về 0 | Chuyển Redis ở AUTH-52. Trần 100 000 entry, lần thử bị kẹt tự hết sau 30 giây (xem giới hạn đã biết bên dưới) |
| (không nêu) Đoán song song | Từ lần thử thứ 5 chỉ một lần chạy tại một thời điểm; một loạt request song song trên một email lọt tối đa 5 lần đoán | |

**Phản hồi 429 (hợp đồng với web):** body `{ code, message, retryAfter }`, trong đó `code` là `SIGN_IN_THROTTLED` hoặc `ACCOUNT_LOCKED` và `retryAfter` là số giây phải chờ; kèm header `Retry-After` cùng giá trị. Web đọc `retryAfter` **từ body**, vì CORS không cho trình duyệt đọc header `Retry-After`. 429 của rate limit theo IP (Better Auth) không có `code` và web báo câu chung.

**Giới hạn đã biết (xem lại ở AUTH-52):**

- Khi Map trong bộ nhớ đầy (100 000 entry), entry cũ nhất không bị khóa bị bỏ. Một loạt khoảng 100 000 email khác nhau vì vậy có thể xóa số lần sai đã đếm của nạn nhân (chưa bị khóa) và cho thêm lượt đoán.
- Mỗi lần thử đang chạy tự hết hạn sau 30 giây. Nếu server quá tải tới mức đăng nhập kéo dài quá 30 giây thì các mốc này hết hạn trước khi có kết quả, và hơn 5 lần đoán song song có thể lọt.

Bộ đếm lần sai phải gắn với **tài khoản**, không chỉ theo IP (tấn công credential stuffing dùng nhiều IP). Rate limit theo IP (`storage: memory` của Better Auth) và bộ đếm theo email hiện đều lưu trong bộ nhớ, đủ cho 1 instance; chuyển sang Redis ở AUTH-52, trước khi chạy từ 2 instance trở lên.

## 4. Đăng nhập bằng Google

### 4.1 Luồng (Authorization Code + PKCE)

```mermaid
sequenceDiagram
    participant FE as Web
    participant BA as Better Auth
    participant G as Google
    FE->>BA: signIn.social({ provider: "google", callbackURL })
    BA->>BA: Sinh state, nonce, code_verifier (PKCE S256), lưu cookie tạm 10 phút
    BA-->>FE: Redirect tới accounts.google.com (scope: openid email profile)
    FE->>G: Người dùng đồng ý
    G-->>BA: GET /callback/google?code&state
    BA->>BA: So khớp state TRƯỚC mọi xử lý
    BA->>G: Đổi code + code_verifier lấy token
    BA->>BA: Verify ID token: chữ ký, iss, aud = client ID, exp, nonce
    BA->>BA: Tìm account theo (google, sub); xử lý linking (mục 4.3)
    BA-->>FE: Set-Cookie session, redirect về callbackURL
```

### 4.2 Cấu hình Google Cloud Console

1. Tạo project, cấu hình OAuth consent screen: tên "TOX", logo, link trang chủ, chính sách quyền riêng tư, điều khoản.
2. Tạo OAuth client ID loại **Web application**.
3. Authorized JavaScript origins: `https://tox.vn`, `http://localhost:5173`.
4. Authorized redirect URIs: `https://tox.vn/api/v1/auth/callback/google`, `http://localhost:8080/api/v1/auth/callback/google`.
5. Chỉ xin scope `openid email profile` (không cần Google duyệt). Không xin scope Gmail/Drive.
6. Chuyển app sang **In production**. Ở chế độ Testing chỉ test user đăng nhập được.

### 4.3 Liên kết tài khoản (account linking)

Đây là chỗ dễ có lỗ hổng nhất. Ví dụ tấn công "pre-account hijacking": kẻ xấu đăng ký trước `nannhan@gmail.com` bằng mật khẩu (không xác minh được email). Sau đó nạn nhân đăng nhập bằng Google, hệ thống tự liên kết vào tài khoản của kẻ xấu, và kẻ xấu vẫn đăng nhập được bằng mật khẩu.

Quy tắc của TOX:

- Định danh tài khoản Google bằng `sub`, **không** dùng email làm khóa.
- Chỉ tự động liên kết khi Google trả `email_verified = true` **và** email của tài khoản TOX đã được xác minh (`requireLocalEmailVerified: true`).
- Nếu tài khoản TOX chưa xác minh email: không liên kết; yêu cầu người dùng đăng nhập bằng mật khẩu trước rồi liên kết trong trang Bảo mật.
- **Đã chốt (AUTH-01):** chỉ tự liên kết khi email có đuôi `@gmail.com` hoặc ID token có `hd` (Google Workspace). Với email khác, Google không phải bên quản lý hộp thư nên `email_verified` có thể không còn đúng. Các trường hợp này bắt người dùng liên kết thủ công khi đã đăng nhập.
- Liên kết/hủy liên kết thủ công yêu cầu fresh session. Không cho hủy phương thức đăng nhập cuối cùng.

**Cách thực thi (AUTH-32, Better Auth 1.7.29):**

- **Không** đặt `trustedProviders: ["google"]`. Với provider "tin cậy", Better Auth tự gộp kể cả khi Google báo
  `email_verified = false`. Không đặt thì Better Auth tự đòi `email_verified = true`.
- Quy tắc `@gmail.com`/`hd` nằm trong `user.validateUserInfo` (`backend/src/api/auth/googleLinking.ts`). Hook nhận
  payload ID token (`source.oauth.profile`), chạy trước khi tạo user (`create-user`) và trước khi gộp
  (`link-account`); hook lỗi thì Better Auth từ chối (fail-closed).
  - Tạo tài khoản mới từ Google mà `email_verified` không phải `true`: từ chối, mã `google_email_not_verified`.
  - Tự gộp không đủ điều kiện: từ chối, mã `account_not_linked` (cùng mã Better Auth dùng khi email TOX chưa xác minh).
  - Liên kết thủ công (`linkSocial`, AUTH-33) nhận biết qua `getOAuthState().link` và không áp quy tắc `@gmail.com`/`hd`.
- Lỗi ở callback chuyển về `${CORS_ORIGIN}/login?error=<mã>` (`errorCallbackURL` của web và `onAPIError.errorURL`).
  Web chỉ hiện câu tiếng Việt theo mã, không hiện `error_description`.
- Hệ quả phụ: khi có `validateUserInfo`, `internalAdapter.createUser` gọi ngoài một request bị từ chối
  (`validation_context_missing`). Script/test cần tạo user thì chèn thẳng vào DB hoặc đi qua endpoint.

**Liên kết / hủy liên kết thủ công (AUTH-33, đã triển khai):**

- Trang `/settings/security`, khối "Tài khoản liên kết" (`web/src/features/linked-accounts`). Dùng endpoint có sẵn:
  `/list-accounts`, `/link-social` (`callbackURL` `/settings/security?linked=google`, `errorCallbackURL`
  `/settings/security`), `/unlink-account`. Khối ẩn khi `VITE_GOOGLE_ENABLED` khác `true`.
- Before hook (`hooks.ts`) chặn **cả** `/link-social` và `/unlink-account` khi phiên tạo từ 10 phút trở lên: 403
  `SESSION_NOT_FRESH`. `/link-social` kèm `idToken` (liên kết thẳng, không chuyển trang) bị từ chối, 400
  `ID_TOKEN_LINK_DISABLED`, vì đường đó không có OAuth state nên không gửi được thư báo. Web hiện "Vì an toàn, hãy đăng nhập lại" với nút đăng xuất rồi về
  `/login?redirectTo=/settings/security`.
- `/unlink-account` không cho hủy tài khoản `credential` (400 `CANNOT_UNLINK_PASSWORD`; chỉ xét tài khoản của chính
  user, `accountId` của người khác vẫn ra `ACCOUNT_NOT_FOUND`). Cách đăng nhập cuối cùng do Better Auth chặn
  (`FAILED_TO_UNLINK_LAST_ACCOUNT`); tài khoản chỉ có Google không hủy được (đặt mật khẩu lần đầu là AUTH-45).
- Quy tắc của Better Auth giữ nguyên: Google phải báo `email_verified`, email Google trùng email TOX
  (`allowDifferentEmails: false`), tài khoản Google chưa gắn user khác. Lỗi về `/settings/security?error=<mã>`
  (`email_does_not_match`, `account_already_linked_to_different_user`, `unable_to_link_account`, `access_denied`).
- Thư báo: hủy liên kết Google thành công (after hook `/unlink-account`); liên kết thủ công thành công
  (`databaseHooks.account.create.after` → `googleLinkNotice.ts`, chỉ khi `getOAuthState().link`, nên đăng ký mới và
  tự gộp không gửi). Rate limit mỗi đường 10/phút/IP.

### 4.4 Lỗi cần tránh

- Không kiểm tra `state`, hoặc tin ID token do client gửi lên mà không verify.
- Quên kiểm tra `aud`.
- `callbackURL` không giới hạn, thành open redirect. Chỉ cho phép đường dẫn nội bộ.
- Lưu access token của Google dạng rõ. TOX không cần gọi API Google; Better Auth vẫn lưu token nên bật `encryptOAuthTokens`.

### 4.5 Google One Tap (đã chốt làm sau, AUTH-50)

Plugin `one-tap` của Better Auth. Server vẫn phải verify ID token và cookie `g_csrf_token`. Khi bật, thêm `https://accounts.google.com/gsi/` vào CSP (`script-src`, `frame-src`, `connect-src`).

## 5. Passkey (WebAuthn)

### 5.1 Tạo passkey (người dùng đã đăng nhập)

1. Web gọi `authClient.passkey.addPasskey({ name })`.
2. Server (qua before hook) kiểm tra **fresh session** (10 phút, 403 `SESSION_NOT_FRESH`; kiểm tra của plugin bị `freshAge: 0` vô hiệu nên TOX tự làm) rồi sinh registration options: `rpID`, `rpName: "TOX"`, `userID` là ID ngẫu nhiên (**không** dùng email), `attestationType: "none"`, `excludeCredentials` là các passkey đã có, `residentKey: "required"`, `userVerification: "preferred"`.
3. Challenge lưu ở server, sống ~5 phút, **chỉ dùng một lần**.
4. Trình duyệt tạo passkey, gửi kết quả về. Server verify với `expectedOrigin` và `expectedRPID` lấy từ cấu hình (**không** lấy từ header request).
5. Lưu: `credentialID`, `publicKey`, `counter`, `transports`, `deviceType`, `backedUp`, `aaguid`, tên. Gửi email "Tài khoản của bạn vừa được thêm passkey mới" (tên passkey, giờ theo `Asia/Ho_Chi_Minh`, IP nếu có).

Hành vi thật (AUTH-40, 42):

- `verify-registration` cũng cần fresh session; `createSession: true` bị từ chối (400 `CREATE_SESSION_DISABLED`). Tên passkey: cắt khoảng trắng đầu/cuối, 1–50 ký tự, không ký tự điều khiển (400 `INVALID_PASSKEY_NAME`). Origin lấy từ `CORS_ORIGIN`.
- Rate limit theo IP: `generate-authenticate-options` 60/phút (Conditional UI gọi mỗi lần mở `/login`, lớp học dùng chung IP), `verify-authentication` 20/phút, `generate-register-options` và `verify-registration` 10/phút, `update-passkey` và `delete-passkey` 30/phút.
- Xóa passkey cũng cần fresh session và gửi thư báo (thêm so với mô tả ban đầu); đổi tên không cần fresh. Chưa ghi `auth_event` (để AUTH-20).

Thời điểm gợi ý tạo passkey: ngay sau lần đăng nhập bằng mật khẩu hoặc Google, và trong trang Bảo mật.

### 5.2 Đăng nhập bằng passkey

- **Nút "Đăng nhập bằng passkey":** `authClient.signIn.passkey()`, `allowCredentials` rỗng (discoverable credential), người dùng không cần nhập email. Không CAPTCHA (có chữ ký trình duyệt và thử thách dùng một lần) và không đặt lại bộ đếm sai mật khẩu.
- **Conditional UI (passkey hiện trong gợi ý autofill của ô email):** khi trang đăng nhập tải xong, nếu `PublicKeyCredential.isConditionalMediationAvailable()` trả true thì gọi `authClient.signIn.passkey({ autoFill: true })`. Ô email cần `autocomplete="username webauthn"`. Trình duyệt không hỗ trợ thì form vẫn chạy bình thường; lỗi của autofill bị bỏ qua, không hiện gì.
- Server tra `credentialID` ra người dùng, verify chữ ký, cập nhật `counter`, `backedUp`, `lastUsedAt`, tạo session mới.
- **Counter:** passkey đồng bộ (iCloud Keychain, Google Password Manager) thường luôn trả `0`. Chỉ cảnh báo khi counter giảm từ một giá trị khác 0, không bắt buộc counter phải tăng.

### 5.3 Quản lý và khôi phục

- Mỗi người dùng có thể có nhiều passkey. Trang Bảo mật hiển thị tên (gợi ý từ AAGUID), ngày tạo, lần dùng cuối; cho đổi tên và xóa (xóa cần fresh session).
- Mất passkey: khôi phục qua email (luồng quên mật khẩu để đặt mật khẩu, rồi thêm passkey mới) hoặc qua Google nếu đã liên kết. Không dùng câu hỏi bảo mật.
- Không cho xóa phương thức đăng nhập cuối cùng: passkey chỉ tồn tại bên cạnh mật khẩu hoặc Google nên xóa passkey không bao giờ gỡ phương thức cuối. Xóa không có hộp thoại xác nhận.
- **Rủi ro chấp nhận: passkey sống qua đặt lại mật khẩu.** Đặt lại mật khẩu thu hồi mọi session nhưng không xóa passkey. Ai từng có mật khẩu (và phiên fresh) đều thêm được passkey, nên sau khi chủ tài khoản đặt lại mật khẩu, passkey đó vẫn đăng nhập được. Giảm thiểu: mỗi lần thêm passkey đều có thư "Tài khoản của bạn vừa được thêm passkey" để chủ tài khoản vào trang Bảo mật xóa passkey lạ. Chưa sửa code (có thể liệt kê passkey trong thư đặt lại/đã đổi mật khẩu sau này).
- Khôi phục (AUTH-45) có test: tài khoản chỉ có Google đặt được mật khẩu lần đầu qua quên mật khẩu; thư đặt lại ghi "đặt mật khẩu" và "tài khoản của bạn không thay đổi".
- **Gợi ý tạo passkey (AUTH-44):** hiện sau đăng nhập khi phiên < 10 phút, chưa có passkey, trình duyệt có platform authenticator, không ở `/settings/security`. "Để sau" lưu `localStorage` theo user trong 30 ngày. Phiên hết fresh thì tự ẩn (hẹn giờ tới `sessionCreatedAt` + 10 phút, không cần chuyển trang). Tạo xong thì thay các nút bằng câu báo ngắn "Đã tạo passkey. Lần sau bạn có thể đăng nhập bằng passkey.", ẩn sau 5 giây hoặc khi chuyển trang.

### 5.4 Kiểm thử

Chrome DevTools có virtual authenticator (tab WebAuthn). E2E dùng Playwright 1.63 + CDP `WebAuthn.addVirtualAuthenticator` (AUTH-46): `pnpm e2e` trong `web/`, 5 kịch bản (đăng nhập mật khẩu → lời mời → tạo passkey; đăng nhập bằng nút passkey; autofill; đổi tên → xóa → đăng nhập passkey báo lỗi chung; "Để sau" ở lời mời → tải lại không còn lời mời). Dữ liệu mồi: `E2E_SEED=1 pnpm e2e:seed` trong `backend/` (từ chối chạy nếu thiếu `E2E_SEED=1` hoặc `NODE_ENV=production`). CI có job `e2e` (postgres:16), chặn deploy khi lỗi. Chromium headless không có dropdown autofill nên kịch bản autofill chỉ kiểm tra mở `/login` là đăng nhập được.

## 6. Đăng ký bằng email + mật khẩu (có CAPTCHA)

### 6.1 Luồng

```mermaid
sequenceDiagram
    participant FE as Web
    participant BA as Better Auth
    participant CF as Turnstile
    participant H as HIBP
    participant M as Hàng đợi email
    FE->>BA: POST /sign-up/email {name, email, password} + x-captcha-response
    BA->>CF: siteverify(secret, token, remoteip)
    CF-->>BA: success / fail (lỗi hoặc timeout thì chặn: fail-closed)
    BA->>BA: Rate limit IP, validate email, chính sách mật khẩu
    BA->>H: GET /range/{5 ký tự đầu SHA-1} (Add-Padding: true)
    H-->>BA: Danh sách hậu tố, so ở server
    alt Email chưa có
        BA->>BA: Băm mật khẩu, tạo user email_verified=false
        BA->>M: Email xác minh
    else Email đã có
        BA->>M: Email báo chủ tài khoản "có người vừa thử đăng ký bằng email của bạn"
    end
    BA-->>FE: Luôn cùng một thông điệp: "Đã gửi link kích hoạt tới email bạn nhập"
```

### 6.2 CAPTCHA (Cloudflare Turnstile)

Đã triển khai (AUTH-12). Thiết kế chi tiết: [docs/superpowers/specs/2026-12-02-auth-12-turnstile-design.md](../superpowers/specs/2026-12-02-auth-12-turnstile-design.md).

- Áp dụng cho `/sign-up/email`, `/sign-in/email`, `/request-password-reset` (endpoint mặc định của plugin), **mọi lần**, kể cả đăng nhập.
- **Server:** plugin `captcha` của Better Auth (`backend/src/api/auth/captcha.ts`), chạy ở `onRequest`: sau rate limit theo IP, trước before hook. Gửi `remoteip` là IP tin cậy (`x-tox-client-ip`). Production chỉ nhận token phát cho hostname của `CORS_ORIGIN`; dev/test không kiểm tra hostname (key test không trả hostname của TOX).
- **Fail-closed:** Cloudflare lỗi hoặc quá 10 giây thì từ chối. Mã lỗi: 400 `MISSING_RESPONSE` (thiếu header), 403 `VERIFICATION_FAILED` (token sai/đã dùng/sai hostname), 500 `UNKNOWN_ERROR` (Cloudflare lỗi). Body `{ code, message }`, web tự dịch sang tiếng Việt (`toCaptchaErrorMessage`).
- **Web:** `@marsidev/react-turnstile`, `useCaptcha` + `CaptchaField` dùng chung (`web/src/shared`). Widget chạy ngay khi mở trang, `appearance: 'interaction-only'` (chỉ hiện ô tick khi Cloudflare cần), tự lấy token mới khi hết hạn. Token gửi qua header `x-captcha-response`. Nút gửi bị khóa ("Đang kiểm tra bảo mật…") tới khi có token. Token chỉ dùng được một lần: `captcha.submit()` reset widget sau mỗi lần gửi, thành công hay lỗi. Widget không tải được thì báo "Không tải được bước kiểm tra bảo mật…".
- **Test:** test backend giả lập siteverify (`backend/src/test/captchaStub.ts`), không gọi mạng. `captchaLive.test.ts` gọi Cloudflare thật bằng secret test luôn pass/luôn fail, chỉ chạy khi `TURNSTILE_LIVE=1`. Test web dùng widget giả (`web/src/shared/lib/testing`).
- **CSP:** chưa có CSP (AUTH-51). Khi thêm, cho phép `https://challenges.cloudflare.com` ở `script-src` và `frame-src`, không rộng hơn.

### 6.3 Chính sách mật khẩu (theo NIST SP 800-63B-4)

- Tối thiểu 12 ký tự (xem [1.3](#13-các-lựa-chọn-khác)), tối đa 128. Chấp nhận Unicode và khoảng trắng, không cắt bớt.
- **Không** bắt có chữ hoa/số/ký tự đặc biệt, **không** bắt đổi định kỳ. Chỉ bắt đổi khi có dấu hiệu bị lộ.
- Chặn: mật khẩu phổ biến, chứa "tox"/"toeic", trùng email, và mật khẩu đã lộ theo HIBP.
- HIBP dùng k-anonymity: chỉ gửi 5 ký tự đầu của SHA-1, không gửi mật khẩu hay hash đầy đủ. HIBP không phản hồi (timeout 2s) thì cho qua và ghi log (fail-open). Đã triển khai bằng code của TOX (`password.ts`), không dùng plugin `haveIBeenPwned` vì plugin đó fail-closed (HIBP lỗi thì chặn đăng ký).
- Thanh đo độ mạnh ở web bằng `zxcvbn-ts`, gợi ý dùng cụm từ (passphrase).

### 6.4 Xác minh email

- Hết hạn 24 giờ. Gửi lại có rate limit.
- Trang `/verify-email` cần người dùng bấm nút xác nhận (gửi POST), không xác minh ngay khi mở link. Lý do: trình quét link của một số dịch vụ email tự mở link và làm mất token.

**Lệch so với đề xuất ban đầu (đã triển khai):**

| Đề xuất ban đầu | Thực tế | Lý do |
| --- | --- | --- |
| Token ngẫu nhiên, DB lưu SHA-256, dùng một lần | Token là JWT HS256 không trạng thái của Better Auth, hạn 24 giờ; không dùng một lần, gửi lại không vô hiệu hóa token cũ | Dùng đúng cơ chế có sẵn của thư viện, tránh tự viết thêm bảng token |
| `GET /verify-email` xác minh | Tắt `GET /verify-email`; thay bằng `POST /api/v1/auth/verify-email-with-password` `{ token, password }` | Nhập lại mật khẩu để chống pre-account hijacking: kẻ chiếm email chưa xác minh không thể xác minh thay chủ |
| Đăng ký lại bằng email chưa xác minh bị bỏ qua | Đăng ký lại bằng email chưa xác minh thì **thay mật khẩu, thay tên bằng tên mới và xóa ảnh** (sau khi request qua validate, chỉ khi lúc ghi vẫn chưa xác minh, khóa dòng), rồi gửi link mới chào bằng tên mới | Chủ thật đăng ký lại sẽ lấy lại quyền; mật khẩu, tên và ảnh của kẻ chiếm trước bị bỏ |
| Link `…/verify-email?token=…` | Link `${CORS_ORIGIN}/verify-email#token=…` | Dấu `#` không gửi lên server nên token không lọt vào log, Referer |

Tên khi đăng ký: server từ chối (400 `INVALID_NAME`) tên không phải chuỗi, rỗng sau khi trim, dài hơn 100 ký tự hoặc có ký tự điều khiển/xuống dòng. Kiểm tra chạy trước mọi truy vấn DB nên phản hồi giống nhau cho email mới và email đã có.

Ghi thẳng DB: thay mật khẩu/tên khi đăng ký lại (`hooks.ts`), đặt `emailVerified` khi xác minh (`verifyEmailPlugin.ts`) và đánh dấu đã xác minh sau khi đặt lại mật khẩu (`markVerifiedAfterReset` trong `resetPassword.ts`, khóa dòng `SELECT … FOR UPDATE` và kiểm lại mật khẩu đang lưu bằng `verifyPassword`) ghi bằng Drizzle, **không** qua `internalAdapter.updateUser`, nên `databaseHooks` và `afterEmailVerification` của Better Auth không chạy. Khi thêm các hook đó phải gọi tương ứng ở ba chỗ này.

Việc còn để lại:
- Thời gian phản hồi giữa các nhánh đăng ký: **đã làm đều ở AUTH-16** bằng thời gian phản hồi tối thiểu 1000 ms cho `POST /sign-up/email` (`AUTH_RESPONSE_FLOORS_MS` trong `minResponseTime.ts`, middleware đặt trước `toNodeHandler(auth)` trong `server.ts`, áp cho mọi phản hồi của đường này). Số đo trong sandbox (PGlite trong bộ nhớ, HIBP tắt, 30 request/nhánh): p95 email mới 50,1 ms, email đã xác minh 43,3 ms, chưa xác minh 50,3 ms. Ngưỡng 1000 ms là **giá trị khởi điểm của thiết kế**, không phải số đo: sandbox không có độ trễ DB thật và HIBP (timeout 2 giây), nên **phải đo lại trên server thật** rồi chỉnh. Trong test ngưỡng là 0.
- Email cảnh báo "có người thử đăng ký" gửi mỗi lần đăng ký trùng email đã xác minh; rate limit hiện chỉ theo IP nên có thể bị dùng để spam một người nhận. Cần giới hạn theo người nhận.

Ghi chú khác: cột `timestamp` của session/verification là `timestamptz`; test bật tường minh kiểm tra origin của Better Auth; `ConsoleMailer` (in link ra log) chỉ dùng ở dev/test, production từ chối khởi động cho tới khi AUTH-08 có mailer thật.
- Chưa xác minh thì không đăng nhập được (`requireEmailVerification: true`). Câu hỏi cho sản phẩm: có cho khách làm bài thử trước rồi mới bắt xác minh khi lưu kết quả không? **Đã chốt (AUTH-01): không**, xem mục 12.

### 6.5 Chống tài khoản rác

Turnstile, rate limit theo IP, chặn domain email dùng một lần (danh sách mở, cập nhật định kỳ), theo dõi tỷ lệ đăng ký không xác minh.

## 7. Quên mật khẩu / đặt lại mật khẩu

### 7.1 Luồng

```mermaid
sequenceDiagram
    participant FE as Web
    participant BA as Better Auth
    participant DB as PostgreSQL
    participant M as Hàng đợi email
    FE->>BA: POST /request-password-reset {email, redirectTo} + captcha
    BA->>BA: Rate limit (email + IP)
    opt Tài khoản tồn tại
        BA->>DB: Vô hiệu token cũ, lưu SHA-256(token mới), hết hạn 30 phút
        BA->>M: Email link https://tox.vn/reset-password?token=…
    end
    BA-->>FE: Luôn cùng thông điệp, cùng thời gian phản hồi
    FE->>BA: POST /reset-password {token, newPassword}
    BA->>DB: Transaction: kiểm tra token, đổi hash, đánh dấu token đã dùng
    BA->>DB: Thu hồi MỌI session của người dùng
    BA->>M: Email "Mật khẩu của bạn vừa được thay đổi"
    BA-->>FE: 200, chuyển về trang đăng nhập (không tự đăng nhập)
```

### 7.2 Best practices

- Thông điệp luôn giống nhau: "Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật khẩu." Gửi email qua hàng đợi để thời gian phản hồi không để lộ tài khoản có tồn tại hay không.
- Token ≥ 128 bit, lưu SHA-256, hết hạn 30 phút, dùng một lần.
- Không thay đổi gì trên tài khoản (không khóa, không đổi mật khẩu) khi mới chỉ có yêu cầu reset.
- **Link dựng từ `BETTER_AUTH_URL`, không từ header `Host`/`X-Forwarded-Host`** (chống password reset poisoning). `redirectTo` chỉ nhận đường dẫn nội bộ.
- Áp lại chính sách mật khẩu và HIBP cho mật khẩu mới.
- Sau khi đặt lại: thu hồi mọi session, không tự đăng nhập, gửi email thông báo kèm cách liên hệ nếu không phải họ.
- Tài khoản chỉ dùng Google/passkey: vẫn trả thông điệp chung; email gửi đi cho phép đặt mật khẩu lần đầu. Đây cũng là đường khôi phục khi mất passkey.
- Đổi mật khẩu khi đang đăng nhập: yêu cầu mật khẩu hiện tại (hoặc fresh session), sau đó thu hồi các session khác. Cách làm thực tế: mục 7.4.

**Lệch so với đề xuất ban đầu (đã triển khai):**

| Đề xuất ban đầu | Thực tế | Lý do |
| --- | --- | --- |
| Link `https://tox.vn/reset-password?token=…`, dựng từ `BETTER_AUTH_URL` | Link `${CORS_ORIGIN}/reset-password#token=…` | Trang đặt lại nằm ở web; `#` giữ token khỏi log và Referer. Vẫn dựng từ cấu hình, không từ header |
| `redirectTo` chỉ nhận đường dẫn nội bộ | Không dùng `redirectTo`; link không chứa nó | Không có chỗ cần chuyển hướng tùy biến, hết rủi ro open redirect |
| Gửi qua hàng đợi, cùng thời gian phản hồi | Gửi nền bằng `sendInBackground`. Nhánh có tài khoản thêm 1 INSERT so với 1 SELECT của nhánh không có; AUTH-16 làm đều bằng thời gian phản hồi tối thiểu 300 ms | Chênh nhỏ (p95 sandbox 11,7 ms so với 5,3 ms); ngưỡng 300 ms chưa đo trên server thật |
| Email "mật khẩu đã thay đổi" kèm cách liên hệ | Chưa có dòng liên hệ | Chưa có trang `/contact` thật |
| Token lưu SHA-256 | `verification.storeIdentifier` với tiền tố `reset-password:` lưu `reset-password:` + base64url(sha256(identifier đầy đủ)) (`node:crypto`) | Giữ tiền tố để xóa link cũ khi cấp link mới (bản ghi `value = userId`, cùng tiền tố, `createdAt` trước token mới; chạy nền) |
| Rate limit ~3/email/giờ | Vượt giới hạn theo email vẫn trả 200, không có token, không gửi thư. Chuỗi không thể là email (thiếu `@` hoặc quá 254 ký tự) không vào bộ đếm, để Better Auth tự xử lý | Trả 429 theo email sẽ lộ email vừa được xin link. Bộ đếm nằm trong bộ nhớ và chạy trước khi Better Auth kiểm tra body: không giữ chuỗi tùy ý để tránh phình bộ nhớ |
| Chặn `GET /reset-password/:token` bằng `disabledPaths` | Chặn trong before hook (`authBeforeHook`, GET + path bắt đầu `/reset-password/` trả 404) | `disabledPaths` so khớp nguyên chuỗi nên không tắt được path có tham số; route Express bị vượt bằng `/x/../` vì Better Auth chuẩn hóa lại URL |
| Hook ghi nhớ mật khẩu mới qua `ctx.context` | WeakMap theo đối tượng `Request` (`takePendingResetPassword`) | `onPasswordReset` đọc lại đúng request đã qua before hook |
| Chính sách mật khẩu theo `token` trong body | Before hook lấy token như endpoint (body nếu không rỗng, không thì `?token=`) | Không né được chính sách và HIBP bằng cách dời token sang query string |

Đã có CAPTCHA (AUTH-12, mục 6.2). Thời gian phản hồi giữa email có/không có tài khoản **đã làm đều ở AUTH-16**: thời gian tối thiểu 300 ms cho `POST /request-password-reset` (cùng cơ chế `minResponseTime` như đăng ký ở mục 6.4). Số đo sandbox (PGlite trong bộ nhớ, 30 request/nhánh): p95 có tài khoản 11,7 ms, không có tài khoản 5,3 ms. 300 ms là giá trị khởi điểm của thiết kế, không phải số đo (sandbox không có độ trễ DB thật), **phải đo lại trên server thật**.

**Đánh đổi đã biết:** bất kỳ ai biết email của nạn nhân cũng dùng hết được 3 lượt xin link/giờ của email đó (trả 200 im lặng, nạn nhân không nhận được thư trong giờ đó). Đáng chú ý với AUTH-16 vì quên mật khẩu là đường mở khóa tài khoản bị khóa tạm: kẻ tấn công vừa khóa vừa chặn đường mở khóa. **Giữ nguyên đánh đổi này** (AUTH-16 không đổi): khóa tự hết sau 15 phút nên nạn nhân không bị chặn vĩnh viễn. Xem lại ở AUTH-12: vẫn giữ, nhưng giờ mỗi lượt xin link cần một token Turnstile, nên đốt hết lượt của nạn nhân phải qua CAPTCHA chứ không còn là một vòng lặp `curl`.

### 7.3 Email

- Resend + React Email, tiếng Việt, luôn có bản text thuần, không đặt token trong tiêu đề.
- Cấu hình SPF, DKIM, DMARC cho domain gửi (ví dụ `mail.tox.vn`).
- Local dùng Mailpit (hoặc in link ra log) thay cho gửi thật.
- MVP chưa có hàng đợi ([v1](./v1.md) mục 6): gửi bất đồng bộ (không `await` trong request, bắt lỗi và log). Khi có BullMQ thì chuyển sang hàng đợi.

### 7.4 Đổi mật khẩu khi đang đăng nhập (AUTH-18, đã triển khai)

- Web: trang `/settings/security`, khối "Đổi mật khẩu" (`features/change-password`): mật khẩu hiện tại + mật khẩu mới
  (thanh đo độ mạnh, không có ô nhập lại), chặn phía client khi mật khẩu mới trùng mật khẩu hiện tại. Không CAPTCHA.
  Ô mật khẩu hiện tại **không cho tự điền** (`autocomplete="off"`, thuộc tính bỏ qua của 1Password/LastPass/Bitwarden,
  không có ô username ẩn) để người khác ngồi ở máy đang đăng nhập sẵn không đổi được mật khẩu nhờ trình duyệt điền hộ.
  Đây là biện pháp phía trình duyệt, không chắc chắn: trình duyệt có thể bỏ qua `autocomplete="off"`, và người dùng vẫn
  chọn được mật khẩu đã lưu từ danh sách gợi ý. Chặn triệt để cần xác nhận qua email (chưa làm).
  Thành công thì xóa form, báo "Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.", người dùng ở lại trang.
- Backend: endpoint `POST /api/v1/auth/change-password` của Better Auth, siết ở `beforeChangePassword` /
  `afterChangePassword` (`hooks.ts`):
  - mật khẩu mới qua `assertPasswordAllowed` (cùng chính sách đăng ký/đặt lại, kể cả HIBP), vi phạm thì 400 với mã
    chính sách trước khi endpoint chạy;
  - **luôn** thu hồi các phiên khác: hook ghi đè `revokeOtherSessions: true` (client gửi `false` cũng vô ích); Better
    Auth cấp phiên mới cho thiết bị đang dùng;
  - nhập sai mật khẩu hiện tại (`INVALID_PASSWORD`) **5 lần trong 15 phút theo user** thì 429
    `CHANGE_PASSWORD_THROTTLED` (body `{ code, message, retryAfter }` + header `Retry-After`), không so mật khẩu.
    Bộ đếm `changePasswordThrottle.ts` trong bộ nhớ, tách khỏi bộ đếm đăng nhập để kẻ đã có phiên không khóa được
    đăng nhập của chủ tài khoản; lần đang chạy được tính như đã sai (song song không lọt quá 5 lần). Vi phạm chính
    sách và lỗi khác không tính là sai;
  - thành công: xóa bộ đếm, xóa bộ đếm đăng nhập sai theo email (`signInThrottle.clear`), gửi thư "Mật khẩu TOX của
    bạn vừa được thay đổi".
- Không dùng fresh session (mục 2.2): đã bắt nhập mật khẩu hiện tại. Chưa ghi `auth_event` (AUTH-20).

## 8. Mô hình dữ liệu

Bảng do Better Auth tạo (tên theo schema của Better Auth, migration bằng Drizzle), cộng thêm `auth_event`.

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : "có"
    USER ||--o{ SESSION : "có"
    USER ||--o{ PASSKEY : "có"
    USER ||--o{ AUTH_EVENT : "sinh ra"

    USER {
        uuid id
        citext email "UNIQUE, đã lowercase"
        bool email_verified
        string name
        string image
        string role "student, premium, editor, reviewer, admin"
        timestamp locked_until
        timestamp created_at
    }
    ACCOUNT {
        uuid id
        uuid user_id
        string provider_id "credential | google"
        string account_id "Google: sub; credential: user_id"
        string password "chỉ với credential, hash Argon2id"
        timestamp created_at
    }
    SESSION {
        uuid id
        uuid user_id
        string token "UNIQUE"
        timestamp expires_at
        string ip_address
        string user_agent
    }
    PASSKEY {
        uuid id
        uuid user_id
        string credential_id "UNIQUE, base64url"
        string public_key
        bigint counter
        string device_type "singleDevice | multiDevice"
        bool backed_up
        string transports
        string aaguid
        string name
        timestamp last_used_at "NULL nếu chưa dùng; plugin passkeyUsage ghi"
        timestamp created_at
    }
    VERIFICATION {
        uuid id
        string identifier "email-verify:..., reset-password:..."
        string value "hash của token"
        timestamp expires_at
    }
    AUTH_EVENT {
        uuid id
        uuid user_id "NULL nếu chưa xác định"
        string type "sign_in, sign_in_failed, sign_up, reset_requested, password_changed, passkey_added, google_linked, ..."
        bool success
        string ip
        string user_agent
        jsonb meta
        timestamp created_at
    }
```

Ghi chú:

- Mật khẩu nằm ở `account` (provider `credential`), không ở `user`. Nhờ vậy người dùng chỉ có Google hoặc chỉ có passkey vẫn hợp lệ.
- Ràng buộc `UNIQUE(provider_id, account_id)` trên `account`.
- `auth_event` không bao giờ chứa mật khẩu, token, cookie. Giữ 90 ngày (chờ chốt).
- `role` (RBAC trong v1) thêm qua `additionalFields` của Better Auth hoặc plugin `admin`.

## 9. Cấu trúc code

### Backend

```
backend/src/
├── api/auth/
│   ├── auth.ts             # betterAuth({...}): cấu hình trung tâm
│   ├── password.ts         # hash/verify Argon2id, chính sách mật khẩu
│   ├── hooks.ts            # ghi auth_event, chặn domain email rác
│   └── emails.tsx          # dựng thư (MailMessage) từ template
├── emails/                 # template React Email dùng chung: Layout, VerifyEmail, SignupAttempt (sau: reset, password-changed, passkey-added)
│                           # api/auth/passkey.ts: hook fresh/tên, thư thêm/xóa, plugin passkeyUsage (last_used_at)
├── common/mailer/          # Mailer: ResendMailer (production), SmtpMailer (Mailpit ở local), ConsoleMailer; sendInBackground
├── common/middleware/
│   └── requireSession.ts   # requireSession, requireFreshSession, isSessionFresh (AUTH-06)
└── db/                     # Drizzle: schema, migration
```

### Web (FSD)

```
web/src/
├── shared/api/auth-client.ts        # createAuthClient({ baseURL, basePath }) + passkeyClient()
├── entities/session/                # thay Zustand store hiện tại bằng useSession() của Better Auth
├── features/
│   ├── sign-in/                     # form email+mật khẩu, nút Google, nút passkey, conditional UI
│   ├── sign-up/                     # form + Turnstile + thanh đo độ mạnh
│   ├── reset-password/              # quên mật khẩu, đặt lại mật khẩu
│   ├── change-password/             # khối đổi mật khẩu (AUTH-18)
│   ├── sessions/                    # khối phiên đăng nhập: danh sách, đăng xuất thiết bị khác (AUTH-19)
│   ├── passkeys/                    # khối Passkey ở trang Bảo mật (PasskeysCard), lời mời tạo passkey (PasskeyNudge)
│   └── passkey-sign-in/             # nút "Đăng nhập bằng passkey" (PasskeySignInButton), conditional UI
├── pages/
│   ├── login/  register/  forgot-password/  reset-password/  verify-email/
│   ├── settings/                    # layout Cài đặt: menu các mục (SETTINGS_SECTIONS), mỗi mục một route con
│   └── settings-security/           # /settings/security: các khối đổi mật khẩu, phiên, (sau) Google, passkey
└── app/router.tsx                   # thay coming-soon ở /login, /register; thêm route guard
```

UI tuân theo [design system](../design/DESIGN.md): dùng component trong `shared/ui`, chỉ dùng semantic token.

## 10. Checklist review bảo mật

- [ ] Better Auth ≥ 1.6.11, phiên bản được pin; `requireLocalEmailVerified` không bị tắt.
- [ ] Cookie: HttpOnly, Secure (production), SameSite=Lax; không có token nào trong `localStorage`.
- [ ] `trustedOrigins` chỉ chứa domain của TOX; request có `Origin` lạ bị từ chối.
- [ ] Thông báo lỗi và thời gian phản hồi giống nhau khi email tồn tại/không tồn tại (đăng nhập, đăng ký, quên mật khẩu).
- [ ] Rate limit theo IP và theo tài khoản cho đăng nhập, đăng ký, quên mật khẩu; trả 429.
- [ ] Mật khẩu băm Argon2id (hoặc scrypt) với tham số đã benchmark.
- [ ] Token xác minh/reset: ≥ 128 bit, lưu hash, có hạn, dùng một lần.
- [ ] Đặt lại hoặc đổi mật khẩu thì thu hồi session; có email thông báo.
- [ ] Link trong email dựng từ `BETTER_AUTH_URL`; `callbackURL`/`redirectTo` chỉ nhận đường dẫn nội bộ.
- [ ] Google: định danh bằng `sub`; `state`, `nonce`, PKCE được kiểm tra; chỉ scope `openid email profile`.
- [ ] Passkey: `rpID`, `origin` lấy từ cấu hình; challenge dùng một lần và có hạn; `userID` không phải email.
- [ ] CAPTCHA verify ở server, fail-closed.
- [ ] Không log mật khẩu, token, cookie; có `auth_event` cho mọi sự kiện quan trọng.
- [ ] CSP cho phép Turnstile (và Google GSI nếu bật One Tap), không mở rộng hơn.
- [ ] Không thể xóa phương thức đăng nhập cuối cùng.

## 11. Chiến lược kiểm thử

| Loại | Công cụ | Nội dung |
| --- | --- | --- |
| Unit | Vitest | Chính sách mật khẩu, hash/verify, mock HIBP |
| Integration | Vitest + Supertest + Postgres thật (Testcontainers hoặc Docker Compose) | Đăng ký → xác minh → đăng nhập; thông điệp giống nhau khi email tồn tại/không tồn tại; lockout và 429; token reset hết hạn, dùng lại, token cũ sau khi có token mới; reset thu hồi session; captcha bằng key test |
| OAuth | `oauth2-mock-server` | `state` sai, `aud` sai, `email_verified=false`, liên kết khi email TOX chưa xác minh (phải bị từ chối) |
| E2E | Playwright + virtual authenticator | Tạo passkey, đăng nhập passkey, conditional UI, xóa passkey (đã có, AUTH-46; CI job `e2e`) |
| Bảo mật | OWASP ZAP baseline, `pnpm audit` | Cờ cookie, CSRF, open redirect, dependency có lỗ hổng |

## 12. Câu hỏi cần chốt

- [x] Đồng ý Better Auth + session cookie (thay JWT trong v1 và PF-05)? **Chốt Better Auth + session lưu DB + cookie**, theo code đã chạy từ AUTH-04 (Better Auth `1.7.29`); không dùng JWT access/refresh token. Đã sửa PF-05 trong spec và dòng "Xác thực" trong [v1](./v1.md).
- [x] Độ dài mật khẩu tối thiểu: 12 hay 15? **Chốt 12** (02/12/2026), bù bằng HIBP, blocklist, thanh đo độ mạnh, khóa tạm và khuyến khích Google/passkey.
- [~] Băm mật khẩu: giữ scrypt mặc định của Better Auth hay override sang Argon2id? **Chốt Argon2id** (m=19456 KiB, t=2, p=1, mức tối thiểu OWASP). Benchmark trên máy dev (10 lần): băm TB 9,9 ms, verify TB 9,2 ms. **Còn một bước:** đo trên VPS thật rồi chốt tham số theo ngưỡng: p95 băm < 250 ms thì giữ nguyên; < 50 ms thì có thể tăng `t`; không tăng `m` khi chỉ có một VPS (rủi ro hết RAM khi bị dội request). Tham số nằm trong chuỗi băm nên đổi sau vẫn verify được hash cũ; muốn nâng hash cũ thì tự viết bước băm lại khi đăng nhập.
- [x] Production dùng reverse proxy `tox.vn/api` hay subdomain `api.tox.vn`? **Chốt reverse proxy cùng origin:** domain thật là `tox.io.vn`, Caddy chuyển `tox.io.vn/api/*` tới backend; `api.tox.io.vn` chỉ để gọi API trực tiếp và xem Swagger (xem [deploy/README.md](../../deploy/README.md)).
- [x] Cho làm bài thử trước khi xác minh email? **Chốt: không.** Chưa xác minh email thì không đăng nhập được (`requireEmailVerification: true` giữ nguyên), vì chống pre-account hijacking (mục 6.4) và liên kết Google (mục 4.3) đều dựa vào email đã xác minh. Khách vẫn làm test dùng thử không cần tài khoản (spec). Việc giữ kết quả bài làm của khách rồi gán vào tài khoản sau khi đăng ký và xác minh là việc của module bài test, không thuộc phần xác thực.
- [x] Bật Google One Tap ngay hay để sau? **Chốt: để sau** (AUTH-50, nhóm nâng cấp làm sau). Làm luồng chuyển hướng (AUTH-31) trước. Mở lại khi CSP đã có (AUTH-51) **và** số liệu cho thấy đăng nhập Google chiếm phần đáng kể (ví dụ > 30% lượt đăng nhập). Lý do: One Tap cần tải script Google trên mọi trang, nới CSP, kiểm tra `g_csrf_token`, và đang chuyển sang FedCM; nút "Tiếp tục với Google" đã giải quyết phần lớn ma sát.
- [x] Liên kết tự động với Google (AUTH-32): chỉ khi email là `@gmail.com` / có `hd`, hay mọi email Google báo `email_verified`? **Chốt phương án chặt:** chỉ tự liên kết khi Google trả `email_verified = true`, email TOX đã xác minh, **và** email có đuôi `@gmail.com` hoặc ID token có `hd` (Google Workspace). Email đuôi khác không tự liên kết; người dùng đăng nhập TOX rồi liên kết thủ công trong trang Bảo mật (AUTH-33). Xem [mục 4.3](#43-liên-kết-tài-khoản-account-linking).

## Tài liệu tham khảo

- OWASP Cheat Sheets: [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [Credential Stuffing Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html), [Passkey Security](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)
- NIST SP 800-63B-4 (07/2025), tóm tắt: [Enzoic](https://www.enzoic.com/blog/nist-sp-800-63b-rev4/)
- Google: [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Verify Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- Better Auth: [Express](https://better-auth.com/docs/integrations/express), [Cookies](https://better-auth.com/docs/concepts/cookies), [Users & Accounts](https://better-auth.com/docs/concepts/users-accounts), [Captcha](https://better-auth.com/docs/plugins/captcha), [Passkey](https://better-auth.com/docs/plugins/passkey), [Options](https://better-auth.com/docs/reference/options), [GHSA-g38m-r43w-p2q7](https://github.com/better-auth/better-auth/security/advisories/GHSA-g38m-r43w-p2q7)
- Passkey: [web.dev: passkey form autofill](https://web.dev/articles/passkey-form-autofill), [web.dev: discoverable credentials](https://web.dev/articles/webauthn-discoverable-credentials), [MDN: Passkeys](https://developer.mozilla.org/en-US/docs/Web/Security/Authentication/Passkeys), [SimpleWebAuthn v14](https://github.com/MasterKale/SimpleWebAuthn/releases/tag/v14.0.0)
- [Cloudflare Turnstile plans](https://developers.cloudflare.com/turnstile/plans/), [HIBP Pwned Passwords API](https://haveibeenpwned.com/API/v3)

## Lịch sử thay đổi

| Ngày | Thay đổi |
| --- | --- |
| 22/11/2026 | Bản đề xuất đầu tiên |
| 30/11/2026 | Sau đợt đăng ký: pin Better Auth 1.7.29; ghi các chỗ lệch (token xác minh là JWT, `POST verify-email-with-password` có nhập lại mật khẩu, link dùng `#`, HIBP tự viết fail-open, rate limit đăng ký 20/giờ/IP, header `x-tox-client-ip`); tạm chốt mật khẩu 12 ký tự + Argon2id kèm số đo |
| 30/11/2026 | Sau review: đăng ký lại thay tên/xóa ảnh, kiểm tra tên `INVALID_NAME`, `CORS_ORIGIN` bắt buộc ở production, `HIBP_ENABLED` vào bảng biến môi trường, ghi việc để lại cho AUTH-16 |
| 02/12/2026 | AUTH-12: CAPTCHA Turnstile cho đăng ký, đăng nhập (mọi lần, thay "từ lần sai thứ 5"), xin link đặt lại; mục 6.2 ghi cách làm thực tế và mã lỗi; sơ đồ 3.1, bảng 3.3, biến môi trường; rate limit đăng ký giữ 20/giờ/IP; CSP để AUTH-51 |
| 02/12/2026 | AUTH-16: khóa tạm theo email (chờ tăng dần từ lần sai thứ 5, khóa 15 phút lần thứ 10, báo rõ trạng thái khóa nên sửa mục 3.2; sơ đồ 3.1); thời gian phản hồi tối thiểu cho đăng ký (1000 ms) và quên mật khẩu (300 ms) kèm số đo sandbox. Chưa làm: CAPTCHA (AUTH-12); bộ đếm trong bộ nhớ (Redis ở AUTH-52) |
| 02/12/2026 | AUTH-01 (một phần): chốt Better Auth + session cookie thay JWT (theo code đã chạy); chốt phương án chặt cho liên kết Google (`@gmail.com` hoặc `hd`), thêm vào mục 12 và sửa mục 4.3; chốt mật khẩu tối thiểu 12 ký tự; chốt Argon2id kèm ngưỡng đo trên VPS, không cho làm bài trước khi xác minh email, Google One Tap để sau |
| 02/12/2026 | AUTH-18: đổi mật khẩu (mục 7.4, dòng `/change-password` ở bảng 3.3); cấu trúc web: `pages/settings`, `pages/settings-security`, `features/change-password`, `widgets/app-shell` |
| 02/12/2026 | AUTH-31, 32: đăng nhập Google; bỏ `trustedProviders` khỏi mục 2.3 (làm Better Auth bỏ qua `email_verified`), thêm `validateUserInfo` và cách thực thi ở mục 4.3; `encryptOAuthTokens`; biến `VITE_GOOGLE_ENABLED` |
| 03/12/2026 | AUTH-06, AUTH-19: middleware phiên thật ở mục 2.2; `session.freshAge: 0` (mục 2.3) để danh sách phiên luôn xem được, kiểm tra fresh do `requireFreshSession` (10 phút); mục 9 thêm `features/sessions` |
| 03/12/2026 | AUTH-40 → 46: passkey đã triển khai. SimpleWebAuthn v13 (không phải v14); `PASSKEY_RP_ID=tox.io.vn`, bắt buộc ở production; mục 5 ghi hành vi thật (fresh qua before hook, `residentKey: required`, rate limit, thư thêm/xóa, nudge, E2E); cột `last_used_at` (plugin `passkeyUsage`); `auth_event` để AUTH-20 |
