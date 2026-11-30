# Thiết kế: Đăng ký tài khoản (đợt 1, mức B)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 30/11/2026 |
| Trạng thái | Đã duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 2, 6, 8, 9) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-04, 05, 07, 10, 11, 13, 14 và phần interface của AUTH-08 |

## 1. Mục đích

Người dùng tạo được tài khoản TOX bằng email + mật khẩu, xác minh email, và vào được trang chủ học viên. Đây là lát cắt đầu tiên của toàn bộ hệ thống xác thực: dựng nền Better Auth ở backend và web, chia code theo FSD để các đợt sau (đăng nhập, quên mật khẩu, Google, passkey, Turnstile) chỉ cắm thêm, không phải viết lại.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Backend: Better Auth chạy ở `/api/v1/auth/*`, lưu dữ liệu trong PostgreSQL qua Drizzle.
- Đăng ký `/register`: tên, email, mật khẩu (hiện/ẩn, thanh đo độ mạnh). Form dùng react-hook-form.
- Xác minh email `/verify-email`: nhập lại mật khẩu vừa đặt rồi bấm nút mới xác minh; xác minh xong tự đăng nhập và về `/`.
- Gửi lại link xác minh.
- Web dùng session thật của Better Auth thay cho Zustand store giả.

**Ngoài phạm vi (đợt sau)**

- Turnstile (AUTH-12), gửi email thật qua Resend/Mailpit và template React Email (phần còn lại của AUTH-08), Docker Compose (AUTH-02).
- Trang `/login` (đợt này **tạm ẩn nút đăng xuất** ở trang chủ để người dùng không bị kẹt),  quên mật khẩu, Google, passkey, trang Bảo mật.
- Rate limit và khóa tạm theo tài khoản đầy đủ (AUTH-16), ghi `auth_event` (AUTH-20), `requireSession` (AUTH-06), trường `role`.

**Không được xảy ra (dù chức năng chạy được)**

- Phản hồi đăng ký để lộ một email đã có tài khoản hay chưa (khác thông điệp, khác status, khác thời gian đáng kể).
- Mật khẩu, token xác minh hoặc cookie xuất hiện trong log ở production.
- Production chạy mà email xác minh âm thầm không được gửi đi (chỉ in ra log).
- Link xác minh bị "dùng mất" chỉ vì trình quét link của dịch vụ email mở nó.
- **Chiếm trước tài khoản (pre-account hijacking):** kẻ xấu đăng ký trước email của người khác bằng mật khẩu của mình, rồi chủ thật xác minh email và kẻ xấu đăng nhập được bằng mật khẩu đó.
- Token xác minh nằm trong log của proxy/static host (xác minh xong là tự đăng nhập, nên token tương đương một phiên đăng nhập trong 24 giờ).
- Rate limit đọc IP từ header do client tự đặt (giả được IP để né giới hạn).

## 3. Ràng buộc

- Better Auth pin đúng `1.7.29` (≥ 1.6.11 theo thiết kế gốc). Plugin/option phải đối chiếu với mã nguồn bản này.
- Express 5; handler Better Auth mount **trước** `express.json()`.
- Web và API cùng site (local: `localhost:5173` và `localhost:8080`), cookie session HttpOnly, `SameSite=Lax`.
- DB dev nằm trên VPS qua SSH tunnel; chưa có Docker Compose.
- UI theo `docs/design/DESIGN.md`: chỉ semantic token, tái dùng `shared/ui`, `pnpm check:tokens` phải pass; `pnpm arch` (steiger) phải pass.
- Quyết định AUTH-01 dùng tạm theo đề xuất: **mật khẩu tối thiểu 12, tối đa 128 ký tự; băm Argon2id** (`@node-rs/argon2`, m=19456 KiB, t=2, p=1). Các câu hỏi khác của AUTH-01 chưa cần cho đợt này.

## 4. Các cách đã cân nhắc

### 4.1 Phạm vi đợt này

| Cách | Nội dung | Kết quả |
| --- | --- | --- |
| A. Đủ luồng | Thêm Turnstile, gửi email thật, Mailpit | 6–8 ngày; phụ thuộc hạ tầng chưa có |
| **B. Lõi trước** | Nền Better Auth + Argon2id + chính sách mật khẩu + đăng ký + xác minh; Mailer chỉ in log | **Chọn.** Luồng chạy từ đầu tới cuối, phần còn lại cắm thêm sau |
| C. Chỉ form + API | Không có xác minh | Tạo tài khoản xong không dùng được (vì `requireEmailVerification`) |

### 4.2 Token xác minh email

Better Auth 1.7.29 dùng JWT (HS256, ký bằng `BETTER_AUTH_SECRET`, có hạn), không lưu DB, endpoint `GET /verify-email`. Thiết kế gốc mục 6.4 muốn token lưu SHA-256, dùng một lần, gửi lại thì token cũ mất hiệu lực.

| Cách | Kết quả |
| --- | --- |
| **A. Dùng JWT sẵn có**, link trong email trỏ tới trang web có nút xác nhận | **Chọn.** Ít code tự viết. Lệch: link cũ còn dùng được tới khi hết hạn (24 giờ), kể cả sau khi gửi lại. Rủi ro thấp: dùng lại chỉ xác minh đúng email đó lần nữa. Ghi lệch này vào `auth.md`. |
| B. Plugin tự viết (token hash, POST, dùng một lần) | Đúng thiết kế 100%, thêm ~1 ngày và tự bảo trì code bảo mật |
| C. Patch Better Auth | Loại: vỡ mỗi lần nâng phiên bản |

### 4.3 Chống chiếm trước tài khoản (sau review)

Better Auth 1.7.29: đăng ký lại một email đã có (kể cả chưa xác minh) chỉ băm rồi bỏ mật khẩu mới và gọi `onExistingUserSignUp`. Chủ thật bấm gửi lại link, xác minh, và tài khoản vẫn mang mật khẩu của người đăng ký trước.

| Cách | Kết quả |
| --- | --- |
| **A. Xác minh phải nhập lại mật khẩu; đăng ký lại email chưa xác minh thì thay mật khẩu và gửi link mới** | **Chọn.** Không ai có được tài khoản đã xác minh mang mật khẩu mà chủ hộp thư không biết. |
| B. Chỉ thay mật khẩu khi đăng ký lại | Còn kẽ hở nếu kẻ xấu đăng ký chen vào giữa lúc chủ thật đăng ký và lúc bấm link |
| C. Chấp nhận, ghi tài liệu | Loại |

Hệ quả: endpoint `GET /verify-email` của Better Auth bị tắt (`disabledPaths`), thay bằng endpoint POST tự viết nhận `{ token, password }`. Token vẫn là JWT do Better Auth sinh (cách A ở 4.2 giữ nguyên).

## 5. Thiết kế

### 5.1 Luồng

```mermaid
sequenceDiagram
    participant U as Người dùng
    participant FE as Web
    participant BA as Better Auth
    participant M as Mailer (log)
    U->>FE: Điền form /register
    FE->>BA: POST /sign-up/email {name, email, password, callbackURL: "/"}
    BA->>BA: hook before: chính sách mật khẩu + HIBP (timeout 2s, lỗi thì cho qua)
    alt Email chưa có
        BA->>BA: Argon2id, tạo user emailVerified=false
        BA->>M: Link {WEB}/verify-email#token=…
    else Email đã có
        BA->>BA: Vẫn băm mật khẩu (thời gian như nhau)
        alt Tài khoản chưa xác minh
            BA->>BA: Thay mật khẩu bằng mật khẩu mới
            BA->>M: Link xác minh mới
        else Đã xác minh
            BA->>M: "Có người vừa thử đăng ký bằng email của bạn"
        end
    end
    BA-->>FE: 200, cùng dạng phản hồi
    FE-->>U: "Đã gửi link kích hoạt tới email bạn nhập" + nút gửi lại
    U->>FE: Mở link {WEB}/verify-email#token=…, nhập mật khẩu, bấm "Kích hoạt tài khoản"
    FE->>BA: POST /verify-email-with-password {token, password} (credentials)
    BA->>BA: Verify JWT, tìm user theo email + userId, so mật khẩu với account credential
    BA-->>FE: 200 + Set-Cookie session
    FE-->>U: Về "/" (trang chủ học viên)
```

### 5.2 Backend

**Thư viện mới:** `better-auth@1.7.29`, `@node-rs/argon2`; dev: `@better-auth/cli` (sinh schema), `@electric-sql/pglite` (DB cho integration test).

**File**

```
backend/src/
├── api/auth/
│   ├── auth.ts          # betterAuth({...})
│   ├── password.ts      # hashPassword/verifyPassword (Argon2id), checkPasswordPolicy, isPwned (HIBP)
│   ├── hooks.ts         # hooks.before cho /sign-up/email: chính sách mật khẩu + HIBP + thay mật khẩu nếu email chưa xác minh
│   ├── verifyEmailPlugin.ts # plugin: POST /verify-email-with-password
│   ├── clientIp.ts      # middleware Express: đặt header x-tox-client-ip từ req.ip
│   ├── emails.ts        # nội dung email tiếng Việt (text thuần): verify, signup-attempt
│   └── __tests__/
├── common/mailer/
│   ├── mailer.ts        # interface Mailer { send({ to, subject, text }): Promise<void> }
│   ├── consoleMailer.ts # in ra log (chỉ development/test)
│   └── index.ts         # createMailer(): production chưa có bản thật thì ném lỗi khi khởi động
└── db/schema/auth.ts    # sinh bằng @better-auth/cli, export trong db/schema/index.ts
```

**Cấu hình `auth.ts` (phác thảo)**

```ts
betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/v1/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.CORS_ORIGIN],
  database: drizzleAdapter(db, { provider: "pg" }),
  advanced: {
    database: { generateId: "uuid" },
    ipAddress: { ipAddressHeaders: ["x-tox-client-ip"] },
  },
  disabledPaths: ["/verify-email"],     // thay bằng /verify-email-with-password
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,      // bật luôn phản hồi chung khi email trùng
    minPasswordLength: 12,
    maxPasswordLength: 128,
    password: { hash: hashPassword, verify: verifyPassword },
    // chưa xác minh → gửi link mới (mật khẩu đã được hook thay); đã xác minh → email cảnh báo
    onExistingUserSignUp: async ({ user }) => user.emailVerified ? send(signupAttemptEmail(user)) : sendVerifyLink(user),
  },
  emailVerification: {
    sendOnSignUp: true,
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: async ({ user, token }) =>
      send(verifyEmail(user, `${env.CORS_ORIGIN}/verify-email#token=${token}`)),
  },
  rateLimit: {
    enabled: true,                        // cả ở development để test được
    storage: "memory",                    // 1 instance; AUTH-16 chuyển sang database/Redis
    customRules: {
      "/sign-up/email": { window: 3600, max: 20 },   // lớp học dùng chung IP; siết lại khi có Turnstile
      "/send-verification-email": { window: 3600, max: 3 },
      "/verify-email-with-password": { window: 900, max: 10 },
    },
  },
  hooks: { before: signUpHook },
  plugins: [verifyEmailWithPassword()],
});
```

- Link xác minh dựng từ `CORS_ORIGIN` (URL web) + token **trong phần `#`** (trình duyệt không gửi lên server, nên không vào log), **không** dùng `url` Better Auth đưa.
- **`POST /verify-email-with-password { token, password }`** (plugin, `createAuthEndpoint`): verify JWT bằng `ctx.context.secret` (HS256); lấy `email`, `userId`; tìm user theo email, `userId` phải khớp; đã xác minh → 200 `{ status: true, alreadyVerified: true }` không tạo session; lấy account `credential`, so mật khẩu bằng `ctx.context.password.verify`. Mọi lỗi (token sai/hết hạn, user không có, sai mật khẩu) trả 400 với mã `TOKEN_EXPIRED`, `INVALID_TOKEN` hoặc `INVALID_PASSWORD`. Đúng → `updateUserByEmail(email, { emailVerified: true })`, `createSession`, `setSessionCookie`.
- **Hook đăng ký:** sau chính sách mật khẩu, nếu email đã có user **chưa xác minh** thì băm mật khẩu mới và cập nhật account `credential` của user đó. Để không lộ (qua thời gian phản hồi) email nào có tài khoản chưa xác minh, hook **luôn** băm một lần ở mọi nhánh.
- **IP cho rate limit:** middleware Express đặt trước handler Better Auth: xóa `x-tox-client-ip` client gửi lên, đặt lại bằng `req.ip` (đã theo `TRUST_PROXY`). Better Auth chỉ đọc header này.
- Gửi email không `await` trong request: `void mailer.send(...).catch(logger.error)`. Log lỗi không kèm link/token.
- Không dùng plugin `haveIBeenPwned` (fail-closed, không timeout). Tự gọi `https://api.pwnedpasswords.com/range/{5 ký tự đầu SHA-1}` với `Add-Padding: true`, timeout 2s; lỗi hoặc timeout thì cho qua và log cảnh báo.
- Hook chạy trước khi Better Auth kiểm tra email trùng, nên lỗi chính sách giống nhau cho email đã có/chưa có.

**Chính sách mật khẩu** (`checkPasswordPolicy(password, email)`), trả mã lỗi:

| Mã | Điều kiện |
| --- | --- |
| `PASSWORD_TOO_SHORT` / `PASSWORD_TOO_LONG` | Better Auth tự kiểm tra (12–128) |
| `PASSWORD_TOO_COMMON` | Nằm trong danh sách mật khẩu phổ biến (file tĩnh, ~10.000 mục, so sánh không phân biệt hoa thường) |
| `PASSWORD_CONTAINS_BLOCKED_WORD` | Chứa "tox" hoặc "toeic" (không phân biệt hoa thường) |
| `PASSWORD_MATCHES_EMAIL` | Bằng email, hoặc chứa phần trước `@` khi phần đó ≥ 4 ký tự |
| `PASSWORD_COMPROMISED` | HIBP có |

Chấp nhận Unicode và khoảng trắng, không cắt bớt, không bắt hoa/số/ký tự đặc biệt.

**`server.ts`:** thứ tự `trust proxy` → `cors` → `helmet` → `clientIp` → `app.all("/api/v1/auth/*splat", toNodeHandler(auth))` → `express.json()` → `urlencoded` → `rateLimiter` → `requestLogger` → routes.

**Biến môi trường mới** (`envConfig` + `.env.template`):

| Biến | Ghi chú |
| --- | --- |
| `BETTER_AUTH_SECRET` | Bắt buộc, ≥ 32 ký tự |
| `BETTER_AUTH_URL` | Bắt buộc, URL gốc công khai của API (local `http://localhost:8080`) |

**Migration:** `pnpm db:generate` rồi `pnpm db:migrate` (user `tox_owner`). Bảng: `user`, `session`, `account`, `verification` theo schema Better Auth (id UUID). Bảng `auth_event` để AUTH-20 tạo khi dùng tới.

### 5.3 Web (FSD)

**Thư viện mới:** `better-auth@1.7.29` (client), `react-hook-form`, `@hookform/resolvers`, `@zxcvbn-ts/core`, `@zxcvbn-ts/language-common`.

```
web/src/
├── shared/
│   ├── api/auth-client.ts         # createAuthClient({ baseURL: env.VITE_API_URL, basePath: "/api/v1/auth" })
│   ├── config/routes.ts           # thêm verifyEmail: "/verify-email"
│   └── ui/
│       ├── label.tsx              # mới
│       ├── form-field.tsx         # mới: label + control + mô tả + lỗi (aria-describedby, aria-invalid)
│       └── password-input.tsx     # mới: Input + nút hiện/ẩn (dùng lại ở login, reset)
├── entities/session/
│   ├── model/session.ts           # useSession() của auth-client; useSessionUser(), useSignOut()
│   └── index.ts                   # bỏ useSignIn và Zustand store
├── features/
│   ├── sign-up/
│   │   ├── model/schema.ts        # zod: name 1–100, email, password 12–128, không bằng email
│   │   ├── model/use-sign-up.ts   # useMutation gọi authClient.signUp.email
│   │   ├── model/errors.ts        # map mã lỗi server → câu tiếng Việt
│   │   ├── lib/password-strength.ts  # import động zxcvbn-ts, trả score 0–4 + gợi ý
│   │   └── ui/sign-up-form.tsx, password-strength-meter.tsx, sign-up-success.tsx
│   └── verify-email/
│       ├── model/use-verify-email.ts, use-resend-verification.ts
│       └── ui/verify-email-panel.tsx, resend-verification-form.tsx
├── pages/
│   ├── register/                  # bố cục: Card giữa màn hình, Logo, SignUpForm
│   └── verify-email/              # đọc token từ location.hash, hiển thị VerifyEmailPanel
└── app/
    ├── router.tsx                 # /register và /verify-email dùng page thật; /login vẫn coming-soon
    └── guest-only.tsx             # đã đăng nhập mà vào /register → chuyển về /
```

**Màn hình `/register`**

```
            [Logo TOX]
  ┌──────────────────────────────────┐
  │ Tạo tài khoản                    │  text-h1
  │ Lưu lịch sử làm bài, đồng bộ…    │  muted
  │                                  │
  │ Họ và tên   [_______________]    │  autocomplete="name"
  │ Email       [_______________]    │  type=email, autocomplete="email"
  │ Mật khẩu    [_____________ 👁]    │  autocomplete="new-password"
  │ ▮▮▮▯▯ Khá mạnh · Thử dùng cụm từ │  thanh 4 đoạn + chữ (không chỉ màu)
  │ Ít nhất 12 ký tự. Nên dùng cụm từ dễ nhớ.
  │                                  │
  │ [        Tạo tài khoản         ] │  primary, loading khi gửi
  │ Đã có tài khoản? Đăng nhập       │  link → /login
  └──────────────────────────────────┘
  Khi tạo tài khoản, bạn đồng ý với Điều khoản và Chính sách quyền riêng tư.
```

- Validate khi rời ô (`mode: "onTouched"`), lỗi hiện dưới ô, focus vào ô lỗi đầu tiên khi submit.
- Thanh đo độ mạnh chỉ để gợi ý, không chặn submit (server mới là nơi quyết định).
- Lỗi server: mã chính sách mật khẩu → lỗi ở ô mật khẩu; 429 → "Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại."; lỗi mạng/500 → thông báo chung trên form.
- Thành công: thay form bằng thông báo "Đã gửi link kích hoạt tới **email@…**. Link có hiệu lực 24 giờ." + nút "Gửi lại email" + "Đổi email khác" (quay lại form). Thông điệp giống nhau dù email đã có tài khoản.

**Màn hình `/verify-email?token=…`**

- Đọc token từ `#token=…`, rồi xóa hash khỏi thanh địa chỉ (`history.replaceState`).
- Có token: form một ô "Mật khẩu bạn vừa đặt" (`PasswordInput`, `autocomplete="current-password"`) + nút "Kích hoạt tài khoản". Gọi `authClient.$fetch("/verify-email-with-password", { method: "POST", body: { token, password } })`. Thành công → refetch session → chuyển về `/`. Đã xác minh từ trước → thông báo "Email đã được xác minh" (chưa có `/login` nên chỉ có nút về trang chủ).
- Sai mật khẩu → lỗi ở ô: "Mật khẩu không đúng. Nếu bạn đã đăng ký lại, hãy dùng link trong email mới nhất." 
- Token hết hạn/không hợp lệ hoặc không có token: thông báo + form nhập email để gửi lại (`authClient.sendVerificationEmail({ email, callbackURL: "/" })`), luôn trả "Nếu email này có tài khoản chưa xác minh, chúng tôi đã gửi link mới."

**Session:** `RootPage` chờ `isPending` (hiển thị trống, tránh nháy landing) rồi chọn landing/home như cũ. Nút "Đăng nhập thử (demo)" ở coming-soon bị bỏ. `useSignOut()` gọi `authClient.signOut()` vẫn có trong `entities/session`, nhưng **nút đăng xuất ở trang chủ tạm ẩn** tới khi có `/login` (ghi chú TODO trỏ AUTH-15).

### 5.4 Kiểm thử

- **Backend unit:** `checkPasswordPolicy` (từng mã lỗi, Unicode, khoảng trắng), hash/verify Argon2id, HIBP (mock fetch: có, không có, timeout → cho qua).
- **Backend integration** (Supertest + PGlite + Drizzle, chạy migration vào PGlite; Mailer giả ghi lại email):
  - đăng ký mới → có email xác minh, link dạng `{WEB}/verify-email#token=` → POST verify với đúng mật khẩu → 200 và có cookie session → `get-session` trả user;
  - POST verify sai mật khẩu → 400 `INVALID_PASSWORD`, user vẫn chưa xác minh; `GET /verify-email` → 404;
  - **chiếm trước:** A đăng ký email X mật khẩu P1; B đăng ký X mật khẩu P2 → B nhận link mới; verify với P1 → 400; verify với P2 → 200; sau đó `sign-in/email` bằng P1 thất bại, bằng P2 thành công;
  - đăng ký lại email đã xác minh → email cảnh báo, mật khẩu không đổi;
  - header `x-tox-client-ip` do client gửi bị ghi đè;
  - đăng ký email đã có → cùng status và dạng body với email mới, có email "có người thử đăng ký";
  - mật khẩu vi phạm chính sách → 400 đúng mã, như nhau cho email có/chưa có;
  - token sai/hết hạn → lỗi; chưa xác minh thì `sign-in/email` bị từ chối;
  - quá 20 lần đăng ký/giờ cùng IP → 429.
  - Test hiện có vẫn pass; `GET /api/v1/auth/ok` trả 200.
- **Web** (Vitest + Testing Library, mock auth-client): validate từng ô, submit thành công hiện màn hình đã gửi, map lỗi server vào đúng ô, trang verify với token hợp lệ/hết hạn.
- Thử tay trên trình duyệt: đăng ký → copy link từ log backend → xác nhận → vào trang chủ.

### 5.5 Cập nhật tài liệu

- `docs/tasks/auth.md`: đánh dấu task xong; AUTH-08, AUTH-07 ghi "một phần" kèm phần còn lại.
- `docs/architecture/auth.md`: ghi các điểm lệch (token xác minh JWT; xác minh qua POST có nhập lại mật khẩu, chống chiếm trước; HIBP tự viết fail-open; rate limit đăng ký 20/giờ/IP; IP qua header nội bộ), AUTH-01 tạm chốt 12 ký tự + Argon2id; mục lịch sử thay đổi.
- `backend/.env.template`, `backend/README.md` (cách tạo secret, migrate).
- `docs/architecture/overview.md` nếu cấu trúc thư mục thay đổi đáng kể.

## 6. Để người làm tự quyết

- Nguồn danh sách mật khẩu phổ biến (file tĩnh có giấy phép dùng được).
- Chi tiết UI ngoài sketch trên (khoảng cách, icon), miễn theo DESIGN.md.
- Cách chạy migration vào PGlite trong test (dùng `drizzle-orm/pglite/migrator` hay `pushSchema`).
- Có thêm `Label`/`FormField` vào trang `/dev/ui` hay không (nên thêm).
- Benchmark Argon2id: đo trên máy dev, ghi kết quả; benchmark trên server thật để lúc deploy.

## 7. Lựa chọn do người thiết kế tự quyết (cần người duyệt xem lại)

- Pin `better-auth@1.7.29`, id UUID, chưa tạo `auth_event`.
- Tự viết kiểm tra HIBP thay cho plugin (fail-open, timeout 2s).
- Rate limit cơ bản của Better Auth lưu memory cho sign-up và gửi lại link.
- Xác minh xong tự đăng nhập (endpoint tự viết tạo session), vì chưa có `/login`.
- Integration test dùng PGlite thay vì Postgres thật (chưa có Docker Compose).
- Production chưa có Mailer thật thì backend không khởi động.
- Chỉ có `GuestOnly` cho `/register`; `RequireAuth` làm khi có trang đầu tiên cần đăng nhập.
- Token trong phần `#` của link + endpoint POST, để token không vào log.
- IP cho rate limit lấy từ `req.ip` của Express qua header nội bộ `x-tox-client-ip`.

## 8. Quyết định của chủ dự án sau review

- Chống chiếm trước tài khoản: cách A (mục 4.3).
- Chưa làm `/login`; tạm ẩn nút đăng xuất.
- Rate limit đăng ký: 20 lần/giờ/IP.
