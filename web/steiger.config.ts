import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Spec chủ đích đặt các luồng xác thực trong features/ để tái sử dụng sau này
    // (đăng nhập, đặt lại mật khẩu), dù hiện mỗi luồng chỉ có một trang dùng.
    // change-password, sessions: các khối của Cài đặt › Bảo mật; khối sau (passkey) cũng là feature riêng.
    files: [
      './src/features/sign-in/**',
      './src/features/sign-up/**',
      './src/features/forgot-password/**',
      './src/features/reset-password/**',
      './src/features/verify-email/**',
      './src/features/change-password/**',
      './src/features/sessions/**',
    ],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
])
