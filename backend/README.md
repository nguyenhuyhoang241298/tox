# backend

Backend của TOX: Express 5 + TypeScript, Zod, OpenAPI (Swagger UI), Pino. Kiểm thử bằng Vitest + Supertest, lint và format bằng Biome.

Dựng từ boilerplate [edwinhern/express-typescript](https://github.com/edwinhern/express-typescript) (giấy phép MIT, xem `LICENSE`).

## Chạy

Cần Node 24 LTS và pnpm (phiên bản ghi trong `.tool-versions` ở gốc repo).

```bash
pnpm install
cp .env.template .env   # điền mật khẩu DB, xem mục "Database" bên dưới
pnpm dev                # tự mở SSH tunnel tới DB rồi chạy backend
```

`pnpm dev` mở SSH tunnel (nếu `DB_SSH_HOST` có giá trị), chờ cổng DB sẵn sàng rồi chạy backend ở chế độ watch; `Ctrl+C` tắt cả hai. `pnpm start:dev` chỉ chạy backend, không mở tunnel.

Mặc định backend chạy ở `http://localhost:8080` và cho phép CORS từ web ở `http://localhost:5173`.

- API: `http://localhost:8080/api/v1/...` (ví dụ `GET /api/v1/health-check`, `GET /api/v1/users`)
- Swagger UI: `http://localhost:8080/`, OpenAPI JSON: `http://localhost:8080/swagger.json`

Scripts: `dev`, `start:dev`, `build`, `start:prod`, `check` (Biome, tự sửa), `test`, `test:cov`, `db:generate`, `db:migrate`, `db:studio`, `e2e:seed`.

## Database

PostgreSQL + Drizzle ORM. Hai cách chạy ở local:

- **Postgres local (mặc định của `.env.template`)**: `docker compose -f compose.dev.yaml up -d` chạy `postgres:16` ở `127.0.0.1:5432` (user/mật khẩu/DB `tox`, dữ liệu ở volume có tên), rồi `pnpm db:migrate`. `DATABASE_URL="postgresql://tox:tox@127.0.0.1:5432/tox"`, để trống `MIGRATION_DATABASE_URL` và `DB_SSH_HOST`.
- **DB trên VPS**: chỉ nghe ở `127.0.0.1:5432` của VPS; máy local đi qua SSH tunnel `127.0.0.1:5433 → VPS 127.0.0.1:5432`. Cách cài DB trên VPS xem doc "Cài PostgreSQL trên VPS cho TOX". Cấu hình như dưới đây.

E2E của web (`web/e2e`, Playwright) cần Postgres local: `pnpm db:migrate && E2E_SEED=1 pnpm e2e:seed` (tạo lại user `e2e@tox.test` đã xác minh, mật khẩu `E2E_PASSWORD`, mặc định `mat khau e2e rat dai 2026`; chạy nhiều lần được; seed từ chối chạy khi thiếu `E2E_SEED=1` hoặc `NODE_ENV` là production/để trống, vì user này có mật khẩu công khai trong repo và không thể nhận ra DB trên VPS qua host — tunnel cũng là `127.0.0.1`), rồi `cd ../web && pnpm e2e`. Playwright tự chạy backend (NODE_ENV=development) và bản build của web.

Cấu hình một lần trên máy local khi dùng DB trên VPS:

1. Thêm host vào `~/.ssh/config` (Windows: `C:\Users\<tên>\.ssh\config`):

   ```
   Host tox-vps
     HostName <IP_VPS>
     User <user>
     LocalForward 5433 127.0.0.1:5432
     ServerAliveInterval 30
     ServerAliveCountMax 3
     ExitOnForwardFailure yes
   ```

2. Trong `backend/.env` (không commit), điền mật khẩu lấy trên VPS:
   - `DATABASE_URL`: user `tox_app`, mật khẩu ở `/srv/tox/secrets/tox_app_password.txt`. Backend dùng user này.
   - `MIGRATION_DATABASE_URL`: user `tox_owner`, mật khẩu ở `/srv/tox/secrets/tox_owner_password.txt`. Chỉ `db:migrate` dùng.
   - `DB_SSH_HOST="tox-vps"`. Để trống nếu dùng Postgres chạy ngay trên máy.

Khi khởi động, backend chạy `SELECT 1`; không kết nối được thì in lỗi và dừng (ở chế độ watch, sửa xong lưu một file trong `src/` hoặc chạy lại `pnpm dev`).

Mã nguồn: kết nối ở `src/db/index.ts` (`db`, `pool`), schema ở `src/db/schema/`, migration sinh ra ở `drizzle/` (commit vào git). Sửa schema xong thì `pnpm db:generate`, rồi `pnpm db:migrate` (cần tunnel đang mở, ví dụ chạy `pnpm dev` ở terminal khác hoặc `ssh -N tox-vps`). Khi deploy, migration chạy tự động bằng `node dist/db/migrate.js` (`src/db/migrate.ts`, dùng migrator của drizzle-orm nên image không cần drizzle-kit), xem [deploy/README.md](../deploy/README.md).

## Xác thực (Better Auth)

Đăng ký email + mật khẩu và xác minh email chạy dưới `/api/v1/auth/*` (Better Auth 1.7.29). Thiết kế xem [docs/architecture/auth.md](../docs/architecture/auth.md).

1. Tạo khóa bí mật và điền vào `backend/.env`: `openssl rand -base64 32` → `BETTER_AUTH_SECRET`. Placeholder trong `.env.template` cố ý không hợp lệ, backend không chạy cho tới khi thay.
2. Đặt `BETTER_AUTH_URL` là URL công khai của backend (local: `http://localhost:8080`). Link xác minh trỏ về web theo `CORS_ORIGIN`.
3. Chạy migration tạo bảng xác thực: `pnpm db:migrate` (cần SSH tunnel đang mở).
4. Email ở dev: chạy Mailpit bằng `docker compose -f compose.dev.yaml up -d` và đặt `SMTP_URL="smtp://localhost:1025"` trong `.env`, thư hiện ở http://localhost:8025. Không đặt `SMTP_URL` thì `ConsoleMailer` in thư ra log backend (copy link `…/verify-email#token=…` từ log). Mở link rồi nhập lại mật khẩu. Production gửi qua Resend, bắt buộc `RESEND_API_KEY` và `MAIL_FROM`.
5. Sửa giao diện thư: template ở `src/emails/*.tsx` (React Email), màu theo token sáng trong `docs/design/DESIGN.md`.

## Trợ lý AI

Chat với Claude qua `@anthropic-ai/sdk` (module `src/api/ai`). Biến môi trường:

| Biến | Bắt buộc | Mặc định |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Bắt buộc khi `NODE_ENV=production` | Không có thì endpoint chat trả 503 (dev/test vẫn chạy) |
| `AI_CHAT_MODEL` | Không | `claude-haiku-5-5` |
| `AI_CHAT_RATE_LIMIT_PER_10_MIN` | Không | `30` (tin nhắn mỗi người dùng trong 10 phút) |
| `AI_CHAT_DAILY_LIMIT` | Không | `200` (tin nhắn mỗi người dùng trong 24 giờ) |

Test không gọi API thật: gán `aiClient.current = fakeAnthropic().client` (`src/test/fakeAnthropic.ts`).

## Cấu trúc

Chia theo module nghiệp vụ trong `src/api/`, mỗi module gồm Router → Controller → Service → Repository. Chi tiết xem [docs/architecture/overview.md](../docs/architecture/overview.md) và [docs/architecture/v1.md](../docs/architecture/v1.md).
