import { changePasswordSchema } from './schema'

const issues = (values: { currentPassword: string; newPassword: string }) =>
  changePasswordSchema.safeParse(values).error?.issues ?? []

test('accepts a different new password', () => {
  expect(
    issues({ currentPassword: 'mat khau cu', newPassword: 'mat khau moi dai' }),
  ).toEqual([])
})

test('requires the current password', () => {
  expect(
    issues({ currentPassword: '', newPassword: 'mat khau moi dai' }),
  ).toMatchObject([
    { path: ['currentPassword'], message: 'Nhập mật khẩu hiện tại' },
  ])
})

test('rejects a new password equal to the current one', () => {
  expect(
    issues({
      currentPassword: 'mat khau giong nhau',
      newPassword: 'mat khau giong nhau',
    }),
  ).toMatchObject([
    {
      path: ['newPassword'],
      message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    },
  ])
})
