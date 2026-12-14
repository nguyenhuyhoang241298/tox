import { statusActions } from './status-actions'

const targets = (...args: Parameters<typeof statusActions>) =>
  statusActions(...args).map((a) => a.to)

test('nháp: editor, reviewer, admin đều gửi duyệt được', () => {
  expect(targets('draft', 'editor')).toEqual(['review'])
  expect(targets('draft', 'reviewer')).toEqual(['review'])
  expect(targets('draft', 'admin')).toEqual(['review'])
})

test('chờ duyệt: chỉ reviewer và admin xuất bản hoặc trả về nháp', () => {
  expect(targets('review', 'editor')).toEqual([])
  expect(targets('review', 'reviewer')).toEqual(['published', 'draft'])
  expect(targets('review', 'admin')).toEqual(['published', 'draft'])
})

test('đã xuất bản: chỉ admin gỡ về nháp', () => {
  expect(targets('published', 'reviewer')).toEqual([])
  expect(targets('published', 'admin')).toEqual(['draft'])
})

test('học viên không có nút nào', () => {
  expect(targets('draft', 'student')).toEqual([])
})
