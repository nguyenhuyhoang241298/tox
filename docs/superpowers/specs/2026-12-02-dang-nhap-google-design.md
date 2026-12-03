# Thiết kế: Đăng nhập bằng Google và liên kết tài khoản an toàn (AUTH-31, AUTH-32)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 02/12/2026 |
| Trạng thái | Đã duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 4, mục 12) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-31, AUTH-32 |

## 1. Mục đích

Thêm cách đăng nhập/đăng ký bằng Google để bớt ma sát (không phải nhớ mật khẩu 12 ký tự, không phải chờ thư xác
minh). Đồng thời chặn pre-account hijacking khi Google trùng email với một tài khoản TOX có sẵn: chỉ tự gộp theo
phương án chặt đã chốt ở AUTH-01.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- `/login` và `/register` có nút "Tiếp tục với Google" (luồng chuyển hướng, Authorization Code + PKCE của Better Auth).
- Người dùng mới: tạo tài khoản TOX từ Google (tên, email, `emailVerified = true`), đăng nhập ngay.
- Người dùng đã liên kết Google (khớp theo `sub`): đăng nhập.
- Email trùng tài khoản TOX chưa liên kết Google: chỉ **tự gộp** khi đủ cả ba:
  1. ID token có `email_verified = true`;
  2. tài khoản TOX đã xác minh email (`requireLocalEmailVerified: true`);
  3. email có đuôi `@gmail.com` hoặc ID token có `hd` (Google Workspace).
  Không đủ thì không gộp, quay về `/login` với thông báo hướng dẫn đăng nhập bằng mật khẩu.
- Lỗi từ Google hoặc từ Better Auth ở callback đều quay về `/login?error=<code>` và hiện thông điệp tiếng Việt.

**Ngoài phạm vi**

- Cấu hình Google Cloud Console (AUTH-30).
- Liên kết/hủy liên kết thủ công trong trang Bảo mật (AUTH-33). Thiết kế này chỉ bảo đảm quy tắc tự gộp không chặn
  luồng liên kết thủ công sau này.
- Bộ test bảo mật với `oauth2-mock-server` (AUTH-34). Ở đây chỉ test đơn vị cho hàm kiểm tra và test giao diện.
- Google One Tap (AUTH-50), ghi `auth_event` (AUTH-20).

**Điều không được xảy ra**

- Tài khoản Google có `email_verified = false` tạo được tài khoản TOX hoặc được gộp vào tài khoản có sẵn.
- Tự gộp vào tài khoản TOX chưa xác minh email.
- `callbackURL`/`errorCallbackURL` trỏ ra ngoài TOX (open redirect).
- Trang lỗi mặc định của Better Auth (`/api/v1/auth/error`) hiện ra cho người dùng.

## 3. Phát hiện khi đọc Better Auth 1.7.29

- `trustedProviders: ["google"]` (như phác thảo ở mục 2.3 của thiết kế gốc) làm Better Auth **bỏ qua** kiểm tra
  `email_verified` khi tự gộp (`!isTrustedProvider && !emailVerified`). Vì vậy **không** đặt `trustedProviders`.
  Khi không đặt, Better Auth tự yêu cầu `email_verified = true` cho việc gộp, và hàm kiểm tra của TOX chặn thêm.
- Better Auth không có sẵn quy tắc `@gmail.com`/`hd`. Hook `user.validateUserInfo` được gọi trước khi tạo user
  (`action: "create-user"`) và trước khi gộp (`action: "link-account"`), nhận `source.oauth.profile` là payload ID token
  của Google (có `email_verified`, `hd`). Hook lỗi thì Better Auth từ chối (fail-closed) và chuyển về `errorCallbackURL`
  với `error=<mã lỗi>`.
- Liên kết thủ công (`linkSocial`, AUTH-33) cũng gọi `validateUserInfo` với `action: "link-account"`. Phân biệt bằng
  `getOAuthState()` (từ `better-auth/api`): có `link` là liên kết thủ công, không áp quy tắc `@gmail.com`/`hd`.

## 4. Cách làm (Approaches)

| Phương án | Kết luận |
| --- | --- |
| **`user.validateUserInfo` + `accountLinking` gốc** | **Chọn.** Đọc được payload ID token, chạy đúng chỗ trước khi tạo/gộp, fail-closed, không phải sửa thư viện. |
| Before hook trên `/callback/google` | Không đọc được ID token (chưa đổi code lấy token), phải tự gọi Google lần nữa. |
| `disableImplicitLinking: true` rồi tự viết luồng gộp | Trái với điều đã chốt ở AUTH-01 (vẫn tự gộp với `@gmail.com`/`hd`), nhiều code tự viết ở chỗ dễ sai. |

## 5. Thiết kế

### 5.1 Backend

- **Biến môi trường:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (không bắt buộc). Có đủ cả hai thì bật
  `socialProviders.google`; thiếu một thì tắt Google (production cũng chạy được trước khi xong AUTH-30). Thêm vào
  `envConfig`, `.env.template`, `deploy/` (biến bí mật trên VPS).
- **Cấu hình Google:** `prompt: "select_account"`, scope mặc định `openid email profile`. Better Auth luôn lưu
  access/refresh token vào bảng `account`; bật `account.encryptOAuthTokens: true` để không lưu dạng rõ (mục 4.4 thiết
  kế gốc). Không yêu cầu CAPTCHA (Google đã chặn bot).
- **`account.accountLinking`:** `enabled: true`, `requireLocalEmailVerified: true`, `allowDifferentEmails: false`,
  không có `trustedProviders`.
- **`user.validateUserInfo`** (module riêng `backend/src/api/auth/googleLinking.ts`, hàm thuần dễ test):
  - Chỉ xét `source.method === "oauth"` và `providerId === "google"`; nguồn khác cho qua.
  - `action === "create-user"`: từ chối nếu `profile.email_verified !== true` (mã `google_email_not_verified`).
  - `action === "link-account"` và không phải liên kết thủ công (`getOAuthState()?.link` trống): từ chối nếu
    `email_verified !== true` hoặc email không đuôi `@gmail.com` mà không có `hd` (mã `account_not_linked`).
  - Liên kết thủ công: cho qua (Better Auth vẫn bắt email trùng và `email_verified` vì không có `trustedProviders`).
- **Callback/lỗi:** web gọi `signIn.social({ provider: "google", callbackURL: "<web>/", errorCallbackURL:
  "<web>/login", newUserCallbackURL: "<web>/" })`. Ở `/login` có `redirectTo` thì `callbackURL`/`newUserCallbackURL` là
  `<web><redirectTo>` (qua `safeRedirect`) và `errorCallbackURL` giữ `?redirectTo=` (bổ sung sau review cuối). Thêm `onAPIError.errorURL = <CORS_ORIGIN>/login` để cả lỗi trước
  khi có state cũng về `/login`. Better Auth chỉ nhận URL thuộc `trustedOrigins` (đã là `CORS_ORIGIN`).
- **Rate limit:** `/sign-in/social` 20 request/phút/IP; `/callback/*` giữ mặc định của Better Auth.
- **Endpoint cho web biết Google có bật không:** web cần ẩn nút khi backend tắt Google. Dùng biến build
  `VITE_GOOGLE_ENABLED` (giống `VITE_TURNSTILE_SITE_KEY`) để không thêm request; mặc định tắt.

### 5.2 Web

- `shared/ui/google-sign-in-button`: nút outline có logo Google (SVG nội tuyến, màu theo nhận diện Google được phép
  hardcode trong SVG logo; mọi màu khác dùng token), chữ "Tiếp tục với Google", pending "Đang chuyển tới Google…".
  Gọi qua `useMutation` (hook `useGoogleSignIn` trong `shared/lib` hoặc `features/sign-in-google`), `disabled` khi
  `isPending`; thành công thì trình duyệt tự chuyển trang.
- `/login` và `/register`: nút đặt trên form, ngăn cách bằng dòng "hoặc". Ẩn khi `VITE_GOOGLE_ENABLED` không bật.
- `/login` đọc `?error=` một lần, hiện `FormAlert`, rồi xóa tham số khỏi URL (`replace`). Bảng thông điệp trong
  `shared/lib` (`toGoogleErrorMessage`):

| Mã | Thông điệp |
| --- | --- |
| `account_not_linked` | Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu. |
| `google_email_not_verified` | Email Google của bạn chưa được xác minh. Hãy xác minh với Google hoặc đăng ký bằng email. |
| `access_denied` | Bạn đã hủy đăng nhập bằng Google. |
| khác | Không đăng nhập được bằng Google. Vui lòng thử lại. |

### 5.3 Kiểm thử

- Backend: test đơn vị `googleLinking.ts` (create-user có/không `email_verified`; tự gộp với gmail, `hd`, đuôi khác,
  `email_verified=false`; liên kết thủ công đuôi khác cho qua; nguồn không phải Google cho qua). Test cấu hình: không
  có biến Google thì `/sign-in/social` với `google` báo lỗi provider; có biến thì trả URL tới `accounts.google.com`
  với `code_challenge_method=S256`, scope đúng.
- Web: nút gọi `signIn.social` đúng tham số; hai `fireEvent.click` liên tiếp chỉ gửi một request; `/login?error=…`
  hiện đúng thông điệp; nút ẩn khi tắt.

## 6. Quyết định của Claude (có thể sửa)

- Không bắt CAPTCHA cho đăng nhập Google.
- Người dùng mới qua Google mà `email_verified=false` thì từ chối hẳn (không tạo tài khoản chưa xác minh).
- Bật/tắt Google bằng biến môi trường, web dùng biến build riêng.
- `prompt: "select_account"` để máy dùng chung trong lớp học không tự đăng nhập nhầm tài khoản Google.
- Tên thông điệp lỗi như bảng 5.2.

## 7. Để lại cho người làm

- Tên chính xác các tùy chọn Better Auth 1.7.29 (`onAPIError`, `encryptOAuthTokens`), đối chiếu `node_modules` khi code.
- Vị trí nút và khoảng cách theo `docs/design/DESIGN.md`.
