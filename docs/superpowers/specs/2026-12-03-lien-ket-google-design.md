# Thiết kế: Liên kết / hủy liên kết Google trong trang Bảo mật (AUTH-33)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 03/12/2026 |
| Trạng thái | Đã duyệt, đã triển khai |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) mục 4.3 (liên kết tài khoản), mục 2.2 (fresh session) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-33 |

## 1. Mục đích

Người dùng đăng nhập được bằng Google (AUTH-31) và được tự gộp khi email là `@gmail.com`/Workspace (AUTH-32), nhưng
chưa có chỗ xem tài khoản đã gắn Google chưa, cũng không tự liên kết được khi email có đuôi khác (thiết kế gốc chốt:
"đăng nhập TOX rồi liên kết thủ công trong trang Bảo mật"). Thêm khối "Tài khoản liên kết" vào `/settings/security`.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Khối "Tài khoản liên kết" dưới khối "Phiên đăng nhập": một dòng Google, trạng thái "Đã liên kết" / "Chưa liên kết".
  - Chưa liên kết: nút "Liên kết" → sang Google → quay về `/settings/security`, báo "Đã liên kết Google." hoặc lỗi.
  - Đã liên kết: nút "Hủy liên kết". Nếu Google là cách đăng nhập duy nhất (không có mật khẩu): không có nút, ghi
    "Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được."
- Liên kết và hủy liên kết chỉ làm được khi phiên tạo chưa quá 10 phút. Quá thì hiện "Vì an toàn, hãy đăng nhập lại"
  với nút "Đăng nhập lại": đăng xuất rồi về `/login?redirectTo=/settings/security` (phương án A).
- Thư báo cho chủ tài khoản khi liên kết thủ công thành công và khi hủy liên kết thành công.
- Google chưa bật (`VITE_GOOGLE_ENABLED` khác `true`): ẩn cả khối.

**Ngoài phạm vi**

- Xác nhận lại ngay tại chỗ bằng mật khẩu (phương án B, bỏ).
- Đặt mật khẩu lần đầu cho tài khoản chỉ có Google (AUTH-45).
- Gỡ mật khẩu (hủy tài khoản `credential`).
- Thư báo khi tự gộp lúc đăng nhập Google (AUTH-32), ghi `auth_event` (AUTH-20).
- Nhà cung cấp khác ngoài Google.

**Điều không được xảy ra**

- Phiên cũ (bị đánh cắp, máy dùng chung để quên) liên kết Google của kẻ khác hoặc gỡ Google của chủ tài khoản.
- Người dùng tự khóa mình ra ngoài (hủy cách đăng nhập cuối cùng, gỡ mật khẩu qua API).
- Hiện `error_description` tiếng Anh lấy từ URL.

## 3. Phương án đã xét

| Phương án | Đánh đổi | Kết quả |
| --- | --- | --- |
| A. Phiên quá 10 phút → đăng xuất, đăng nhập lại với `redirectTo` | Dùng lại toàn bộ luồng có sẵn, chạy cho cả người dùng mật khẩu và chỉ-Google; người dùng phải nhập lại mật khẩu + CAPTCHA | **Chọn** |
| B. Hộp thoại nhập mật khẩu để làm mới phiên tại chỗ | Không rời trang, nhưng cần endpoint cấp phiên mới; người chỉ-Google vẫn phải qua Google; gấp đôi khối lượng | Bỏ |

## 4. Backend

Dùng endpoint có sẵn của Better Auth: `GET /list-accounts`, `POST /link-social`, `GET /callback/google`,
`POST /unlink-account`. Thêm vào `hooks.ts`:

- **Fresh cho `/link-social`.** Better Auth dùng `sensitiveSessionMiddleware` (không kiểm tra tuổi phiên). Before hook
  chặn như `/unlink-account`: phiên tạo từ 10 phút trở lên → 403 `SESSION_NOT_FRESH`. Chưa đăng nhập để endpoint tự trả 401.
  Gộp thành một hàm dùng chung cho cả hai đường.
- **Không cho hủy `credential`.** Before hook `/unlink-account`: nếu `accountId` trong body là tài khoản `credential`
  của user hiện tại → 400 `CANNOT_UNLINK_PASSWORD`. Cách đăng nhập cuối cùng do Better Auth chặn
  (`FAILED_TO_UNLINK_LAST_ACCOUNT`, `allowUnlinkingAll` mặc định `false`).
- **Thư báo hủy liên kết.** After hook `/unlink-account` thành công và tài khoản bị hủy là `google` → gửi
  "Google đã được hủy liên kết" (React Email, có bản text, như `PasswordChanged`).
- **Thư báo liên kết.** Phát hiện liên kết thủ công thành công khi tài khoản `google` được tạo trong luồng có
  `getOAuthState().link` (cách `googleLinking.ts` đang nhận biết liên kết thủ công) → gửi "Google đã được liên kết".
  Chỗ gắn cụ thể (database hook `account.create.after` hay after hook của callback) để người lập kế hoạch chọn, miễn là
  không gửi khi đăng ký mới bằng Google và không gửi khi tự gộp.
- Rate limit: `/link-social` 10/phút/IP, `/unlink-account` 10/phút/IP (mặc định Better Auth 3/10 giây quá chặt cho người
  bấm thử lại sau lỗi).

Quy tắc liên kết thủ công giữ nguyên của Better Auth: Google phải báo `email_verified`, email Google trùng email TOX
(`allowDifferentEmails: false`), tài khoản Google chưa gắn với user khác.

## 5. Web

Feature mới `features/linked-accounts` (mẫu theo `features/sessions`):

- `useLinkedAccountsQuery()` (`authClient.listAccounts()`), suy ra `google` (có/không, `accountId`) và `hasPassword`
  (có tài khoản `credential`).
- `useLinkGoogle()`: `authClient.linkSocial({ provider: 'google', callbackURL: <origin>/settings/security?linked=google,
  errorCallbackURL: <origin>/settings/security })`, client tự chuyển trang. URL tuyệt đối như `useGoogleSignIn`.
- `useUnlinkGoogle()`: `authClient.unlinkAccount({ accountId })`, xong thì tải lại danh sách.
- `LinkedAccountsCard`: skeleton khi tải, lỗi tải có "Thử lại", `FormAlert` cho kết quả. Đọc `?linked=google` / `?error=`
  từ URL, hiện câu tiếng Việt rồi xóa tham số khỏi URL (như trang `/login` làm với lỗi Google).
- Gặp `SESSION_NOT_FRESH` (403 từ `/link-social` hoặc `/unlink-account`): `FormAlert` "Vì an toàn, hãy đăng nhập lại để
  tiếp tục." với nút "Đăng nhập lại" (`useSignOut` rồi điều hướng `/login?redirectTo=%2Fsettings%2Fsecurity`).
- Nút khóa khi đang gửi, nhãn "Đang chuyển tới Google…" / "Đang hủy liên kết…"; test hai `fireEvent.click` liên tiếp
  chỉ gửi một request (theo `CLAUDE.md`). Hủy liên kết không có hộp thoại xác nhận (giống thu hồi phiên; có thư báo và
  liên kết lại được).
- Câu lỗi (mã → tiếng Việt), mã lạ dùng câu chung, không hiện `error_description`:

| Mã | Câu |
| --- | --- |
| `email_does_not_match` | Email Google khác email tài khoản TOX. Hãy chọn tài khoản Google dùng cùng email. |
| `account_already_linked_to_different_user` | Tài khoản Google này đã gắn với một tài khoản TOX khác. |
| `unable_to_link_account` | Không liên kết được. Google cần xác nhận email của bạn đã được xác minh. |
| `access_denied` | Bạn đã dừng liên kết Google. |
| `FAILED_TO_UNLINK_LAST_ACCOUNT` | Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được. |
| khác | Không liên kết được Google. Vui lòng thử lại. / Không hủy liên kết được. Vui lòng thử lại. |

  Rate limit (429) dùng `RATE_LIMITED_MESSAGE` có sẵn.

## 6. Kiểm thử

- Backend (`__tests__`): `/link-social` và `/unlink-account` 403 khi phiên cũ, qua được khi phiên mới; hủy `credential`
  bị 400; hủy cách cuối cùng bị 400; thư báo khi hủy Google; thư báo liên kết thủ công gửi, đăng ký mới bằng Google
  không gửi.
- Web: trạng thái hiển thị (chưa/đã liên kết, chỉ-Google), câu lỗi theo mã, `SESSION_NOT_FRESH` hiện nút đăng nhập lại,
  bấm hai lần chỉ gửi một request, khối ẩn khi Google tắt.
- Thử với Google thật (AUTH-30 đã cấu hình): liên kết, hủy liên kết, email khác nhau.

## 7. Để lại cho người làm

- Câu chữ trong thư báo, tên template.
- Cách nhận biết liên kết thủ công khi gửi thư (mục 4), miễn đúng các điều kiện đã nêu.
- Cập nhật `docs/architecture/auth.md` mục 4.3 và `docs/tasks/auth.md` khi xong.
