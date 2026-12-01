import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Spec chủ đích đặt các luồng xác thực trong features/ để tái sử dụng sau này
    // (đăng nhập, đặt lại mật khẩu), dù hiện mỗi luồng chỉ có một trang dùng.
    files: [
      './src/features/sign-in/**',
      './src/features/sign-up/**',
      './src/features/forgot-password/**',
      './src/features/reset-password/**',
      './src/features/verify-email/**',
    ],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
])
