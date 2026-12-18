# Quy ước Git: đặt tên branch và viết commit

Áp dụng cho mọi thay đổi trong repo (`web/`, `backend/`, `deploy/`, `docs/`, `.github/`), dù do người hay
AI agent viết. Commit theo đặc tả [Conventional Commits 1.0.0](https://www.conventionalcommits.org/vi/v1.0.0/).

## 1. Branch

### Định dạng

```
<type>/<mã-task>-<mô-tả-ngắn>
<type>/<mô-tả-ngắn>          # khi không có mã task
```

- `<type>`: cùng danh sách type của commit ở [mục 2.2](#22-type) (`feat`, `fix`, `docs`, `refactor`, …).
- `<mã-task>`: mã trong `docs/tasks/` viết thường, ví dụ `auth-33`.
- `<mô-tả-ngắn>`: 2–5 từ, kebab-case.
- Chỉ dùng chữ thường `a-z`, số `0-9`, dấu `-` và một dấu `/` sau type. Không dấu tiếng Việt, không khoảng
  trắng, không `_`, không chữ hoa. Tổng độ dài nên dưới 50 ký tự.

### Ví dụ

| Đúng | Sai | Lý do sai |
| --- | --- | --- |
| `feat/auth-33-lien-ket-google` | `feature/AUTH-33` | type không có trong danh sách, chữ hoa |
| `fix/auth-19-reload-phien` | `fix/sửa lỗi phiên` | có dấu và khoảng trắng |
| `docs/quy-uoc-git` | `hoang/docs` | thiếu type, dùng tên người |
| `ci/cache-pnpm` | `ci_cache_pnpm` | dùng `_`, thiếu `/` |
| `chore/deps-biome-2` | `update` | thiếu type, không rõ nội dung |

### Ngoại lệ

| Branch | Ai tạo | Ghi chú |
| --- | --- | --- |
| `main` | — | Nhánh chính, được bảo vệ. Không commit trực tiếp, chỉ merge qua pull request. Push lên `main` sẽ deploy. |
| `renovate/*` | Renovate | Tên do bot đặt; commit của bot vẫn theo Conventional Commits (xem `.github/renovate.json`). |

### AI agent (Claude Code, …)

Quy ước áp dụng cho AI agent **giống hệt** người, không có ngoại lệ:

- Không dùng tên branch tự sinh như `claude/charming-cannon-xlq4z3`. Claude Code trên web tạo sẵn branch
  `claude/*` khi mở phiên; agent phải tạo branch đúng định dạng ở trên trước khi commit đầu tiên
  (`git switch -c feat/auth-34-passkey`), chỉ push và mở PR từ branch đó.
- Lỡ commit trên branch `claude/*` thì đổi tên trước khi push: `git branch -m feat/auth-34-passkey`.
- Commit, footer và tiêu đề PR theo [mục 2](#2-commit-conventional-commits-100) và [mục 3](#3-pull-request).

### Vòng đời

1. Tạo branch từ `main` mới nhất: `git switch main && git pull && git switch -c feat/auth-34-passkey`.
2. Một branch = một mục đích (một task, hoặc một nhóm task nhỏ liên quan). Không trộn sửa lỗi không liên quan.
3. Mở pull request vào `main`. Tiêu đề PR viết như dòng header của commit (xem [mục 3](#3-pull-request)).
4. Merge xong thì xóa branch.

## 2. Commit (Conventional Commits 1.0.0)

### 2.1 Cấu trúc

```
<type>[(scope)][!]: <mô tả>

[body]

[footer(s)]
```

- **Header** (dòng đầu) là bắt buộc; body và footer là tuỳ chọn.
- Sau `:` có đúng **một dấu cách**.
- Header, body, footer cách nhau bằng **một dòng trống**.

### 2.2 Type

`feat` và `fix` là hai type do đặc tả quy định; các type còn lại theo
[`@commitlint/config-conventional`](https://github.com/conventional-changelog/commitlint/tree/master/%40commitlint/config-conventional).
Luôn viết chữ thường.

| Type | Dùng khi | SemVer |
| --- | --- | --- |
| `feat` | Thêm tính năng mới cho người dùng (màn hình, API, email, …) | MINOR |
| `fix` | Sửa lỗi | PATCH |
| `docs` | Chỉ thay đổi tài liệu (`docs/`, README, comment tài liệu) | — |
| `style` | Định dạng code, không đổi logic (Biome format, dấu chấm phẩy, …) | — |
| `refactor` | Đổi cấu trúc code, không thêm tính năng, không sửa lỗi (vd. đưa code lặp vào `shared/`) | — |
| `perf` | Cải thiện hiệu năng | PATCH |
| `test` | Thêm/sửa test, không đổi code chạy thật | — |
| `build` | Hệ thống build, dependency, Dockerfile, `package.json`, `pnpm-lock.yaml` | — |
| `ci` | Cấu hình CI/CD (`.github/workflows`, `.github/actions`) | — |
| `chore` | Việc vặt khác không đụng code chạy thật (cấu hình editor, `.claude/`, dọn dẹp) | — |
| `revert` | Hoàn tác commit trước đó | tuỳ commit gốc |

Thay đổi phá vỡ tương thích (breaking change, xem [mục 2.6](#26-breaking-change)) luôn là **MAJOR**, với bất kỳ type nào.

### 2.3 Scope

Scope là tuỳ chọn, đặt trong ngoặc ngay sau type, chữ thường, kebab-case. Chọn scope hẹp nhất mà vẫn đúng.
Danh sách dùng trong repo:

| Scope | Phạm vi |
| --- | --- |
| `web` | Frontend `web/` (khi không thuộc tính năng cụ thể nào bên dưới) |
| `backend` | Backend `backend/` (khi không thuộc tính năng cụ thể nào bên dưới) |
| `auth` | Xác thực: đăng ký, đăng nhập, phiên, Google, passkey, quên mật khẩu (cả FE lẫn BE) |
| `email` | Mẫu email, mailer |
| `ui` | Component dùng chung `web/src/shared/ui`, design token |
| `db` | Schema, migration `backend/src/db` |
| `deploy` | `deploy/` (Docker Compose, Caddy, script VPS) |
| `deps` | Cập nhật dependency (thường đi với `build` hoặc `chore`) |
| `tasks` | `docs/tasks/` (đánh dấu task xong, đổi phạm vi) |
| `exam` | Đề thi: CMS soạn đề, blueprint, validator, kịch bản audio (cả FE lẫn BE) |
| `exam-room` | Phòng thi cho học viên: kho đề, lượt làm, chấm điểm, kết quả, lịch sử (cả FE lẫn BE) |

Thêm scope mới cho tính năng mới (vd. `exam`, `scoring`) thì bổ sung vào bảng này trong cùng PR.
Không dùng mã task làm scope; mã task đặt ở footer `Refs:`.

### 2.4 Mô tả (description)

- Viết bằng **tiếng Việt** (giống lịch sử commit hiện có) hoặc tiếng Anh, nhưng thống nhất trong một PR.
- Câu mệnh lệnh, nói commit **làm gì**: "thêm khối phiên đăng nhập", không phải "đã thêm…" hay "thêm vào rồi".
- Bắt đầu bằng chữ thường (trừ tên riêng như Google, Better Auth), **không** dấu chấm ở cuối.
- Cả header không quá **72 ký tự**.

### 2.5 Body và footer

- **Body**: giải thích **vì sao** và những gì người review cần biết; xuống dòng ở khoảng 100 ký tự.
- **Footer**: theo định dạng git trailer `Token: giá trị` hoặc `Token #giá-trị`. Token viết `-` thay cho
  khoảng trắng (vd. `Reviewed-by`), riêng `BREAKING CHANGE` được phép có khoảng trắng.
- Footer dùng trong repo:

| Footer | Ý nghĩa |
| --- | --- |
| `Refs: AUTH-33` | Mã task trong `docs/tasks/` (nhiều mã: `Refs: AUTH-06, AUTH-19`) |
| `Closes #16` | Đóng issue trên GitHub |
| `BREAKING CHANGE: <mô tả>` | Thay đổi phá vỡ tương thích |
| `Co-Authored-By: Tên <email>` | Đồng tác giả (kể cả AI agent) |

### 2.6 Breaking change

Thay đổi khiến client hoặc dữ liệu cũ không dùng được nữa (đổi/xoá endpoint, đổi kiểu dữ liệu trả về,
migration không tương thích ngược, đổi biến môi trường bắt buộc, …). Đánh dấu bằng **một hoặc cả hai** cách:

- thêm `!` ngay trước `:` ở header: `feat(auth)!: bỏ GET /verify-email`;
- thêm footer `BREAKING CHANGE: <mô tả>` (viết **HOA** đúng như vậy; `BREAKING-CHANGE` tương đương).

### 2.7 Revert

```
revert: feat(auth): thêm đăng nhập bằng passkey

Refs: 676104e
```

Header lặp lại header của commit bị hoàn tác; footer `Refs:` ghi SHA của commit đó.

### 2.8 Ví dụ

```
feat(auth): thêm khối tài khoản liên kết trong trang Bảo mật

Refs: AUTH-33
```

```
fix(auth): chặn liên kết Google bằng idToken

Better Auth cho phép /link-social nhận idToken trực tiếp, bỏ qua bước xác nhận
qua Google. Chỉ cho phép luồng redirect.

Refs: AUTH-33
```

```
refactor(web): đưa useOneTimeSearchParams vào shared/lib
```

```
feat(backend)!: yêu cầu phiên fresh cho /unlink-account

BREAKING CHANGE: client phải đăng nhập lại nếu phiên cũ hơn 10 phút trước khi hủy liên kết.
Refs: AUTH-06
```

```
docs(tasks): đánh dấu AUTH-33 xong
```

```
build(deps): cập nhật @biomejs/biome lên 2.3.0
```

```
ci: cache pnpm store giữa các job
```

### 2.9 Đổi từ cách viết cũ

Lịch sử trước đây dùng tiền tố tự đặt (`Web:`, `Auth:`, `Docs:`, `Mailer:`, …). Từ nay viết theo bảng sau;
**không** sửa lại các commit cũ đã nằm trên `main`.

| Cũ | Mới |
| --- | --- |
| `Web: khối Phiên đăng nhập trong trang Bảo mật (AUTH-19)` | `feat(auth): thêm khối phiên đăng nhập trong trang Bảo mật` + `Refs: AUTH-19` |
| `Web: useInFlightGuard dùng chung chặn gửi hai lần` | `refactor(web): đưa useInFlightGuard vào shared/lib` |
| `Docs: AUTH-33 xong` | `docs(tasks): đánh dấu AUTH-33 xong` |
| `Docs: thiết kế AUTH-33 (liên kết/hủy liên kết Google)` | `docs(auth): thiết kế liên kết/hủy liên kết Google` + `Refs: AUTH-33` |
| `Auth: sửa theo review AUTH-33 — …` | `fix(auth): …` (mỗi lỗi một commit nếu tách được) + `Refs: AUTH-33` |

### 2.10 Nguyên tắc chung

- Một commit = một thay đổi logic. Commit có cả `feat` lẫn `fix` thì tách ra; nếu không tách được, chọn type
  quan trọng hơn và ghi phần còn lại trong body.
- Mỗi commit trên `main` phải build và test được.
- Không commit file bí mật (`.env`, khoá, token).
- Commit merge do GitHub tự tạo (`Merge pull request #… from …`) và commit tạo bằng `git revert` mặc định
  được miễn quy ước này; với `git revert` nên sửa lại header theo [mục 2.7](#27-revert).

## 3. Pull request

- **Tiêu đề PR** viết đúng như header commit: `feat(auth): liên kết và hủy liên kết Google`. Khi squash merge,
  tiêu đề này trở thành commit trên `main`.
- PR có breaking change thì tiêu đề cũng có `!`.
- Mô tả PR liệt kê mã task (`Refs: AUTH-33`) và cập nhật checkbox trong `docs/tasks/` kèm link PR.

## 4. Checklist trước khi push

- [ ] Tên branch đúng `<type>/<mã-task>-<mô-tả>` (chữ thường, không dấu, kebab-case), trừ ngoại lệ ở mục 1.
- [ ] Mọi commit có header `<type>[(scope)][!]: <mô tả>`, type nằm trong bảng mục 2.2, header ≤ 72 ký tự.
- [ ] Breaking change có `!` và/hoặc footer `BREAKING CHANGE:`.
- [ ] Mã task nằm ở footer `Refs:`, không nằm trong scope.
- [ ] Tiêu đề PR theo cùng định dạng.

Kiểm tra nhanh header các commit chưa lên `main`:

```bash
git log --format=%s origin/main..HEAD \
  | grep -vE '^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: .+' \
  || echo "OK: mọi commit đúng Conventional Commits"
```
