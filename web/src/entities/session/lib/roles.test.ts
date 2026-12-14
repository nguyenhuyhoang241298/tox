import { CONTENT_ROLES, hasRole, REVIEW_ROLES, toUserRole } from './roles'

describe('toUserRole', () => {
  it('giữ vai trò hợp lệ', () => {
    expect(toUserRole('editor')).toBe('editor')
    expect(toUserRole('admin')).toBe('admin')
  })

  it('giá trị lạ hoặc thiếu thành học viên', () => {
    expect(toUserRole(undefined)).toBe('student')
    expect(toUserRole('superadmin')).toBe('student')
    expect(toUserRole(1)).toBe('student')
  })
})

describe('hasRole', () => {
  it('học viên và khách không vào được trang quản trị', () => {
    expect(hasRole({ role: 'student' }, CONTENT_ROLES)).toBe(false)
    expect(hasRole(null, CONTENT_ROLES)).toBe(false)
  })

  it('editor soạn được nhưng không duyệt được', () => {
    expect(hasRole({ role: 'editor' }, CONTENT_ROLES)).toBe(true)
    expect(hasRole({ role: 'editor' }, REVIEW_ROLES)).toBe(false)
  })
})
