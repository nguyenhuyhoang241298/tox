# Thiết kế: Quên mật khẩu / đặt lại mật khẩu (AUTH-17)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 01/12/2026 |
| Trạng thái | Chờ duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 7 "Quên mật khẩu / đặt lại mật khẩu", mục 3.3 rate limit) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-17 |

## 1. Mục đích

Đăng nhập đã chạy (AUTH-15) nhưng người quên mật khẩu chưa có cách lấy lại tài khoản; `/login` còn TODO
"Quên mật khẩu?". Luồng này cũng là nền cho:

- AUTH-16: tài khoản bị khóa tạm mở được bằng quên mật khẩu.
- AUTH-45: tài khoản chỉ có Google/passkey đặt mật khẩu lần đầu qua luồng này (đường khôi phục khi mất passkey).

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- `/forgot-password`: nhập email, luôn nhận cùng một thông điệp.
- Email chứa link `${CORS_ORIGIN}/reset-password#token=…`, hạn 30 phút, dùng một lần; xin link mới thì link cũ hết
  hiệu lực.
- `/reset-password`: nhập mật khẩu mới (cùng chính sách + HIBP như đăng ký). Xong thì: mọi phiên đăng nhập bị thu hồi,
  email được coi là đã xác minh, gửi email "Mật khẩu của bạn vừa được thay đổi", chuyển về `/login` (không tự đăng
  nhập).
- Link "Quên mật khẩu?" ở `/login`.
- Rate limit `/request-password-reset` theo IP và theo email; `/reset-password` theo IP.

**Ngoài phạm vi**

- CAPTCHA (AUTH-12).
- Khóa tạm theo tài khoản và mở khóa (AUTH-16). Luồng này không đụng tới trạng thái khóa vì chưa có.
- Đổi mật khẩu khi đang đăng nhập (AUTH-18), ghi `auth_event` (AUTH-20).
- Hàng đợi gửi email (vẫn gửi bất đồng bộ bằng `sendInBackground`).

**Điều không được xảy ra**

- Lộ email có tài khoản hay không (thông điệp, mã lỗi, thời gian phản hồi của `/request-password-reset`).
- Token lọt vào log máy chủ, header Referer, hay lưu dạng rõ trong DB.
- Link dựng từ header `Host`/`X-Forwarded-Host` (password reset poisoning).
- Đặt lại xong mà phiên cũ (có thể của kẻ đã chiếm tài khoản) vẫn dùng được.
- Chỉ mới **xin** link đã làm thay đổi tài khoản (khóa, đổi mật khẩu, xóa phiên).

## 3. Cách làm (approaches)

| Cách | Đánh đổi | Kết quả |
| --- | --- | --- |
| **Dùng `/request-password-reset` và `/reset-password` có sẵn của Better Auth, thêm cấu hình + hook** | Ít code; token dùng một lần, đổi mật khẩu trong transaction, tạo mật khẩu lần đầu cho tài khoản không có mật khẩu đều do thư viện lo. Đánh dấu đã xác minh chạy **sau** transaction (xem 4.4) | **Chọn** |
| Tự viết plugin endpoint riêng (như `verify-email-with-password`) | Mọi bước trong một transaction; nhưng tự viết lại phần token/dùng một lần nhạy cảm nhất, nhiều code và test hơn, không hưởng bản vá của thư viện | Bỏ |

**Tài khoản chưa xác minh email đặt lại mật khẩu** (người dùng chọn): đặt lại xong thì coi email là **đã xác minh**.
Lý do: bấm được link trong hộp thư chứng minh quyền sở hữu email; đồng thời gỡ tài khoản bị kẻ khác đăng ký trước
(mật khẩu của kẻ đó bị thay). Cách còn lại (để nguyên chưa xác minh, bắt xác minh riêng) bị bỏ vì người dùng phải đi
vòng qua email thứ hai.

## 4. Thiết kế

### 4.1 Hành vi có sẵn của Better Auth 1.7.29 (đã đọc mã nguồn)

- `POST /request-password-reset {email, redirectTo?}`: email không tồn tại thì vẫn trả 200 với cùng body, có làm
  một truy vấn giả để cân thời gian. Có tài khoản thì tạo bản ghi `verification` với `identifier =
  "reset-password:<token>"`, `value = userId`, rồi gọi `sendResetPassword({ user, url, token })`. **Không** xóa
  token cũ của cùng người dùng.
- `GET /reset-password/:token?callbackURL=`: kiểm tra token rồi chuyển hướng tới `callbackURL?token=…` (token nằm
  trong query).
- `POST /reset-password {newPassword, token}`: kiểm tra độ dài 12–128, tìm token, kiểm hạn; trong một transaction:
  xóa token (dùng một lần), nếu bật `revokeSessionsOnPasswordReset` thì xóa mọi session, rồi cập nhật mật khẩu (hoặc
  tạo account `credential` nếu chưa có). Sau đó gọi `onPasswordReset({ user })`. Token sai/hết hạn: `400
  INVALID_TOKEN`.
- `verification.storeIdentifier`: `"hashed"` băm SHA-256 **cả** identifier (mất tiền tố); có dạng
  `{ default, overrides: { "reset-password:": … } }` và `{ hash: fn }` để tự băm.

### 4.2 Backend: cấu hình (`api/auth/auth.ts`)

- `emailAndPassword.resetPasswordTokenExpiresIn: 1800` (30 phút).
- `emailAndPassword.revokeSessionsOnPasswordReset: true`.
- `emailAndPassword.sendResetPassword`: bỏ qua `url` của Better Auth (trỏ về API, token trong query); gửi
  `buildResetPasswordUrl(token)` = `${env.CORS_ORIGIN}/reset-password#token=${token}` bằng `sendInBackground`.
  Link dựng từ cấu hình, không từ header. `redirectTo` web không gửi; nếu client gửi thì bị bỏ qua (link không dùng nó).
- `emailAndPassword.onPasswordReset`: đánh dấu đã xác minh (4.4) và gửi email "mật khẩu đã thay đổi".
- Tắt đường GET chuyển hướng `/reset-password/:token`: **không** dùng được `disabledPaths` (Better Auth so khớp
  nguyên chuỗi path thật như `/reset-password/abc`, không so pattern). Thay bằng nhánh trong `hooks.before`:
  `ctx.path === "/reset-password/:token"` thì ném `APIError("NOT_FOUND")` (builder kiểm tra `ctx.path` trong hook là
  pattern; nếu không thì chặn bằng route Express đặt trước handler của Better Auth). Test GET trả 404.
- `verification.storeIdentifier`: chỉ băm identifier có tiền tố `reset-password:`, và **giữ tiền tố + userId** để tìm
  được token cũ của một người dùng. Đề xuất: `overrides: { "reset-password:": { hash: (id) =>
  "reset-password:" + sha256base64url(id) } }`. Token khác (xác minh email là JWT, không lưu DB) không bị ảnh hưởng.
- `rateLimit.customRules`:
  - `"/request-password-reset": { window: 3600, max: 10 }` (theo IP).
  - `"/reset-password": { window: 900, max: 10 }` (theo IP; chặn dò token, dù token 24 ký tự ngẫu nhiên đã đủ chống).

### 4.3 Backend: hook (`api/auth/hooks.ts` hoặc file mới `resetPasswordHooks.ts`)

`hooks.before` hiện chỉ có `signUpBeforeHook`. Gộp thành một middleware phân nhánh theo `ctx.path` (hoặc gọi lần lượt).

**Before `/request-password-reset`:**

- Rate limit theo email: tối đa **3 lần/giờ cho mỗi email** (chuẩn hóa: trim + lowercase), lưu trong bộ nhớ như
  rate limit hiện có. Vượt thì **vẫn trả 200 cùng body như thường** và không tạo token/không gửi email (trả 429 sẽ lộ
  rằng email này vừa được xin link; trả giống nhau thì không lộ gì). Ghi log mức warn (không ghi email đầy đủ).
- Không ghi DB ở before hook (body chưa qua validate của Better Auth).

**Xóa token cũ khi cấp token mới:** trong `sendResetPassword` (lúc này token mới đã được lưu), **không await**: chạy
nền cùng việc gửi email (để nhánh có tài khoản không chậm hơn rõ so với nhánh không có, xem 4.9). Xóa mọi bản ghi
`verification` có `value = user.id`, `identifier` bắt đầu bằng `reset-password:` và `createdAt` **trước** bản ghi của
token vừa cấp (so theo thời điểm, không theo "khác token này", để hai request gần nhau không xóa chéo token mới của
nhau). Ghi bằng Drizzle. Lỗi thì log (link cũ còn sống tối đa 30 phút, chấp nhận được).

**Before `/reset-password`:**

- Body có `newPassword` là chuỗi 12–128 ký tự và có `token`: tìm `userId` từ token (đọc `verification` theo
  identifier đã băm), lấy email của người dùng, chạy `checkPasswordPolicy(newPassword, email)` và
  `isPwnedPassword(newPassword)`. Vi phạm thì trả `400` với cùng mã lỗi như đăng ký (`PASSWORD_TOO_COMMON`,
  `PASSWORD_CONTAINS_BLOCKED_WORD`, `PASSWORD_MATCHES_EMAIL`, `PASSWORD_COMPROMISED`). HIBP chỉ chạy khi
  `env.HIBP_ENABLED`, giống sign-up. Tách phần kiểm tra chung của sign-up thành một hàm dùng cho cả hai.
- Ghi nhớ `newPassword` hợp lệ theo `ctx.context` (WeakMap, như `pendingReplaces`) để `onPasswordReset` dùng (4.4).
- Token không tìm thấy/hết hạn: không làm gì, để endpoint trả `INVALID_TOKEN` chuẩn.
- Độ dài sai: để Better Auth trả `PASSWORD_TOO_SHORT/LONG`.

### 4.4 Đánh dấu email đã xác minh

Trong `onPasswordReset({ user })`, nếu `user.emailVerified` là false: trong một transaction Drizzle, khóa dòng user
(`SELECT … FOR UPDATE`, giống đăng ký lại), kiểm tra mật khẩu đang lưu **vẫn khớp** `newPassword` đã ghi nhớ ở before
hook (`verifyPassword`, ~10 ms), khớp thì `UPDATE user SET email_verified = true`; không khớp thì log warn và không
đánh dấu. `databaseHooks`/`afterEmailVerification` không chạy, ghi chú như mục 6.4 của auth.md.

Lý do kiểm tra lại mật khẩu: giữa lúc transaction đổi mật khẩu kết thúc và lúc đánh dấu, một request đăng ký lại
(`signUpAfterHook`) có thể thay mật khẩu của tài khoản còn chưa xác minh. Nếu vẫn đánh dấu thì kẻ đăng ký lại sở hữu
tài khoản đã xác minh. Khóa dòng + so mật khẩu bảo đảm chỉ đánh dấu khi mật khẩu đang lưu là của người vừa đặt lại.
Có test cho nhánh "mật khẩu đã bị thay -> không đánh dấu".

Rủi ro đã chấp nhận: bước này chạy sau transaction đổi mật khẩu. Nếu nó lỗi thì mật khẩu đã đổi nhưng email vẫn chưa
xác minh; người dùng đăng nhập sẽ thấy "chưa xác minh" và có nút gửi lại link (AUTH-15), hoặc xin reset lại. Lỗi thì
log mức error, request vẫn trả 200 (mật khẩu đã đổi thật).

Tên và ảnh của tài khoản chưa xác minh **giữ nguyên** (khác với đăng ký lại, ở đó có tên mới để thay). Chấp nhận: kẻ
đăng ký trước có thể đã đặt tên; chủ thật đổi tên được khi có trang hồ sơ.

### 4.5 Email

Hai template React Email mới trong `backend/src/emails/`, có HTML + text, tiếng Việt, dùng `Layout`/`components` sẵn có:

- `ResetPassword`: tiêu đề "Đặt lại mật khẩu TOX". Chào theo tên, nút/link đặt lại, "Link hết hạn sau 30 phút",
  "Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu của bạn không thay đổi." Không đặt token trong tiêu đề.
  Tài khoản chưa có mật khẩu (chỉ Google/passkey) dùng **cùng** template (câu chữ trung tính "đặt mật khẩu").
- `PasswordChanged`: tiêu đề "Mật khẩu TOX của bạn vừa được thay đổi". Thời điểm, "mọi thiết bị đã được đăng xuất",
  "Nếu không phải bạn, hãy đặt lại mật khẩu ngay" kèm link `/forgot-password`. Không có dòng liên hệ: `/contact` chưa làm; đặt lại đã đủ lấy lại quyền vì mọi phiên bị thu hồi. Thêm kênh liên hệ khi có trang `/contact`.

Hàm dựng message đặt trong `api/auth/emails.tsx` (`resetPasswordMessage`, `passwordChangedMessage`,
`buildResetPasswordUrl`) theo khuôn hiện có.

### 4.6 Web

```
features/forgot-password/
├── model/schema.ts                  # zod: email (trim, hợp lệ)
├── model/use-request-password-reset.ts  # useMutation -> authClient.requestPasswordReset({ email })
└── ui/forgot-password-form.tsx
features/reset-password/
├── model/schema.ts                  # zod: mật khẩu mới 12–128 (giống sign-up), không cần ô nhập lại
├── model/errors.ts                  # mã lỗi -> câu tiếng Việt
├── model/use-reset-password.ts      # useMutation -> authClient.resetPassword({ newPassword, token })
└── ui/reset-password-form.tsx
pages/forgot-password/  pages/reset-password/
```

Quy tắc chung (CLAUDE.md, DESIGN.md): chỉ semantic token, dùng `shared/ui` (`FormField`, `Input`, `PasswordInput`,
`Button`, `FormAlert`, `Card`, `Logo`), mọi lời gọi qua `useMutation`, nút khóa theo `isSubmitting ||
mutation.isPending` với nhãn đang chạy, có test bấm 2 lần chỉ gửi 1 request. Thông điệp 429 dùng
`RATE_LIMITED_MESSAGE`. Thanh đo độ mạnh mật khẩu: dùng lại đúng component của sign-up; nếu nó đang nằm trong
`features/sign-up` thì chuyển sang `shared/ui` trong cùng thay đổi.

**`/forgot-password`** (bọc `GuestOnly`):

```
        [Logo TOX]
┌──────────────────────────────┐
│ Quên mật khẩu                │
│ Nhập email, chúng tôi gửi    │
│ link đặt lại mật khẩu.       │
│ Email                        │
│ [__________________________] │  autocomplete="username"
│ [      Gửi link đặt lại    ] │  -> "Đang gửi…"
│ ← Quay lại đăng nhập         │
└──────────────────────────────┘
```

Gửi xong (200) thay form bằng: "Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật khẩu. Link hết
hạn sau 30 phút." + link "Quay lại đăng nhập". 429: `RATE_LIMITED_MESSAGE`. Lỗi mạng/khác: câu lỗi chung, cho gửi lại.

**`/reset-password`** (**không** bọc `GuestOnly`: người đang đăng nhập mở link vẫn đặt lại được; sau khi đặt lại mọi
phiên bị thu hồi, web refetch session):

- Đọc token từ `location.hash` (`#token=…`) một lần khi mount, rồi xóa hash khỏi URL (`history.replaceState`) để
  token không nằm lại trên thanh địa chỉ/lịch sử. Không có token: hiện "Link không hợp lệ" + nút "Xin link mới" tới
  `/forgot-password`.
- Form: một ô "Mật khẩu mới" (`PasswordInput`, `autocomplete="new-password"`) + thanh đo độ mạnh, nút "Đặt mật khẩu
  mới" -> "Đang lưu…".
- 200: refetch session, thay form bằng màn hình thành công ngay trên `/reset-password`: "Đã đặt mật khẩu mới. Mọi
  thiết bị đã được đăng xuất." + nút "Đăng nhập" tới `/login`. Không chuyển trang kèm `state`: `/login` bọc
  `GuestOnly`, người đang đăng nhập tài khoản khác sẽ bị đẩy về `/` và mất thông báo.
- `INVALID_TOKEN`: "Link đặt lại đã hết hạn hoặc đã được dùng." + nút "Xin link mới".
- Lỗi chính sách mật khẩu: hiện ở ô mật khẩu, cùng câu chữ như đăng ký (dùng chung bảng mã lỗi -> câu; nếu đang nằm
  trong `features/sign-up/model/errors.ts` thì chuyển phần chung sang `shared/lib`).
- 429: `RATE_LIMITED_MESSAGE`.

**`/login`:** thay TODO bằng link "Quên mật khẩu?" tới `/forgot-password` (đặt cạnh nhãn ô mật khẩu hoặc dưới ô).

**Routes:** thêm `forgotPassword: '/forgot-password'`, `resetPassword: '/reset-password'` vào `ROUTES`, đăng ký trong
`app/router.tsx`.

### 4.7 Test

Backend (integration, theo khuôn `signIn.test.ts`/`verifyEmail.test.ts`, mailer là `ConsoleMailer`/mock để lấy link):

- Email có và không có tài khoản: cùng status, cùng body.
- Link trong email đúng dạng `${CORS_ORIGIN}/reset-password#token=…`; bản ghi `verification` không chứa token rõ.
- Đặt lại thành công: đăng nhập được bằng mật khẩu mới, không bằng mật khẩu cũ; mọi session cũ bị thu hồi; email
  "đã thay đổi" được gửi; response không có cookie session.
- Token dùng lần 2: `INVALID_TOKEN`. Token hết hạn (giả thời gian hoặc sửa `expiresAt`): `INVALID_TOKEN`.
- Xin link 2 lần: link 1 hết hiệu lực, link 2 dùng được.
- Tài khoản chưa xác minh: đặt lại xong thì `emailVerified = true` và đăng nhập được.
- Tài khoản không có account `credential`: đặt lại xong có mật khẩu, đăng nhập được.
- Mật khẩu mới vi phạm chính sách/HIBP: 400 đúng mã, token **chưa** bị tiêu (dùng lại được với mật khẩu hợp lệ).
- Rate limit: IP request thứ 11/giờ trả 429; cùng email lần thứ 4/giờ trả 200 nhưng không gửi email.
- `GET /api/v1/auth/reset-password/<token>` trả 404.

Web (Vitest + Testing Library): validate form, thông điệp sau khi gửi, đọc và xóa token khỏi hash, các nhánh lỗi,
chuyển về `/login` có thông báo, bấm 2 lần chỉ 1 request (cả hai form), link "Quên mật khẩu?" ở `/login`.

### 4.8 Tài liệu

- `docs/tasks/auth.md`: AUTH-17 `[x]` kèm ghi chú lệch (nếu có); lịch sử thay đổi.
- `docs/architecture/auth.md` mục 7: ghi các điểm lệch ở 4.9 và cách đã triển khai (link `#token`, tắt GET callback, `storeIdentifier`
  giữ tiền tố, giới hạn theo email trả 200 thay vì 429, đánh dấu đã xác minh sau reset); mục 3.3 cập nhật dòng
  `/request-password-reset` và thêm `/reset-password`.

### 4.9 Lệch so với thiết kế gốc và task (ghi vào auth.md khi xong)

| Thiết kế gốc / task | Thiết kế này | Lý do |
| --- | --- | --- |
| Link `https://tox.vn/reset-password?token=…`, "dựng từ `BETTER_AUTH_URL`" | Link `${CORS_ORIGIN}/reset-password#token=…` | Trang đặt lại nằm ở web (`CORS_ORIGIN`), giống link xác minh email; `#` giữ token khỏi log và Referer. Vẫn dựng từ cấu hình, không từ header |
| `redirectTo` chỉ nhận đường dẫn nội bộ | Không dùng `redirectTo`; link không chứa nó | Không có chỗ cần chuyển hướng tùy biến, bỏ thì hết rủi ro open redirect |
| Gửi qua hàng đợi, "cùng thời gian phản hồi" | Gửi nền bằng `sendInBackground` (chưa có hàng đợi). Nhánh có tài khoản vẫn thêm 1 INSERT so với 1 SELECT của nhánh không có | Chênh nhỏ, ghi nhận như đăng ký; làm đều thời gian cùng AUTH-16 |
| Email "mật khẩu đã thay đổi" kèm cách liên hệ | Chỉ có link đặt lại mật khẩu | Chưa có kênh liên hệ thật (người dùng chọn) |
| Rate limit ~3/email/giờ | Vượt giới hạn theo email vẫn trả 200, không gửi | Trả 429 theo email sẽ lộ thông tin |

## 5. Để lại cho người làm

- Câu chữ cụ thể trong trang và email (giữ ý ở trên).
- Vị trí đặt link "Quên mật khẩu?" trong form đăng nhập.
- Cách cài bộ đếm theo email (Map + dọn định kỳ, hoặc tái dùng storage của Better Auth nếu tiện).
- Gộp before hook bằng một middleware phân nhánh hay mảng; tách file hook mới hay không.
