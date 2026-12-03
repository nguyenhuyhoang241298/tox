# syntax=docker/dockerfile:1
# Image backend TOX. Mọi stage dùng cùng một base (alpine/musl) để dependency native
# (@node-rs/argon2) cài ở stage deps chạy được ở stage cuối.

FROM node:24.11.1-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# pnpm theo trường packageManager trong package.json
RUN corepack enable
WORKDIR /app
# .pnpmfile.cjs phải có trước khi cài: pnpm so checksum của nó với pnpm-lock.yaml
COPY package.json pnpm-lock.yaml .pnpmfile.cjs ./

# Chỉ dependency production
FROM base AS prod-deps
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --ignore-scripts

# Cài đủ dependency rồi build
FROM base AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm run build

# Image chạy: chỉ node_modules production, dist và migration
FROM node:24.11.1-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app
# File thuộc root, chỉ đọc với user node
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY drizzle ./drizzle
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/api/v1/health-check || exit 1
# Chạy migration: node dist/db/migrate.js (đọc MIGRATION_DATABASE_URL)
CMD ["node", "dist/index.js"]
