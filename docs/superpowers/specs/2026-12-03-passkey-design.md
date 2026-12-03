# Thiết kế: Passkey (AUTH-40 → AUTH-46)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 03/12/2026 |
| Task | AUTH-40, 41, 42, 43, 44, 45, 46 ([tasks/auth.md](../../tasks/auth.md#phase-3-passkey-34-ngày)) |
| Thiết kế gốc | [architecture/auth.md mục 5](../../architecture/auth.md#5-passkey-webauthn) |
| Trạng thái | Đã triển khai (03/12/2026) |

## 1. Mục đích

TOX chốt mật khẩu tối thiểu 12 ký tự (thấp hơn mức 15 của NIST) và bù lại bằng cách khuyến khích đăng nhập không mật
khẩu. Passkey là cách đó: chống phishing, không đoán được, không lộ khi DB bị lộ. Phase 3 cho người dùng tạo passkey,
đăng nhập bằng passkey (nút và gợi ý trong ô email) và quản lý passkey trong trang Bảo mật.

**Mục tiêu**

- Người đã đăng nhập tạo được passkey (trang Bảo mật, hoặc lời mời ngay sau khi đăng nhập).
- `/login` đăng nhập được bằng passkey không cần gõ email; passkey hiện trong gợi ý autofill của ô email.
- Trang Bảo mật: danh sách passkey (tên, ngày tạo, lần dùng cuối), đổi tên, xóa.
- Thư báo khi thêm (và khi xóa) passkey.
- Mất passkey vẫn vào lại được (quên mật khẩu, Google).
- E2E thật: trình duyệt → web → backend → PostgreSQL, với authenticator ảo.

**Không làm**

- Đăng ký tài khoản chỉ bằng passkey (passkey luôn tạo khi đã đăng nhập).
- Ghi `auth_event` (bảng chưa có; AUTH-20 làm cho mọi sự kiện một lần, gồm `passkey_added`, `passkey_removed`,
  `sign_in` với `method: passkey`).
- Tra tên từ AAGUID qua danh sách cộng đồng; passkey dùng làm yếu tố thứ hai (2FA).
- Attestation (giữ `attestationType: "none"`).

**Thất bại dù chạy được nếu:** passkey tạo trên production bị mất khi đổi cấu hình (`rpID` sai), thêm passkey được
bằng một phiên cũ bị đánh cắp, lời mời tạo passkey làm phiền mỗi lần mở trang, hay đăng nhập bằng mật khẩu bị chặn
bởi lỗi của luồng passkey.

## 2. Hướng tiếp cận

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| Plugin `@better-auth/passkey` + hook của TOX | Plugin lo challenge, verify (SimpleWebAuthn), lưu DB; TOX bù chỗ thiếu bằng before/after hook và một plugin nhỏ. | **Chọn** (đúng ADR 1.1) |
| Tự viết bằng `@simplewebauthn/server` | Kiểm soát hết nhưng tự lo challenge, origin, counter; đi ngược ADR chọn Better Auth. | Loại |

E2E (AUTH-46):

| Hướng | Đánh đổi | Kết quả |
| --- | --- | --- |
| Web + backend + PostgreSQL thật (service container trong CI, compose ở local) | Giống production nhất; CI chậm thêm 1–2 phút. Đóng nốt phần PostgreSQL của AUTH-02. | **Chọn** (người dùng chọn) |
| Backend trên PGlite qua `pglite-socket` | Không cần DB thật, nhưng thêm gói và script khởi động riêng, lệch production. | Loại |
| Chỉ web, giả lập API | Nhẹ, nhưng không kiểm tra verify phía server. | Loại |

## 3. Điều đã biết về plugin (`@better-auth/passkey@1.7.29`)

Đọc mã nguồn đã đóng gói:

- Endpoint: `/passkey/generate-register-options`, `/passkey/verify-registration`,
  `/passkey/generate-authenticate-options`, `/passkey/verify-authentication`, `/passkey/list-user-passkeys`,
  `/passkey/update-passkey`, `/passkey/delete-passkey`.
- Chạy trên SimpleWebAuthn **v13** (thiết kế gốc ghi v14, phải sửa).
- `userID` là chuỗi ngẫu nhiên 32 ký tự, không phải email; `attestationType: "none"`; challenge lưu ở bảng
  `verification`, có hạn, dùng một lần.
- Đăng ký dùng `freshSessionMiddleware`, nhưng TOX đặt `session.freshAge: 0` nên kiểm tra này **luôn qua**.
  Xóa chỉ dùng `sessionMiddleware`.
- Mặc định `residentKey: "preferred"`; chỉnh được qua `authenticatorSelection`.
- Schema `passkey`: `name, publicKey, userId, credentialID, counter, deviceType, backedUp, transports, createdAt,
  aaguid`. **Không** có lần dùng cuối; tùy chọn `schema` của plugin chỉ đổi tên cột, không thêm cột.
- Không gửi thư nào; không có rate limit riêng.
- Plugin `captcha` không áp lên endpoint passkey (chỉ `/sign-up/email`, `/sign-in/email`, `/request-password-reset`).

## 4. Thiết kế

### 4.1 Backend (AUTH-40, 42)

**Cấu hình** (`auth.ts`):

```ts
passkey({
  rpID: env.PASSKEY_RP_ID,
  rpName: "TOX",
  origin: env.CORS_ORIGIN,
  authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
})
```

- `residentKey: "required"`: passkey phải là discoverable credential, vì đăng nhập không nhập email.
- `origin` lấy từ cấu hình, không từ request.
- Thêm `passkeyClient()` vào `web/src/shared/api/auth-client.ts`.

**Biến môi trường `PASSKEY_RP_ID`**: bắt buộc khi `NODE_ENV=production`; local/test mặc định là hostname của
`CORS_ORIGIN` (`localhost`). Production là **`tox.io.vn`** (thiết kế gốc ghi `tox.vn`: sai, phải sửa). Đổi giá trị
sau khi chạy thật thì mọi passkey đã tạo không dùng được nữa; ghi cảnh báo này ở `.env.template`,
`deploy/README.md` và mục 2.4 của thiết kế gốc. Thêm biến vào cấu hình deploy (compose/biến repo) giống
`TURNSTILE_*`.

**Lần dùng cuối**: một plugin nhỏ của TOX (cùng kiểu `verifyEmailWithPassword`) khai báo thêm trường
`lastUsedAt` (date, không bắt buộc) cho model `passkey`, để Better Auth tạo cột và trả trường này trong
`/passkey/list-user-passkeys`. After hook của `/passkey/verify-authentication` thành công thì cập nhật `lastUsedAt`
của passkey vừa dùng (tìm theo `credentialID` = `body.response.id`, cùng `userId` của phiên vừa tạo).
*Builder kiểm chứng*: adapter Drizzle có trả trường plugin khai báo thêm; nếu không, dùng cách khác cho list nhưng
giữ hành vi.

**Migration**: sinh bằng Better Auth CLI/Drizzle như AUTH-04 (bảng `passkey` + cột `last_used_at`), khớp mục 8 của
thiết kế gốc.

**Phiên vừa đăng nhập (10 phút)**: before hook gọi `assertFreshSession` (đã có trong `hooks.ts`) cho
`/passkey/generate-register-options`, `/passkey/verify-registration`, `/passkey/delete-passkey`. Quá 10 phút trả
403 `SESSION_NOT_FRESH` như AUTH-33. Đổi tên không cần phiên fresh.

**Thư báo** (React Email, có bản text, gửi bất đồng bộ, lỗi thì log):

- `/passkey/verify-registration` thành công → "Tài khoản của bạn vừa được thêm passkey" (tên passkey, thời điểm,
  thiết bị/IP nếu sẵn, hướng dẫn xóa trong trang Bảo mật và đổi mật khẩu nếu không phải mình).
- `/passkey/delete-passkey` thành công → "Một passkey đã bị xóa khỏi tài khoản" (*quyết định của người viết*: cùng
  lý do với thư hủy liên kết Google của AUTH-33).

**Rate limit** (`customRules`, theo IP):

| Đường dẫn | Ngưỡng | Lý do |
| --- | --- | --- |
| `/passkey/generate-authenticate-options` | 60/phút | Conditional UI gọi mỗi lần mở `/login`; lớp học dùng chung IP |
| `/passkey/verify-authentication` | 20/phút | Như `/sign-in/email` |
| `/passkey/generate-register-options`, `/passkey/verify-registration` | 10/phút | Như `/link-social` |
| `/passkey/update-passkey`, `/passkey/delete-passkey` | 30/phút | Như `/revoke-session` |

**Không đụng tới**: bộ đếm khóa đăng nhập sai (`signInThrottle`) không áp cho passkey (passkey không đoán được).
Đăng nhập bằng passkey **không** xóa bộ đếm sai mật khẩu của email đó (*quyết định của người viết*: bộ đếm khóa
theo email gõ vào, passkey không có email trong request).

**Phương thức cuối cùng**: không có trường hợp xóa passkey làm mất cách đăng nhập cuối, vì passkey chỉ tạo được khi
đã có mật khẩu hoặc Google, và hai cách đó không gỡ hết được (mật khẩu không hủy được, Google cuối cùng bị Better Auth
chặn). Ghi rõ điều này trong thiết kế gốc, không cần code.

### 4.2 Trang Bảo mật: khối Passkey (AUTH-41)

Feature mới `features/passkeys` (thêm vào steiger như `linked-accounts`), card thứ tư trong `SecuritySettingsPage`.

```
┌ Passkey ───────────────────────────────────────────────┐
│ Đăng nhập bằng vân tay, khuôn mặt hoặc mã khóa màn hình │
│ thay cho mật khẩu.                                      │
│                                                         │
│ Chrome trên Windows                     [Đổi tên] [Xóa] │
│ Tạo 03/12/2026 · Dùng lần cuối 2 giờ trước              │
│ iPhone                                  [Đổi tên] [Xóa] │
│ Tạo 01/12/2026 · Chưa dùng                              │
│                                                         │
│ [+ Thêm passkey]                                        │
└─────────────────────────────────────────────────────────┘
```

- Danh sách: `useQuery` trên `/passkey/list-user-passkeys`; rỗng thì một dòng "Chưa có passkey nào".
- **Thêm**: bấm "Thêm passkey" → gọi `authClient.passkey.addPasskey({ name })` với tên mặc định đọc từ user agent
  (vd. "Chrome trên Windows"). Hàm `describeUserAgent` đang ở `features/sessions/lib` → chuyển sang `shared/lib` để
  dùng chung (CLAUDE.md). Người dùng đổi tên sau bằng "Đổi tên". Hủy hộp thoại của trình duyệt
  (`NotAllowedError`/`AbortError`) thì im lặng; passkey đã có trên thiết bị (`InvalidStateError`, do
  `excludeCredentials`) thì báo "Thiết bị này đã có passkey cho TOX".
- **Đổi tên**: sửa ngay trên dòng (ô nhập + Lưu/Hủy), 1–50 ký tự, trim, không ký tự điều khiển (kiểm tra cả ở before
  hook của `/passkey/update-passkey`).
- **Xóa**: không hộp thoại xác nhận (giống thu hồi phiên ở AUTH-19); có thư báo nên xóa nhầm vẫn biết.
- 403 `SESSION_NOT_FRESH` khi thêm/xóa: dùng lại cách mời đăng nhập lại của `linked-accounts` (đăng xuất rồi
  `/login?redirectTo=/settings/security`). Nếu hai feature cần cùng thông báo/nút thì đưa phần đó lên `shared/`.
- Trình duyệt không hỗ trợ WebAuthn (`!window.PublicKeyCredential`): vẫn hiện danh sách (để xóa), ẩn nút thêm, kèm
  một dòng "Trình duyệt này không hỗ trợ passkey".
- Mỗi nút tắt khi mutation của nó đang chạy, có nhãn chờ ("Đang thêm…", "Đang xóa…"), có test bấm đôi chỉ gửi một
  request (CLAUDE.md).

### 4.3 Đăng nhập bằng passkey ở `/login` (AUTH-43)

```
Đăng nhập
[ Tiếp tục với Google ]
[ Đăng nhập bằng passkey ]
──────── hoặc ────────
Email     [__________]   ← gợi ý autofill có passkey
Mật khẩu  [__________]
```

- Nút "Đăng nhập bằng passkey" (nằm trong `aboveForm`, cạnh nút Google) → `authClient.signIn.passkey()`, không
  CAPTCHA. Thành công thì chuyển trang như đăng nhập mật khẩu (`redirectTo` an toàn). Hủy thì im lặng; lỗi khác báo
  "Không đăng nhập được bằng passkey. Hãy thử lại hoặc dùng mật khẩu." (không phân biệt passkey lạ/đã xóa).
- Conditional UI: khi trang mở, nếu `PublicKeyCredential.isConditionalMediationAvailable?.()` trả `true` thì gọi
  `authClient.signIn.passkey({ autoFill: true })` một lần. Lỗi/hủy của luồng này luôn im lặng và không ảnh hưởng form
  mật khẩu. Bấm nút passkey thì luồng autofill bị hủy (SimpleWebAuthn tự hủy ceremony cũ) rồi chạy luồng nút.
  Ô email đã có `autocomplete="username webauthn"`.
- Không hỗ trợ WebAuthn thì ẩn nút, không chạy autofill.
- Tách `features/passkey-sign-in` (nút + hook autofill); `LoginPage` ghép vào giống `GoogleSignInButton`.

### 4.4 Lời mời tạo passkey (AUTH-44)

Hiện ở đầu nội dung của `AppShell` khi **tất cả** đúng:

1. Trình duyệt hỗ trợ WebAuthn và có authenticator trên máy
   (`isUserVerifyingPlatformAuthenticatorAvailable()` trả `true`);
2. phiên hiện tại tạo chưa tới 10 phút (tức là vừa đăng nhập bằng mật khẩu hoặc Google; trùng ngưỡng phiên fresh nên
   bấm tạo là chạy được);
3. user chưa có passkey nào;
4. localStorage không có lựa chọn "Để sau" của user này trong 30 ngày qua (khóa theo user id; đọc/ghi bọc try/catch,
   lỗi thì coi như chưa chọn);
5. không ở `/settings/security` (trang đó đã có khối Passkey).

```
┌──────────────────────────────────────────────────────────┐
│ Đăng nhập nhanh hơn bằng passkey                          │
│ Dùng vân tay, khuôn mặt hoặc mã khóa màn hình thay mật    │
│ khẩu.                          [Tạo passkey]  [Để sau]    │
└──────────────────────────────────────────────────────────┘
```

- "Tạo passkey" chạy cùng luồng thêm của 4.2 (dùng chung hook); thành công thì báo ngắn rồi ẩn. Hủy hộp thoại thì
  vẫn giữ lời mời.
- "Để sau" lưu thời điểm, ẩn ngay; sau 30 ngày (và lại vừa đăng nhập) thì hỏi lại.
- Vừa đăng nhập bằng passkey thì điều kiện 3 đã sai, không hiện.
- Đặt ở `features/passkey-nudge` (hoặc gộp vào `features/passkeys` nếu steiger cho phép); `AppShell` nhận qua slot.

### 4.5 Khôi phục khi mất passkey (AUTH-45)

Passkey chỉ là cách đăng nhập thêm, nên mất passkey thì dùng mật khẩu, Google hoặc quên mật khẩu. Việc cần làm:

- Test backend: user chỉ có Google (không có account `credential`) xin link đặt lại → nhận thư → đặt mật khẩu xong
  thì có account `credential` và đăng nhập được bằng mật khẩu. Hàm `resetCredentialPassword` của Better Auth có vẻ
  đã tạo account khi chưa có; nếu không thì sửa.
- Sửa câu chữ nếu cần để người dùng hiểu đây cũng là cách "đặt mật khẩu lần đầu".

### 4.6 E2E (AUTH-46)

- **Hạ tầng**: thêm `postgres:16` vào `backend/compose.dev.yaml` (đóng AUTH-02 phần PostgreSQL, cập nhật hướng dẫn
  chạy local). Playwright đặt ở `web/e2e/` (`@playwright/test`, Chromium), lệnh `pnpm e2e`.
- **Dữ liệu**: script seed của backend tạo user đã xác minh email, có mật khẩu (băm bằng `hashPassword`), chạy sau
  `db:migrate`. Turnstile dùng key test "luôn pass" của Cloudflare (site key `1x00000000000000000000AA`, secret đã là
  mặc định ngoài production).
- **Authenticator ảo**: CDP `WebAuthn.enable` + `WebAuthn.addVirtualAuthenticator`
  (`protocol: "ctap2"`, `transport: "internal"`, `hasResidentKey: true`, `hasUserVerification: true`,
  `isUserVerified: true`, `automaticPresenceSimulation: true`).
- **Kịch bản**:
  1. Đăng nhập mật khẩu → thấy lời mời → "Tạo passkey" → trang Bảo mật liệt kê một passkey; thư báo có trong log
     mailer (hoặc Mailpit nếu bật).
  2. Đăng xuất → "Đăng nhập bằng passkey" → vào được trang chủ; "Dùng lần cuối" đã cập nhật.
  3. Đăng xuất → mở `/login`, focus ô email → chọn passkey từ autofill → vào được (*builder kiểm chứng* conditional
     UI chạy được với authenticator ảo ở Chromium headless; nếu không ổn định thì kiểm tra lời gọi
     `autoFill: true` bằng test component và ghi lại lý do).
  4. Đổi tên rồi xóa passkey → danh sách rỗng; đăng nhập bằng passkey thất bại với câu báo chung.
  5. "Để sau" → tải lại không còn lời mời.
- **CI**: job `e2e` chạy khi `web/` hoặc `backend/` đổi; service container `postgres:16`; migrate + seed; chạy backend
  và web (bản build `vite preview`), rồi `pnpm e2e --trace off`. Job này phải xanh thì mới deploy, như các job kiểm
  tra khác (*quyết định của người viết*).

## 5. Tài liệu cần cập nhật

- `architecture/auth.md`: mục 1.3 (SimpleWebAuthn v13), 2.3, 2.4 (`PASSKEY_RP_ID = tox.io.vn`, cảnh báo), 5 (hành vi
  thật: fresh qua hook, `residentKey: required`, lần dùng cuối, thư báo, rate limit, phương thức cuối), 8 (cột
  `last_used_at`), 9, 11.
- `tasks/auth.md`: đánh dấu AUTH-40 → 46 (và AUTH-02 phần PostgreSQL) kèm lệch so với mô tả; AUTH-42 ghi rõ
  `auth_event` để AUTH-20.
- `deploy/README.md`: `PASSKEY_RP_ID`.
- `CLAUDE.md`: thêm vào danh sách "Already shared" các thứ mới đưa lên `shared/`.

## 6. Để lại cho người triển khai

- Tên file, cách chia hook/plugin trong `backend/src/api/auth/`.
- Câu chữ cụ thể trong thư và giao diện (theo giọng các thư/khối đã có).
- Cách chạy backend + web trong CI (script hay `webServer` của Playwright).

## Lịch sử thay đổi

| Ngày | Thay đổi |
| --- | --- |
| 03/12/2026 | Tạo thiết kế |
| 03/12/2026 | Đã triển khai AUTH-40 → 46; chỗ lệch (SimpleWebAuthn v13, `PASSKEY_RP_ID=tox.io.vn`, thư báo khi xóa, nudge không có thông báo thành công) ghi ở [tasks/auth.md](../../tasks/auth.md#phase-3-passkey-34-ngày) |
