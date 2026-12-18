// Schema Drizzle của TOX. Mỗi nhóm bảng một file trong thư mục này, rồi export lại ở đây.
// Sau khi sửa schema: `pnpm db:generate` để sinh migration, `pnpm db:migrate` để áp dụng.
export * from "./attempt";
export * from "./auth";
export * from "./exam";
