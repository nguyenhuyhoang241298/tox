# Thiết kế: Đăng nhập bằng email + mật khẩu (AUTH-15)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 01/12/2026 |
| Trạng thái | Chờ duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 3 "Đăng nhập bằng email + mật khẩu") |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-15; phần còn lại của AUTH-07 (route guard) |

## 1. Mục đích

Người dùng đăng ký và xác minh email được nhưng chưa đăng nhập lại được: `/login` vẫn là trang "coming soon", nút
đăng xuất ở home đang ẩn. Đợt này làm trang đăng nhập để khép luồng cơ bản, và là nền cho đổi mật khẩu, phiên đăng
nhập, Google, passkey.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Trang `/login`: email + mật khẩu, đăng nhập xong vào app.
- Người đúng mật khẩu nhưng chưa xác minh email được báo rõ và gửi lại được link xác minh.
- Hiện lại nút đăng xuất ở home.
- Route guard `RequireAuth` (đóng AUTH-07).
- Rate limit `/sign-in/email` theo IP.

**Ngoài phạm vi**

- Khóa tạm theo tài khoản, trễ tăng dần (AUTH-16).
- Quên mật khẩu (AUTH-17): chưa có link "Quên mật khẩu?", để TODO.
- CAPTCHA (AUTH-12), Google (AUTH-31), passkey (AUTH-43): chưa có nút.
- Ghi `auth_event` (AUTH-20).

**Điều không được xảy ra**

- Lộ email có tồn tại hay không qua thông điệp lỗi (sai email, sai mật khẩu phải giống nhau).
- `redirectTo` đưa người dùng ra ngoài TOX (open redirect).
- Tự gửi thư xác minh mỗi lần đăng nhập (spam hộp thư).

## 3. Cách làm (approaches)

| Cách | Đánh đổi | Kết quả |
| --- | --- | --- |
| **`features/sign-in/` theo khuôn `features/sign-up/`, gọi `authClient.signIn.email`** | Ít code mới, giống cấu trúc đã có; dùng endpoint Better Auth có sẵn (lỗi chung, vẫn băm khi email không tồn tại) | **Chọn** |
| Gộp form đăng ký và đăng nhập thành một component | Hai form khác nhau nhiều (tên, thanh đo độ mạnh, màn hình thành công); gộp làm rối | Bỏ |
| Tự viết endpoint đăng nhập ở backend | Lặp lại thứ Better Auth đã làm đúng | Bỏ |

Người dùng chọn cách xử lý tài khoản chưa xác minh: **báo và có nút gửi lại** (không dùng `sendOnSignIn`, không bỏ
mặc người dùng).

## 4. Thiết kế

### 4.1 Backend

- Thêm `"/sign-in/email": { window: 60, max: 20 }` vào `rateLimit.customRules` trong `api/auth/auth.ts`. Rate
  limit của Better Auth chạy trước handler nên chặn trước bước băm Argon2.
- Không đổi gì khác. Better Auth trả:
  - `401 INVALID_EMAIL_OR_PASSWORD` khi sai email hoặc mật khẩu;
  - `403 EMAIL_NOT_VERIFIED` khi đúng mật khẩu nhưng chưa xác minh (chỉ người biết mật khẩu mới thấy, nên không
    lộ thông tin với người ngoài);
  - `429` khi vượt rate limit.
- Test: sai mật khẩu và email không tồn tại trả cùng status + cùng body; chưa xác minh trả 403; đúng thì 200 có
  cookie session; request thứ 21 trong một phút trả 429.

### 4.2 Web

```
features/sign-in/
├── model/schema.ts        # zod: email (trim, hợp lệ), password (không rỗng; không kiểm độ dài, để server quyết)
├── model/errors.ts        # mã lỗi -> câu tiếng Việt
├── model/use-sign-in.ts   # useMutation gọi authClient.signIn.email, rồi refetch session
└── ui/sign-in-form.tsx
pages/login/ui/login-page.tsx   # khung giống /register
app/require-auth.tsx            # route guard
```

**Form** (dùng `FormField`, `Input`, `PasswordInput`, `Button` trong `shared/ui`, chỉ dùng semantic token):

```
        [Logo TOX]
┌──────────────────────────────┐
│ Đăng nhập                    │
│ Tiếp tục luyện TOEIC với TOX │
│                              │
│ Email                        │
│ [__________________________] │  autocomplete="username webauthn"
│ Mật khẩu                     │
│ [______________________ 👁 ] │  autocomplete="current-password"
│                              │
│ (lỗi chung hiện ở đây)       │
│ [        Đăng nhập         ] │
│                              │
│ Chưa có tài khoản? Đăng ký   │
└──────────────────────────────┘
```

**Thông điệp lỗi:**

| Server trả | Hiện |
| --- | --- |
| 401 hoặc bất kỳ lỗi nào khác | "Email hoặc mật khẩu không đúng." |
| 429 | "Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại." |
| 403 `EMAIL_NOT_VERIFIED` | Khung "Email chưa được xác minh" + nút "Gửi lại link xác minh" |
| Lỗi mạng | "Không kết nối được. Vui lòng thử lại." |

Lỗi chung hiện ở cấp form (không gắn vào ô email hay ô mật khẩu, tránh gợi ý ô nào sai), dùng `role="alert"`.

**Chưa xác minh:** dùng lại `useResendVerification` của `features/verify-email` với email vừa nhập. Gửi xong báo
"Đã gửi link mới, kiểm tra hộp thư"; 429 báo như trên. Để dùng lại, `features/verify-email` export thêm hook này
(hoặc component gửi lại sẵn có, nếu vừa khung).

**Sau khi đăng nhập:** refetch session rồi điều hướng tới `redirectTo` lấy từ query string nếu là đường dẫn nội bộ
(bắt đầu bằng `/`, không bắt đầu bằng `//` hay `/\`), nếu không thì về `/`. Hàm kiểm tra đặt ở `shared/lib`, có
unit test.

**Route:** `/login` bỏ khỏi danh sách coming-soon, bọc `GuestOnly` (đã đăng nhập thì về `/`).

**`RequireAuth`:** đang tải session thì không render gì (giống `GuestOnly`); chưa đăng nhập thì
`<Navigate to="/login?redirectTo=<path + search>" replace />`; có session thì render con. Chưa trang nào dùng; có test.

**Đăng xuất:** hiện lại nút "Đăng xuất" ở `home-page.tsx` (thay TODO), gọi `useSignOut()`; session đổi thì `/` tự
hiện landing. Sửa test `root-page.test.tsx` đang khẳng định không có nút này.

### 4.3 Tài liệu

- `docs/tasks/auth.md`: AUTH-15 `[x]`, AUTH-07 `[x]`, ghi rate limit sign-in đã có; AUTH-16 còn phần theo tài khoản.
- `docs/architecture/auth.md` mục 3.3: dòng `/sign-in/*` ghi "đã triển khai (`/sign-in/email`)".

## 5. Để lại cho người làm

- Câu mô tả dưới tiêu đề và chữ trên nút cụ thể.
- Có tách `SignInError` dùng chung với sign-up hay không.
- Cách viết test integration backend (theo khuôn test đăng ký hiện có).
