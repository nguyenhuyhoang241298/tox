import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pino } from "pino";
import { aiRouter } from "@/api/ai/aiRouter";
import { attemptRouter } from "@/api/attempts/attemptRouter";
import { auth } from "@/api/auth/auth";
import { clientIp } from "@/api/auth/clientIp";
import { AUTH_RESPONSE_FLOORS_MS, minResponseTime } from "@/api/auth/minResponseTime";
import { catalogRouter } from "@/api/catalog/catalogRouter";
import { examRouter } from "@/api/exams/examRouter";
import { healthCheckRouter } from "@/api/healthCheck/healthCheckRouter";
import { userRouter } from "@/api/users/userRouter";
import { openAPIRouter } from "@/api-docs/openAPIRouter";
import errorHandler from "@/common/middleware/errorHandler";
import rateLimiter from "@/common/middleware/rateLimiter";
import requestLogger from "@/common/middleware/requestLogger";
import { env } from "@/common/utils/envConfig";

const logger = pino({ name: "server start" });
const app: Express = express();

// Số reverse proxy đứng trước app (0 khi chạy local). Không dùng `true`,
// vì khi đó client có thể giả IP qua header X-Forwarded-For để né rate limit.
app.set("trust proxy", env.TRUST_PROXY);

// Middlewares
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(helmet());
app.use(clientIp);

// Better Auth tự đọc body, nên phải mount trước express.json()
// Route auth vì vậy chạy trước requestLogger và express-rate-limit: Better Auth có rate limiter riêng (auth.ts)
// Làm tròn thời gian phản hồi của đăng ký / quên mật khẩu để không phân biệt được tài khoản có hay chưa qua độ trễ (0 khi test)
app.use(minResponseTime(env.isTest ? {} : AUTH_RESPONSE_FLOORS_MS));
app.all("/api/v1/auth/*splat", toNodeHandler(auth));

// Body chat AI có thể lớn hơn mặc định 100kb (tới ~300kB); parser này chạy trước nên parser mặc định bên dưới bỏ qua
app.use("/api/v1/ai", express.json({ limit: "400kb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(rateLimiter);

// Request logging
app.use(requestLogger);

// Routes: mọi API nằm dưới tiền tố /api/v1 (docs/architecture/v1.md)
const apiV1 = express.Router();
apiV1.use("/health-check", healthCheckRouter);
apiV1.use("/users", userRouter);
apiV1.use("/ai", aiRouter);
apiV1.use("/admin/exams", examRouter);
apiV1.use("/exams", catalogRouter);
apiV1.use("/attempts", attemptRouter);
app.use("/api/v1", apiV1);

// Swagger UI
app.use(openAPIRouter);

// Error handlers
app.use(errorHandler());

export { app, logger };
