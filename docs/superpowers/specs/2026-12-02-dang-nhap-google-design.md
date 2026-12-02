# Thiết kế: Đăng nhập bằng Google và liên kết tài khoản an toàn (AUTH-31, AUTH-32)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 02/12/2026 |
| Trạng thái | Đã duyệt, đã triển khai |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 4 "Đăng nhập bằng Google", mục 12 câu hỏi đã chốt) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-31, AUTH-32 |

## 1. Mục đích

Người dùng đăng nhập/đăng ký TOX bằng tài khoản Google (luồng chuyển hướng Authorization Code + PKCE do Better Auth lo),
và hệ thống chỉ tự gộp vào tài khoản TOX có sẵn khi chắc chắn người đăng nhập Google là chủ hộp thư (phương án chặt đã
chốt ở AUTH-01).

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Backend bật `socialProviders.google` khi có `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`. Production **bắt buộc** có hai
  biến này (thiếu thì không khởi động, như `TURNSTILE_SECRET_KEY`). Dev/test không đặt thì không có provider Google.
- Web: nút "Tiếp tục với Google" **luôn hiện** ở `/login` và `/register` (đã chốt với người dùng 02/12/2026).
- Lỗi ở callback quay về đúng trang đã bấm nút (`/login` hoặc `/register`) kèm `?error=<mã>`; web hiện câu tiếng Việt rồi
  xóa `error` khỏi URL. Lỗi không gắn được với trang nào (thiếu `state`…) quay về `/login`.
- Đăng nhập Google từ `/login?redirectTo=/history` xong thì về `/history` (qua `safeRedirect`).
- Tự liên kết Google vào tài khoản TOX có sẵn (cùng email) **chỉ khi đủ cả ba**:
  1. Google trả `email_verified = true`;
  2. email của tài khoản TOX đã xác minh (`requireLocalEmailVerified: true`);
  3. email đuôi `@gmail.com` **hoặc** ID token có `hd` (Google Workspace).
- Google trả `email_verified = false` cho email chưa có tài khoản: **không tạo tài khoản**, báo lỗi (đã chốt với người
  dùng 02/12/2026).
- Không lưu access/refresh/id token của Google (mục 4.4).

**Ngoài phạm vi**

- Trang Bảo mật: liên kết/hủy liên kết thủ công (AUTH-33). Quy tắc số 3 ở trên **chỉ áp cho tự liên kết**; liên kết thủ
  công (callback có `link` trong state) không bị chặn, để AUTH-33 dùng được cho email đuôi khác.
- Test với `oauth2-mock-server` (AUTH-34); ở đây test bằng cách giả lập endpoint token của Google (như stub Turnstile).
- Cấu hình Google Cloud Console (AUTH-30): làm tay, ghi hướng dẫn ở `deploy/README.md`.
- Google One Tap (AUTH-50), ghi `auth_event` (AUTH-20).
- Đặt mật khẩu lần đầu cho tài khoản chỉ có Google (AUTH-45). Hiện tại "Quên mật khẩu" của Better Auth đã tạo được
  mật khẩu cho tài khoản chưa có (không làm gì thêm). Khối "Đổi mật khẩu" với tài khoản chỉ có Google sẽ báo lỗi chung;
  sửa ở AUTH-45.

**Điều không được xảy ra**

- Pre-account hijacking: kẻ xấu đăng ký trước `nannhan@gmail.com` bằng mật khẩu (chưa xác minh), nạn nhân đăng nhập Google
  và bị gộp vào tài khoản của kẻ xấu.
- Tự liên kết với email không do Google quản lý (vd. `ai@congty.vn` gắn vào tài khoản Google cá nhân không có `hd`).
- Đăng nhập Google xong bị chuyển tới trang ngoài TOX (`callbackURL`/`errorCallbackURL` lạ).
- Lớp học dùng chung IP bị chặn khi nhiều bạn cùng bấm "Tiếp tục với Google".
- Trang lỗi JSON của API hiện ra cho người dùng.

## 3. Phương án đã cân nhắc

| Phương án | Kết quả |
| --- | --- |
| A. Làm đúng mô tả task: `trustedProviders: ["google"]` | **Loại.** Đọc mã Better Auth 1.7.29 (`oauth2/link-account.mjs`): provider nằm trong `trustedProviders` thì **bỏ qua** kiểm tra `email_verified` khi tự liên kết (`!isTrustedProvider && !emailVerified`). Trái với quyết định đã chốt. |
| B. Không tin Google theo tên; quy tắc `@gmail.com`/`hd` đặt ở `user.validateUserInfo` | **Chọn.** Better Auth tự kiểm `email_verified` (provider không được tin) và `requireLocalEmailVerified`; `validateUserInfo` nhận `source.action = "link-account"` kèm profile Google (có `hd`) và chặn bằng mã lỗi riêng, fail-closed. |
| C. `disableImplicitLinking: true`, mọi liên kết làm tay | Loại: chặt hơn quyết định đã chốt, người dùng Gmail phải đăng nhập mật khẩu rồi mới liên kết được. |
| D. `mapProfileToUser` đặt `emailVerified=false` khi không phải gmail/hd | Loại: đổi luôn trạng thái xác minh của tài khoản mới tạo bằng Google, người dùng bị kẹt (trang xác minh cần mật khẩu). |

## 4. Thiết kế

### 4.1 Backend

`backend/src/api/auth/google.ts` (mới):

- `googleSocialProviders(env)`: `{ google: { clientId, clientSecret, prompt: "select_account", mapProfileToUser } }` khi
  có đủ hai biến, ngược lại `{}`. `mapProfileToUser` chuẩn hóa tên (bỏ ký tự điều khiển, cắt 100 ký tự, rỗng thì lấy
  phần trước `@` của email), vì tên được chèn vào email như tên đăng ký (`isValidName`).
- `canAutoLinkGoogle(profile)`: `email_verified === true` và (email đuôi `@gmail.com` hoặc `hd` là chuỗi khác rỗng).
- `validateGoogleUserInfo(data)` (gắn vào `user.validateUserInfo`), chỉ xét `source.method === "oauth"` và provider
  `google`:
  - `create-user` mà `email_verified !== true` → lỗi `google_email_not_verified`;
  - `link-account` mà **không** có `link` trong OAuth state (tự liên kết) và `!canAutoLinkGoogle` → lỗi
    `account_not_linked` (cùng mã Better Auth dùng khi tự chặn, web chỉ cần một câu).
  - Còn lại cho qua. Better Auth trả lỗi này thành redirect `errorCallbackURL?error=<mã>`.
- `stripGoogleTokens`: `databaseHooks.account.create.before` / `update.before` đặt `accessToken`, `refreshToken`,
  `idToken` = `null` cho provider `google`. Thêm `account.updateAccountOnSignIn: false`.

`auth.ts`:

```ts
socialProviders: googleSocialProviders(env),
account: {
  updateAccountOnSignIn: false,
  accountLinking: {
    enabled: true,
    // KHÔNG đưa "google" vào trustedProviders: provider được tin thì Better Auth bỏ qua email_verified
    requireLocalEmailVerified: true,
    allowDifferentEmails: false,
  },
},
user: { validateUserInfo: validateGoogleUserInfo },
databaseHooks: { account: { create: { before: stripGoogleTokens }, update: { before: stripGoogleTokens } } },
onAPIError: { errorURL: `${env.CORS_ORIGIN}/login` },
rateLimit.customRules["/sign-in/social"] = { window: 60, max: 30 },
```

- Rate limit: mặc định Better Auth cho mọi đường `/sign-in*` là 3 lần/10 giây/IP, quá chặt cho lớp học. Bắt đầu luồng
  Google không tạo gì ngoài state nên nới thành 30/phút/IP.
- Không CAPTCHA cho `/sign-in/social`: không có mật khẩu để dò, Google tự chống bot ở màn đăng nhập của họ.
- `callbackURL`/`errorCallbackURL` được Better Auth so với `trustedOrigins` (`CORS_ORIGIN`): URL lạ → 403
  `INVALID_CALLBACK_URL`. Web luôn gửi URL tuyệt đối cùng origin.
- Nonce: Better Auth không dùng nonce cho luồng chuyển hướng của Google (`requiresIdTokenNonce` tắt); ID token nhận trực
  tiếp từ endpoint token qua TLS, có PKCE + `state`, đúng OIDC Core 3.1.3.7. Ghi lại ở mục 4.4 thiết kế gốc.

Biến môi trường: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (bắt buộc ở production; ở dev/test phải có cả hai hoặc
không có cái nào).

### 4.2 Web

- `shared/lib/google-sign-in.ts`: `GOOGLE_ERROR_MESSAGES`/`toGoogleErrorMessage(code)` (mã → câu tiếng Việt, mã lạ →
  câu chung) và hook `useGoogleSignIn()` (`useMutation` gọi `authClient.signIn.social({ provider: "google", callbackURL,
  errorCallbackURL })`; Better Auth client tự chuyển trang).
- `shared/ui/google-sign-in-button.tsx`: nút `variant="secondary"` có logo G (ảnh tĩnh `public/brand/google-g.svg`, màu
  thương hiệu nằm ngoài `src/` nên không vi phạm token), nhãn "Tiếp tục với Google", khi đang gửi hoặc đã thành công thì
  khóa và đổi thành "Đang chuyển tới Google…"; lỗi gọi API hiện `FormAlert`.
- `shared/ui/auth-divider.tsx`: đường kẻ "hoặc" giữa nút Google và form.
- `shared/lib/use-oauth-error.ts`: đọc `?error=` từ URL một lần, trả câu báo, xóa tham số bằng `replace`.
- `/login`: callbackURL = origin + `safeRedirect(redirectTo)`, errorCallbackURL = origin + `/login` (giữ `redirectTo`).
  `/register`: callbackURL = origin + `/`, errorCallbackURL = origin + `/register`.
- Câu báo (đúng từng chữ):
  - `account_not_linked`: "Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu (hoặc dùng Quên mật khẩu)."
  - `google_email_not_verified`, `email_not_verified`: "Google chưa xác minh email này. Hãy đăng ký bằng email và mật khẩu."
  - `access_denied`: "Bạn đã hủy đăng nhập bằng Google."
  - còn lại: "Không đăng nhập được bằng Google. Vui lòng thử lại."
  - Lỗi gọi API khi bấm nút: 429 dùng `RATE_LIMITED_MESSAGE`, còn lại "Không kết nối được tới Google. Vui lòng thử lại."

## 5. Kiểm thử

Backend (Vitest + supertest + PGlite, stub `fetch` tới `https://oauth2.googleapis.com/token` trả `id_token` dựng sẵn):

- Bắt đầu luồng: trả URL `accounts.google.com` có `code_challenge_method=S256`, `state`, scope `openid email profile`;
  `callbackURL` ngoài origin → 403.
- Email mới, `email_verified=true` → tạo user đã xác minh, có session, chuyển về `callbackURL`; account không lưu token.
- Email mới, `email_verified=false` → không tạo user, chuyển về `errorCallbackURL?error=google_email_not_verified`.
- Có tài khoản `@gmail.com` đã xác minh → tự liên kết, đăng nhập được.
- Có tài khoản đã xác minh, email `@congty.vn` có `hd` → liên kết; không có `hd` → `account_not_linked`, không tạo account.
- Có tài khoản `@gmail.com` **chưa** xác minh (pre-account hijacking) → `account_not_linked`, không liên kết, mật khẩu cũ
  không bị đụng.
- Google trả `email_verified=false` cho email đã có tài khoản → `account_not_linked`.
- Đã liên kết: đăng nhập lại bằng cùng `sub` được, kể cả đuôi khác.
- `state` sai → chuyển về `/login?error=…`, không tạo session.
- `/sign-in/social` cho 30 lần/phút/IP.
- Env: production thiếu `GOOGLE_*` → lỗi; chỉ có một trong hai → lỗi.

Web (Vitest + Testing Library): nút gọi `signIn.social` đúng tham số; hai click liền nhau chỉ gửi một request; nhãn
pending; lỗi 429; `?error=` hiện đúng câu và bị xóa khỏi URL; `/login` giữ `redirectTo`.

## 6. Rủi ro còn lại

- `hd` chỉ nói tài khoản thuộc một Google Workspace, không so với đuôi email; quản trị Workspace kiểm soát mọi hộp thư
  trong domain của họ nên chấp nhận (đúng quyết định AUTH-01).
- Bộ đếm rate limit trong bộ nhớ (AUTH-52).
- Thử thật với Google cần AUTH-30; trước đó production không khởi động được nếu deploy mà thiếu `GOOGLE_*`.
