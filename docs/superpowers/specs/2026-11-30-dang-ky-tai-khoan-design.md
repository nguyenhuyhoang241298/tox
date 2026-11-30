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
- Xác minh email `/verify-email`: bấm nút mới xác minh; xác minh xong tự đăng nhập và về `/`.
- Gửi lại link xác minh.
- Web dùng session thật của Better Auth thay cho Zustand store giả.

**Ngoài phạm vi (đợt sau)**

- Turnstile (AUTH-12), gửi email thật qua Resend/Mailpit và template React Email (phần còn lại của AUTH-08), Docker Compose (AUTH-02).
- Trang `/login`, đăng xuất có UI riêng, quên mật khẩu, Google, passkey, trang Bảo mật.
- Rate limit và khóa tạm theo tài khoản đầy đủ (AUTH-16), ghi `auth_event` (AUTH-20), `requireSession` (AUTH-06), trường `role`.

**Không được xảy ra (dù chức năng chạy được)**

- Phản hồi đăng ký để lộ một email đã có tài khoản hay chưa (khác thông điệp, khác status, khác thời gian đáng kể).
- Mật khẩu, token xác minh hoặc cookie xuất hiện trong log ở production.
- Production chạy mà email xác minh âm thầm không được gửi đi (chỉ in ra log).
- Link xác minh bị "dùng mất" chỉ vì trình quét link của dịch vụ email mở nó.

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
        BA->>M: Link {WEB}/verify-email?token=…
    else Email đã có
        BA->>BA: Vẫn băm mật khẩu (thời gian như nhau)
        BA->>M: "Có người vừa thử đăng ký bằng email của bạn"
    end
    BA-->>FE: 200, cùng dạng phản hồi
    FE-->>U: "Đã gửi link kích hoạt tới email bạn nhập" + nút gửi lại
    U->>FE: Mở link, bấm "Xác nhận email"
    FE->>BA: GET /verify-email?token=… (fetch, credentials)
    BA-->>FE: 200 + Set-Cookie session (autoSignInAfterVerification)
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
│   ├── hooks.ts         # hooks.before cho /sign-up/email: chính sách mật khẩu + HIBP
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
  advanced: { database: { generateId: "uuid" } },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,      // bật luôn phản hồi chung khi email trùng
    minPasswordLength: 12,
    maxPasswordLength: 128,
    password: { hash: hashPassword, verify: verifyPassword },
    onExistingUserSignUp: async ({ user }) => send(signupAttemptEmail(user)),
  },
  emailVerification: {
    sendOnSignUp: true,
    expiresIn: 24 * 60 * 60,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, token }) =>
      send(verifyEmail(user, `${env.CORS_ORIGIN}/verify-email?token=${token}`)),
  },
  rateLimit: {
    enabled: true,                        // cả ở development để test được
    storage: "memory",                    // 1 instance; AUTH-16 chuyển sang database/Redis
    customRules: {
      "/sign-up/email": { window: 3600, max: 5 },
      "/send-verification-email": { window: 3600, max: 3 },
    },
  },
  hooks: { before: signUpPasswordPolicyHook },
});
```

- Link xác minh dựng từ `CORS_ORIGIN` (URL web) + token, **không** dùng `url` Better Auth đưa (trỏ thẳng vào API, mở là xác minh luôn).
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

**`server.ts`:** thứ tự `trust proxy` → `cors` → `helmet` → `app.all("/api/v1/auth/*splat", toNodeHandler(auth))` → `express.json()` → `urlencoded` → `rateLimiter` → `requestLogger` → routes.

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
│   └── verify-email/              # đọc ?token, hiển thị VerifyEmailPanel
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

- Có token: nút "Xác nhận email". Bấm → gọi `authClient.verifyEmail({ query: { token } })`. Thành công → refetch session → chuyển về `/`.
- Token hết hạn/không hợp lệ hoặc không có token: thông báo + form nhập email để gửi lại (`authClient.sendVerificationEmail({ email, callbackURL: "/" })`), luôn trả "Nếu email này có tài khoản chưa xác minh, chúng tôi đã gửi link mới."

**Session:** `RootPage` chờ `isPending` (hiển thị trống, tránh nháy landing) rồi chọn landing/home như cũ. Nút "Đăng nhập thử (demo)" ở coming-soon bị bỏ. Đăng xuất: `useSignOut()` gọi `authClient.signOut()`; dùng ở chỗ trang chủ đang gọi (nếu có).

### 5.4 Kiểm thử

- **Backend unit:** `checkPasswordPolicy` (từng mã lỗi, Unicode, khoảng trắng), hash/verify Argon2id, HIBP (mock fetch: có, không có, timeout → cho qua).
- **Backend integration** (Supertest + PGlite + Drizzle, chạy migration vào PGlite; Mailer giả ghi lại email):
  - đăng ký mới → có email xác minh, link trỏ tới web → gọi verify → 200 và có cookie session → `get-session` trả user;
  - đăng ký email đã có → cùng status và dạng body với email mới, có email "có người thử đăng ký";
  - mật khẩu vi phạm chính sách → 400 đúng mã, như nhau cho email có/chưa có;
  - token sai/hết hạn → lỗi; chưa xác minh thì `sign-in/email` bị từ chối;
  - quá 5 lần đăng ký/giờ cùng IP → 429.
  - Test hiện có vẫn pass; `GET /api/v1/auth/ok` trả 200.
- **Web** (Vitest + Testing Library, mock auth-client): validate từng ô, submit thành công hiện màn hình đã gửi, map lỗi server vào đúng ô, trang verify với token hợp lệ/hết hạn.
- Thử tay trên trình duyệt: đăng ký → copy link từ log backend → xác nhận → vào trang chủ.

### 5.5 Cập nhật tài liệu

- `docs/tasks/auth.md`: đánh dấu task xong; AUTH-08, AUTH-07 ghi "một phần" kèm phần còn lại.
- `docs/architecture/auth.md`: ghi các điểm lệch (token xác minh JWT; HIBP tự viết fail-open; link xác minh qua trang web), AUTH-01 tạm chốt 12 ký tự + Argon2id; mục lịch sử thay đổi.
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
- Xác minh xong tự đăng nhập (`autoSignInAfterVerification`), vì chưa có `/login`.
- Integration test dùng PGlite thay vì Postgres thật (chưa có Docker Compose).
- Production chưa có Mailer thật thì backend không khởi động.
- Chỉ có `GuestOnly` cho `/register`; `RequireAuth` làm khi có trang đầu tiên cần đăng nhập.
