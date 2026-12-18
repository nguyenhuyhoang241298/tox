import type { StudentGroup, StudentPassage } from '@/entities/attempt'

/** Các đoạn văn của nhóm câu (Part 6 một đoạn, Part 7 một hoặc nhiều đoạn). */
export function passagesOf(group: StudentGroup): StudentPassage[] {
  if (group.content.passage) return [group.content.passage]
  return group.content.passages ?? []
}

/** Nhóm có đoạn văn thì phòng thi chia đôi màn hình. */
export function hasPassage(group: StudentGroup): boolean {
  return passagesOf(group).length > 0
}
