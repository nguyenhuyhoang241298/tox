# Tổng quan kiến trúc

> Trạng thái: mô tả code hiện có trong repo, cập nhật khi cấu trúc thay đổi.

TOX là một monorepo gồm hai phần độc lập:

```
vietlearn/      # repo (dự kiến đổi tên thành tox)
├── web/       # Frontend: React + TypeScript + Vite
├── backend/   # Backend: Express + TypeScript
└── docs/      # Tài liệu
```

Web gọi backend qua HTTP (REST API, tiền tố `/api/v1`). Khi chạy local, web ở `http://localhost:5173`, backend ở `http://localhost:8080`; web đọc địa chỉ backend từ `VITE_API_URL`, backend cho phép CORS theo `CORS_ORIGIN`.

Node 24 LTS và pnpm, phiên bản ghi trong `.tool-versions` ở gốc repo. CI ở `.github/workflows/ci.yml` chạy cho cả hai phần.

## Web (`web/`)

**Công nghệ:** React 19, TypeScript, Vite, React Router, TanStack Query (dữ liệu từ server), Zustand (state phía client), Zod, Tailwind CSS v4, shadcn/ui. Kiểm thử bằng Vitest + Testing Library, lint bằng oxlint, format bằng Prettier.

**Kiến trúc:** [Feature-Sliced Design (FSD)](https://feature-sliced.design/). Code được chia theo layer, layer trên chỉ được import từ layer dưới:

```
web/src/
├── app/       # Khởi tạo ứng dụng: provider, router, style toàn cục
├── pages/     # Mỗi trang là một slice: landing (trang giới thiệu cho khách), home (trang chủ học viên),
│   │          # coming-soon (trang chờ cho tính năng chưa làm), register (đăng ký), verify-email (xác minh email), settings-ai (Cài đặt › Trợ lý AI), admin-exams (Quản trị › Đề thi, chỉ editor/reviewer/admin qua `RequireRole`), admin-exam-editor (trình sửa một đề: tổng quan 7 Part, báo cáo kiểm tra, chuyển trạng thái, form nhóm Part 5–7), dev-ui (kitchen sink, chỉ khi dev)
│   └── landing/
│       ├── ui/      # Component của trang
│       ├── config/  # Nội dung tĩnh (tính năng, bảng giá, hỏi đáp)
│       └── index.ts # Public API của slice
├── features/  # Tính năng của người dùng: sign-up (form đăng ký), verify-email (xác minh email, nhập lại mật khẩu), ai-chat (bong bóng chat với trợ lý AI và công tắc bật/tắt trong Cài đặt)
├── entities/  # Thực thể nghiệp vụ dùng chung (session = trạng thái đăng nhập và vai trò `user.role`, lấy từ Better Auth qua useSession(), `useSessionExpiry` làm mới phiên khi API trả 401; exam = kiểu, blueprint 7 Part rút gọn, query/mutation và API client của đề thi `/api/v1/admin/exams`)
└── shared/    # Code dùng chung, không phụ thuộc nghiệp vụ
    ├── ui/      # Component dùng chung theo design system (button, card, input, badge, progress-bar, answer-option, reading-passage)
    ├── api/     # Cấu hình TanStack Query, `authClient` (Better Auth client gọi /api/v1/auth), `anthropic-client` (SDK Anthropic gọi proxy /api/v1/ai), `apiRequest` (gọi API `/api/v1/*` kèm cookie, đọc `ServiceResponse`, lỗi thành `ApiError`)
    ├── config/  # Biến môi trường, danh sách route (ROUTES), cấu hình test
    └── lib/     # Tiện ích (ví dụ hàm cn)
```

Route `/` hiển thị `landing` khi chưa đăng nhập và `home` khi đã đăng nhập (`app/root-page.tsx`). Các route của tính năng chưa làm (`/login`, `/tests`, …) tạm hiển thị `coming-soon`; khai báo trong `app/router.tsx`, thay bằng trang thật khi làm xong.

Layer `widgets/` của FSD sẽ được thêm khi cần. Mỗi slice chỉ xuất ra ngoài qua `index.ts`. Quy tắc FSD được kiểm tra bằng Steiger (`pnpm arch`).

## Backend (`backend/`)

**Công nghệ:** Express 5, TypeScript, Zod (validate), zod-to-openapi + Swagger UI (tài liệu API), Pino (log), Helmet, express-rate-limit. Kiểm thử bằng Vitest + Supertest, lint và format bằng Biome.

**Kiến trúc:** chia theo module tính năng, mỗi module có các lớp Router → Controller → Service → Repository:

```
backend/src/
├── index.ts        # Điểm khởi động server
├── server.ts       # Tạo app Express, gắn middleware và route
├── api/            # Các module tính năng
│   ├── auth/         # Better Auth: /api/v1/auth/* (auth.ts, password.ts, hooks.ts, clientIp.ts, plugin verify-email, test); roles.ts = vai trò student/editor/reviewer/admin (user.role)
│   ├── ai/           # Chat AI: POST /api/v1/ai/v1/messages (aiChatService, aiChatModel, aiChatRateLimiter, aiChatController, aiRouter, systemPrompt)
│   ├── exams/        # CMS đề thi: /api/v1/admin/exams (editor/reviewer/admin); blueprint 7 Part, examContentModel (Zod nội dung từng Part), validation/ (kiểm tra đề 200 câu), examRepository/Service/Controller/Router; bảng exam, question_group, exam_item, question
│   ├── healthCheck/  # GET /api/v1/health-check
│   └── users/        # /api/v1/users
│       ├── userRouter.ts      # Khai báo route + tài liệu OpenAPI
│       ├── userController.ts  # Nhận request, trả response
│       ├── userService.ts     # Logic nghiệp vụ
│       ├── userRepository.ts  # Truy cập dữ liệu (hiện là dữ liệu mẫu trong bộ nhớ)
│       └── userModel.ts       # Schema Zod và kiểu dữ liệu
├── api-docs/       # Sinh tài liệu OpenAPI, phục vụ Swagger UI
├── cli/            # Lệnh quản trị chạy tay, ví dụ setUserRole.ts (cấp vai trò; trong image: node dist/cli/setUserRole.js)
├── db/             # Drizzle: kết nối PostgreSQL (index.ts) và schema (schema/)
└── common/
    ├── mailer/     # interface Mailer + ConsoleMailer (dev/test)
    ├── middleware/ # errorHandler, rateLimiter, requestLogger, requireSession/requireFreshSession/requireRole
    ├── models/     # ServiceResponse: định dạng response thống nhất
    └── utils/      # envConfig, validate request, helper HTTP
```

Thứ tự middleware trong `server.ts`: JSON/urlencoded parser → CORS → Helmet → rate limiter → request logger → route `/api/v1` → Swagger UI (`/`, `/swagger.json`) → error handler.

Rate limit tính theo IP: mặc định 300 request mỗi 60 giây (`COMMON_RATE_LIMIT_MAX_REQUESTS`, `COMMON_RATE_LIMIT_WINDOW_MS`). `TRUST_PROXY` là số reverse proxy đứng trước backend (0 khi chạy local), để IP lấy từ `X-Forwarded-For` không bị giả.

Backend kết nối PostgreSQL qua Drizzle ORM (`pg` pool, biến `DATABASE_URL`), kiểm tra kết nối khi khởi động và đóng pool khi tắt. Migration do `drizzle-kit` sinh vào `backend/drizzle/`, chạy bằng user `tox_owner` (`MIGRATION_DATABASE_URL`); backend chạy bằng `tox_app` chỉ có quyền đọc/ghi. Ở local, `pnpm dev` tự mở SSH tunnel tới DB trên VPS (xem `backend/README.md`). Bảng hiện có: bảng của Better Auth (`user` có cột `role`) và bảng đề thi (`exam`, `question_group`, `exam_item`, `question`); `userRepository` mẫu vẫn dùng dữ liệu trong bộ nhớ.
