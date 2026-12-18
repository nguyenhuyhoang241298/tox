import {
  createBrowserRouter,
  Navigate,
  Outlet,
  type RouteObject,
} from 'react-router'
import { CONTENT_ROLES } from '@/entities/session'
import { AdminExamEditorPage } from '@/pages/admin-exam-editor'
import { AdminExamsPage } from '@/pages/admin-exams'
import { AttemptResultPage } from '@/pages/attempt-result'
import { AttemptReviewPage } from '@/pages/attempt-review'
import { ComingSoonPage } from '@/pages/coming-soon'
import { ExamIntroPage } from '@/pages/exam-intro'
import { ExamRoomPage } from '@/pages/exam-room'
import { ForgotPasswordPage } from '@/pages/forgot-password'
import { HistoryPage } from '@/pages/history'
import { LoginPage } from '@/pages/login'
import { RegisterPage } from '@/pages/register'
import { ResetPasswordPage } from '@/pages/reset-password'
import { SETTINGS_SECTIONS, SettingsLayout } from '@/pages/settings'
import { AiSettingsPage } from '@/pages/settings-ai'
import { SecuritySettingsPage } from '@/pages/settings-security'
import { TestsPage } from '@/pages/tests'
import { VerifyEmailPage } from '@/pages/verify-email'
import { ROUTES } from '@/shared/config'
import { AppLayout } from './app-layout'
import { GuestOnly } from './guest-only'
import { RequireAuth } from './require-auth'
import { RequireRole } from './require-role'
import { RootPage } from './root-page'

/**
 * Features that are not built yet. Each path renders the coming-soon page; replace the
 * entry with the real page when it ships.
 */
const COMING_SOON: {
  path: string
  title: string
  description: string
}[] = [
  {
    path: ROUTES.practice,
    title: 'Luyện theo Part',
    description:
      'Chế độ luyện không giới hạn giờ, xem đáp án ngay sau mỗi câu, đang được xây dựng.',
  },
  {
    path: ROUTES.miniTest,
    title: 'Mini test',
    description: 'Đề rút gọn 15–30 phút cho ngày bận rộn sẽ sớm có mặt.',
  },
  {
    path: ROUTES.premium,
    title: 'TOX Premium',
    description:
      'Gói Premium với toàn bộ kho đề, phân tích sâu và AI Tutor đang được chuẩn bị. Giá sẽ được công bố khi ra mắt.',
  },
  {
    path: ROUTES.contact,
    title: 'Liên hệ',
    description: 'Kênh liên hệ với đội ngũ TOX sẽ sớm được cập nhật.',
  },
  {
    path: ROUTES.terms,
    title: 'Điều khoản sử dụng',
    description: 'Điều khoản sử dụng đang được soạn thảo.',
  },
  {
    path: ROUTES.privacy,
    title: 'Chính sách quyền riêng tư',
    description:
      'Chính sách quyền riêng tư theo Nghị định 13/2023/NĐ-CP đang được soạn thảo.',
  },
]

export const routes: RouteObject[] = [
  {
    // Khung có sidebar khi đã đăng nhập; khách thấy trang trơn (landing, trang "sắp ra mắt")
    element: <AppLayout />,
    children: [
      { path: ROUTES.home, element: <RootPage /> },
      ...COMING_SOON.map(({ path, ...props }) => ({
        path,
        element: <ComingSoonPage {...props} />,
      })),
      {
        // Kho đề và trang giới thiệu đề (ROOM-05): API cần đăng nhập, khách đi qua /login rồi quay lại
        path: ROUTES.tests,
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <TestsPage /> },
          { path: ':examId', element: <ExamIntroPage /> },
        ],
      },
      {
        // Kết quả, xem lại, lịch sử (ROOM-07): đường dẫn đầy đủ, không lồng dưới /attempts/:attemptId để khỏi
        // tranh với phòng thi (nằm ngoài khung app)
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          { path: ROUTES.history, element: <HistoryPage /> },
          {
            path: `${ROUTES.attempts}/:attemptId/result`,
            element: <AttemptResultPage />,
          },
          {
            path: `${ROUTES.attempts}/:attemptId/review`,
            element: <AttemptReviewPage />,
          },
        ],
      },
      {
        // Mục mới: thêm vào SETTINGS_SECTIONS (src/pages/settings/config/sections.ts) và một route con ở đây
        path: ROUTES.settings,
        element: (
          <RequireAuth>
            <SettingsLayout />
          </RequireAuth>
        ),
        children: [
          {
            index: true,
            element: <Navigate to={SETTINGS_SECTIONS[0].path} replace />,
          },
          { path: 'security', element: <SecuritySettingsPage /> },
          { path: 'ai', element: <AiSettingsPage /> },
        ],
      },
      {
        // Mọi trang /admin/* nằm dưới một RequireRole (editor, reviewer, admin); API vẫn kiểm tra lại vai trò.
        // Đường dẫn /admin/... không có trang thì về danh sách đề.
        path: ROUTES.admin,
        element: (
          <RequireRole roles={CONTENT_ROLES}>
            <Outlet />
          </RequireRole>
        ),
        children: [
          { index: true, element: <Navigate to={ROUTES.adminExams} replace /> },
          { path: 'exams', element: <AdminExamsPage /> },
          { path: 'exams/:examId', element: <AdminExamEditorPage /> },
          { path: '*', element: <Navigate to={ROUTES.adminExams} replace /> },
        ],
      },
    ],
  },
  {
    // Phòng thi toàn màn hình, không thanh bên (ROOM-06). Kết quả và xem lại nằm trong khung app (ở trên).
    path: ROUTES.attempts,
    element: (
      <RequireAuth>
        <Outlet />
      </RequireAuth>
    ),
    children: [{ path: ':attemptId', element: <ExamRoomPage /> }],
  },
  {
    path: ROUTES.register,
    element: (
      <GuestOnly>
        <RegisterPage />
      </GuestOnly>
    ),
  },
  {
    path: ROUTES.login,
    element: (
      <GuestOnly>
        <LoginPage />
      </GuestOnly>
    ),
  },
  {
    path: ROUTES.forgotPassword,
    element: (
      <GuestOnly>
        <ForgotPasswordPage />
      </GuestOnly>
    ),
  },
  // Không bọc GuestOnly: người đang đăng nhập vẫn mở được link trong email
  { path: ROUTES.resetPassword, element: <ResetPasswordPage /> },
  { path: ROUTES.verifyEmail, element: <VerifyEmailPage /> },
]

if (import.meta.env.DEV) {
  routes.push({
    path: '/dev/ui',
    lazy: async () => {
      const { DevUiPage } = await import('@/pages/dev-ui')
      return { Component: DevUiPage }
    },
  })
}

export const router = createBrowserRouter(routes)
