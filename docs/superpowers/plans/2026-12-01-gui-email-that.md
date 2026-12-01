# Gửi email thật (AUTH-08) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Backend gửi thư thật: Resend ở production, SMTP tới Mailpit ở local, thư dựng bằng React Email (HTML + text).

**Architecture:** Giữ interface `Mailer.send(MailMessage)` và cách gửi nền `sendInBackground`. Thêm `ResendMailer`, `SmtpMailer` (nhận client/transport qua constructor để test bằng mock), `createMailer(env)` chọn bản theo `NODE_ENV` và biến môi trường. Template `.tsx` ở `backend/src/emails/`, `api/auth/emails.ts` gọi chúng và trả `Promise<MailMessage>`.

**Tech Stack:** Node 24, Express 5, TypeScript strict, vitest, Biome, tsup; mới: `resend`, `nodemailer` (+ `@types/nodemailer` dev), `@react-email/components`, `@react-email/render`, `react`, `react-dom` (+ `@types/react` dev); Docker image `axllent/mailpit`.

**Spec:** `docs/superpowers/specs/2026-12-01-gui-email-that-design.md`

Mọi lệnh chạy trong `backend/` trừ khi ghi khác.

## Global Constraints

- Dependency pin đúng phiên bản (không `^`/`~`), như `package.json` hiện có.
- Production bắt buộc `RESEND_API_KEY` và `MAIL_FROM`; thiếu thì `envSchema` báo lỗi, backend không khởi động. Production không có giá trị mặc định cho `MAIL_FROM`.
- `MAIL_FROM` mặc định ở dev/test: `TOX <no-reply@localhost>`.
- Không log nội dung thư (`text`, `html`), không log API key. Log lỗi gửi chỉ có `to`, `subject` và mã lỗi (`code`).
- Tên người dùng không vào `subject`; trong thư chỉ là chữ (React escape).
- Màu thư: nền `#FAFAF7`, thẻ `#FFFFFF`, chữ `#0F172A`, phụ `#475569`, viền `#E2E8F0`, nút `#2563EB` chữ `#FFFFFF`. Font `"Be Vietnam Pro", Arial, sans-serif`, không nhúng font web.
- Subject giữ nguyên: `Kích hoạt tài khoản TOX`, `Có người vừa thử đăng ký TOX bằng email của bạn`.
- Test không gọi Resend thật, không cần Mailpit đang chạy.
- `pnpm test`, `pnpm check`, `pnpm build` (gồm `tsc`) pass sau mỗi task.

## Review Focus

1. Link xác minh dài (JWT ~300 ký tự, có `#`) bị bộ chuyển HTML → text ngắt dòng hoặc cắt → người dùng chỉ thấy bản text không bấm được. Test ở Task 1: `text` chứa nguyên URL trên một dòng.
2. Tên có dấu tiếng Việt / ký tự HTML (`<a href=…>`, `&`) hiển thị sai hoặc chèn được thẻ. Test ở Task 1.
3. SDK Resend ném lỗi mạng (không trả `{ error }`) → vẫn không làm sập request, log không chứa nội dung thư. Test ở Task 2.
4. Dựng template ném lỗi → `sendInBackground` không ném, có log lỗi. Test ở Task 1.
5. `MAIL_FROM` sai định dạng ở production chỉ lộ ra lúc gửi thư đầu tiên. Kiểm tra định dạng khi khởi động, test ở Task 4.

---

### Task 1: Template React Email, `MailMessage.html`, thư async

**Files:**
- Modify: `backend/package.json` (thêm `@react-email/components`, `@react-email/render`, `react`, `react-dom`; dev `@types/react`)
- Modify: `backend/tsconfig.json` (`"jsx": "react-jsx"`)
- Create: `backend/src/emails/Layout.tsx`, `backend/src/emails/VerifyEmail.tsx`, `backend/src/emails/SignupAttempt.tsx`, `backend/src/emails/render.ts`
- Modify: `backend/src/common/mailer/mailer.ts`, `backend/src/common/mailer/index.ts`, `backend/src/common/mailer/consoleMailer.ts`
- Modify: `backend/src/api/auth/emails.ts`, `backend/src/api/auth/auth.ts:39,48`, `backend/src/api/auth/hooks.ts:113`
- Test: `backend/src/emails/__tests__/emails.test.ts`, `backend/src/common/mailer/__tests__/mailer.test.ts`

**Interfaces:**
- Produces:
  - `interface MailMessage { to: string; subject: string; text: string; html: string }`
  - `renderMail(element: React.ReactElement): Promise<{ html: string; text: string }>` trong `emails/render.ts` (text bằng `render(el, { plainText: true })`, tắt ngắt dòng nếu option có)
  - `verifyEmailMessage(user: MailUser, url: string): Promise<MailMessage>`, `signupAttemptMessage(user: MailUser): Promise<MailMessage>`
  - `sendInBackground(message: MailMessage | Promise<MailMessage>): void`

- [ ] **Step 1: Cài dependency, bật JSX.** `pnpm add -E @react-email/components @react-email/render react react-dom && pnpm add -DE @types/react`; thêm `"jsx": "react-jsx"` vào tsconfig.

- [ ] **Step 2: Viết test thất bại** trong `src/emails/__tests__/emails.test.ts`:

```ts
const url = `http://localhost:5173/verify-email#token=${"a".repeat(320)}.b-c_d`;
it("thư kích hoạt có link nguyên vẹn trong html và trên một dòng trong text", async () => {
	const m = await verifyEmailMessage({ email: "an@example.com", name: "An" }, url);
	expect(m.subject).toBe("Kích hoạt tài khoản TOX");
	expect(m.html).toContain(`href="${url}"`);
	expect(m.text.split("\n")).toContain(url); // có một dòng đúng bằng URL hoặc chứa trọn URL
	expect(m.text).toContain("24 giờ");
});
it("tên có dấu và thẻ HTML được escape", async () => {
	const m = await verifyEmailMessage({ email: "x@example.com", name: `Ngọc <a href="https://evil.test">bấm</a> & co` }, url);
	expect(m.html).toContain("Ngọc");
	expect(m.html).not.toContain('<a href="https://evil.test"');
	expect(m.html).toContain("&lt;a href=");
	expect(m.subject).not.toContain("Ngọc");
});
it("thư báo thử đăng ký có html và text", async () => {
	const m = await signupAttemptMessage({ email: "b@example.com", name: "Bình" });
	expect(m.subject).toBe("Có người vừa thử đăng ký TOX bằng email của bạn");
	expect(m.html).toContain("Bình");
	expect(m.text).toContain("Vừa có người thử đăng ký TOX");
});
```

Nếu `split("\n")` không khớp vì renderer thêm chữ quanh link, đổi thành kiểm tra có một dòng `includes(url)`; điều bắt buộc là URL không bị ngắt.

Trong `mailer.test.ts` thêm: `sendInBackground(Promise.reject(new Error("render")))` không ném và `error` được gọi; log không chứa `"render"` stack của nội dung thư (chỉ cần không chứa `msg.text`/`msg.html`). Cập nhật `msg` có thêm `html`.

- [ ] **Step 3: Chạy** `pnpm vitest run src/emails src/common/mailer` → FAIL (module chưa có).

- [ ] **Step 4: Viết template và sửa code.** `Layout` (logo chữ "TOX", nội dung, chân thư "Email tự động, vui lòng không trả lời."), `VerifyEmail` (chào theo tên, nút "Kích hoạt tài khoản", link dạng chữ, "hiệu lực trong 24 giờ", "Nếu bạn không đăng ký TOX, hãy bỏ qua email này."), `SignupAttempt` (nội dung như `emails.ts` hiện tại). `lang="vi"` trên `<Html>`. `sendInBackground` chờ Promise; lỗi khi dựng thư log `"Dựng thư thất bại"` không kèm nội dung. `ConsoleMailer` chỉ log `to`, `subject`, `text` (không log `html`). Sửa 3 chỗ gọi trong `auth.ts`/`hooks.ts` chỉ cần truyền Promise (không `await`).

- [ ] **Step 5: Chạy** `pnpm test && pnpm check && pnpm build` → PASS, test đăng ký/xác minh hiện có vẫn pass (helpers `mailsTo` đọc `message.text`; nếu cần `await vi.waitFor` thì sửa test, không sửa logic).

- [ ] **Step 6: Commit** `Email: template React Email (HTML + text) cho thư kích hoạt và báo thử đăng ký`

### Task 2: ResendMailer

**Files:**
- Modify: `backend/package.json` (`resend`)
- Create: `backend/src/common/mailer/resendMailer.ts`, `backend/src/common/mailer/errors.ts`
- Modify: `backend/src/common/mailer/index.ts` (export; `sendInBackground` log thêm `code`)
- Test: `backend/src/common/mailer/__tests__/resendMailer.test.ts`, `mailer.test.ts`

**Interfaces:**
- Consumes: `MailMessage` (Task 1)
- Produces:
  - `class MailSendError extends Error { constructor(code: string) }` với `readonly code: string`; `message` chỉ là `"Gửi thư thất bại: <code>"`
  - `type ResendClient = Pick<Resend, "emails">`
  - `class ResendMailer implements Mailer { constructor(from: string, client: ResendClient) }`

- [ ] **Step 1: Cài** `pnpm add -E resend`.

- [ ] **Step 2: Viết test thất bại** với client giả `{ emails: { send: vi.fn() } }`:
  - `gửi đúng from/to/subject/html/text`: `send` được gọi với `{ from: "TOX <no-reply@mail.tox.io.vn>", to, subject, html, text }`.
  - `{ data: null, error: { name: "validation_error", message: "…" } }` → `rejects.toMatchObject({ code: "validation_error" })` và là `MailSendError`; `message` không chứa message của Resend.
  - `send` reject `new TypeError("fetch failed")` → ném `MailSendError` với `code: "network_error"`.
  - Trong `mailer.test.ts`: `mailer.send` reject `new MailSendError("validation_error")` → log `error` chứa `validation_error`, `to`, `subject`, không chứa `msg.text`, `msg.html`.

- [ ] **Step 3: Chạy** `pnpm vitest run src/common/mailer` → FAIL.

- [ ] **Step 4: Viết** `ResendMailer.send` (bọc lỗi SDK và lỗi ném thành `MailSendError`), `MailSendError`, sửa `sendInBackground` log `{ to, subject, code }` khi lỗi là `MailSendError`.

- [ ] **Step 5: Chạy** `pnpm test && pnpm check && pnpm build` → PASS.

- [ ] **Step 6: Commit** `Mailer: ResendMailer, lỗi gửi chỉ mang mã lỗi`

### Task 3: SmtpMailer và Mailpit

**Files:**
- Modify: `backend/package.json` (`nodemailer`; dev `@types/nodemailer`)
- Create: `backend/src/common/mailer/smtpMailer.ts`, `backend/compose.dev.yaml`
- Test: `backend/src/common/mailer/__tests__/smtpMailer.test.ts`

**Interfaces:**
- Consumes: `MailMessage`, `MailSendError` (Task 2)
- Produces: `class SmtpMailer implements Mailer { constructor(from: string, transport: Pick<Transporter, "sendMail">) }`

- [ ] **Step 1: Cài** `pnpm add -E nodemailer && pnpm add -DE @types/nodemailer`.

- [ ] **Step 2: Viết test thất bại:** transport thật `nodemailer.createTransport({ jsonTransport: true })`, gửi một thư, kết quả `sendMail` có `from`, `to`, `subject`, `html`, `text` đúng (spy `sendMail` để đọc tham số). Transport reject → ném `MailSendError` với `code: "smtp_error"`.

- [ ] **Step 3: Chạy** `pnpm vitest run src/common/mailer/__tests__/smtpMailer.test.ts` → FAIL.

- [ ] **Step 4: Viết** `SmtpMailer`. Viết `compose.dev.yaml`: service `mailpit`, image `axllent/mailpit:<pin phiên bản mới nhất>`, ports `127.0.0.1:1025:1025`, `127.0.0.1:8025:8025`.

- [ ] **Step 5: Chạy** `pnpm test && pnpm check && pnpm build` → PASS; `docker compose -f compose.dev.yaml config` không lỗi.

- [ ] **Step 6: Commit** `Mailer: SmtpMailer và Mailpit cho local`

### Task 4: Biến môi trường và chọn mailer

**Files:**
- Modify: `backend/src/common/utils/envConfig.ts`, `backend/src/common/mailer/index.ts`, `backend/.env.template`, `backend/README.md`
- Test: `backend/src/common/utils/__tests__/envConfig.test.ts` (tạo nếu chưa có), `backend/src/common/mailer/__tests__/mailer.test.ts`

**Interfaces:**
- Consumes: `ResendMailer`, `SmtpMailer`, `ConsoleMailer`
- Produces:
  - `envSchema` thêm `RESEND_API_KEY?: string` (min 1), `MAIL_FROM: string`, `SMTP_URL?: string` (url, `smtp://` hoặc `smtps://`)
  - `type MailerEnv = { NODE_ENV: "development" | "production" | "test"; RESEND_API_KEY?: string; MAIL_FROM: string; SMTP_URL?: string }`
  - `createMailer(e: MailerEnv): Mailer`; `mailer = createMailer(env)`

- [ ] **Step 1: Viết test thất bại** (gọi `envSchema.safeParse` với object đủ biến bắt buộc hiện có):
  - production thiếu `RESEND_API_KEY` → lỗi ở path `RESEND_API_KEY`; thiếu `MAIL_FROM` → lỗi ở path `MAIL_FROM`.
  - production `MAIL_FROM: "TOX no-reply"` → lỗi; `"TOX <no-reply@mail.tox.io.vn>"` và `"no-reply@mail.tox.io.vn"` → hợp lệ.
  - development không có `MAIL_FROM` → `"TOX <no-reply@localhost>"`.
  - `createMailer({ NODE_ENV: "production", RESEND_API_KEY: "re_x", MAIL_FROM })` → `instanceof ResendMailer`; development có `SMTP_URL` → `SmtpMailer`; development không có → `ConsoleMailer`; test có `SMTP_URL` → vẫn `ConsoleMailer`.
  - Xóa test cũ "production ném lỗi vì chưa cấu hình".

- [ ] **Step 2: Chạy** `pnpm vitest run src/common` → FAIL.

- [ ] **Step 3: Viết.** Thêm điều kiện production vào `superRefine` hiện có; mặc định `MAIL_FROM` trong `transform` cuối. Định dạng `MAIL_FROM`: `^[^<>@\s]+@[^<>@\s]+$` hoặc `^.+ <[^<>@\s]+@[^<>@\s]+>$`. `createMailer` dựng `new ResendMailer(e.MAIL_FROM, new Resend(e.RESEND_API_KEY))`, `new SmtpMailer(e.MAIL_FROM, nodemailer.createTransport(e.SMTP_URL))`. `.env.template`: thêm `SMTP_URL="smtp://localhost:1025"` (comment: chạy `docker compose -f compose.dev.yaml up -d`, xem thư ở http://localhost:8025; xóa dòng để in thư ra log) và `MAIL_FROM` comment mẫu. README backend: đoạn ngắn về Mailpit.

- [ ] **Step 4: Chạy** `pnpm test && pnpm check && pnpm build` → PASS.

- [ ] **Step 5: Thử tay ở local:** `docker compose -f compose.dev.yaml up -d`, `pnpm dev` với `SMTP_URL`, đăng ký ở web → thư hiện ở http://localhost:8025, HTML đúng màu, bản text có link nguyên vẹn, bấm link xác minh được.

- [ ] **Step 6: Commit** `Mailer: chọn Resend/SMTP/console theo môi trường, bắt buộc cấu hình email ở production`

### Task 5: Tài liệu và deploy

**Files:**
- Modify: `deploy/backend.env.example`, `deploy/README.md`, `docs/architecture/auth.md` (mục 2.4, mục 9 vị trí template), `docs/tasks/auth.md`

- [ ] **Step 1: Sửa tài liệu.**
  - `backend.env.example`: `RESEND_API_KEY=<key-resend-chi-quyen-gui>`, `MAIL_FROM=TOX <no-reply@mail.tox.io.vn>`.
  - `deploy/README.md`: bỏ dòng "Backend chưa chạy được ở production vì chưa có Mailer…" ở "Còn thiếu"; thêm mục kiểm tra domain `mail.tox.io.vn` (SPF, DKIM xanh trên Resend; DMARC `_dmarc.mail.tox.io.vn` bắt đầu `p=none`); ghi `backend.env` trên VPS đã có 2 biến (01/12/2026).
  - `auth.md` 2.4: thêm `SMTP_URL`; ví dụ `MAIL_FROM` thành `TOX <no-reply@mail.tox.io.vn>`; mục 9 template ở `backend/src/emails/`.
  - `tasks/auth.md`: AUTH-08 `[x]` (ghi Resend, SMTP/Mailpit, React Email; nhánh `feat/auth-mailer`); AUTH-02 `[~]` "có Mailpit (`backend/compose.dev.yaml`), chưa có PostgreSQL local"; thêm dòng lịch sử 01/12/2026.

- [ ] **Step 2: Kiểm tra** `git diff --stat` chỉ gồm các file trên; không có chuỗi `re_` thật: `git grep -n "re_[A-Za-z0-9]\{20,\}"` → không có kết quả.

- [ ] **Step 3: Commit** `Docs: AUTH-08 xong, biến môi trường email, kiểm tra domain gửi thư`
