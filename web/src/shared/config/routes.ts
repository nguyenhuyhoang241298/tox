/**
 * App routes. Most features are not built yet: their paths render the coming-soon page
 * (src/pages/coming-soon) until the real page replaces it in src/app/router.tsx.
 */
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  verifyEmail: '/verify-email',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  tests: '/tests',
  attempts: '/attempts',
  practice: '/practice',
  miniTest: '/mini-test',
  history: '/history',
  premium: '/premium',
  contact: '/contact',
  terms: '/terms',
  privacy: '/privacy',
  settings: '/settings',
  settingsSecurity: '/settings/security',
  admin: '/admin',
  adminExams: '/admin/exams',
} as const

/** Trình sửa một đề: `/admin/exams/:examId`. */
export const adminExamPath = (examId: string) =>
  `${ROUTES.adminExams}/${encodeURIComponent(examId)}`

/** Trang giới thiệu một đề: `/tests/:examId`. */
export const examIntroPath = (examId: string) =>
  `${ROUTES.tests}/${encodeURIComponent(examId)}`

/** Phòng thi của một lượt: `/attempts/:attemptId`. */
export const attemptPath = (attemptId: string) =>
  `${ROUTES.attempts}/${encodeURIComponent(attemptId)}`

/** Kết quả của một lượt đã nộp: `/attempts/:attemptId/result`. */
export const attemptResultPath = (attemptId: string) =>
  `${attemptPath(attemptId)}/result`

/** Xem lại đáp án và giải thích của một lượt đã nộp: `/attempts/:attemptId/review`. */
export const attemptReviewPath = (attemptId: string) =>
  `${attemptPath(attemptId)}/review`

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES]
