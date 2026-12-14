import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Spec chủ đích đặt các luồng xác thực trong features/ để tái sử dụng sau này
    // (đăng nhập, đặt lại mật khẩu), dù hiện mỗi luồng chỉ có một trang dùng.
    // change-password, sessions, linked-accounts, passkeys, passkey-sign-in: các khối của Cài đặt › Bảo mật, mỗi khối một feature.
    files: [
      './src/features/sign-in/**',
      './src/features/sign-up/**',
      './src/features/forgot-password/**',
      './src/features/reset-password/**',
      './src/features/verify-email/**',
      './src/features/change-password/**',
      './src/features/sessions/**',
      './src/features/linked-accounts/**',
      './src/features/passkeys/**',
      './src/features/passkey-sign-in/**',
    ],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
  {
    // entities/exam: dùng chung cho trang danh sách đề, trình sửa đề và các feature soạn đề (EXAM-05…08)
    files: ['./src/entities/exam/**'],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
])
