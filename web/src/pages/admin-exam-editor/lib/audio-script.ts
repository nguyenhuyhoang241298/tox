import {
  ACCENT_LABELS,
  type AudioScript,
  type AudioSegment,
  type AudioSilenceReason,
  GENDER_LABELS,
} from '@/entities/exam'

/** Thời lượng dạng "m:ss" (làm tròn xuống giây), "1:05:00" khi từ 1 giờ. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Số phút làm tròn đến 0,1 theo kiểu Việt Nam ("44,5"). */
export function formatMinutes(ms: number): string {
  return (Math.round(ms / 6000) / 10).toLocaleString('vi-VN')
}

/** Độ dài khoảng lặng theo giây, giữ phần thập phân ("0,4 giây", "12 giây"). */
export function formatSeconds(ms: number): string {
  return `${(Math.round(ms / 100) / 10).toLocaleString('vi-VN')} giây`
}

export const SILENCE_LABELS: Record<AudioSilenceReason, string> = {
  after_question: 'Khoảng lặng để trả lời',
  graphic_question: 'Khoảng lặng câu có hình',
  between_turns: 'Nghỉ giữa hai lượt thoại',
  next_page: 'Nghỉ chuyển phần',
}

/** "N" → "Người dẫn"; "W-Br" → "Nữ · Anh"; "W-Br-2" → "Nữ · Anh (giọng 2)"; mã lạ giữ nguyên. */
export function voiceLabel(code: string): string {
  if (code === 'N') return 'Người dẫn'
  const [gender, accent, alt, ...rest] = code.split('-')
  const g = GENDER_LABELS[gender as keyof typeof GENDER_LABELS]
  const a = ACCENT_LABELS[accent as keyof typeof ACCENT_LABELS]
  if (!g || !a || rest.length > 0 || (alt !== undefined && alt !== '2'))
    return code
  return alt ? `${g} · ${a} (giọng 2)` : `${g} · ${a}`
}

/** Vai đặt tên riêng trong kịch bản (bỏ người dẫn và vai mặc định "N" của form Part 1, Part 4). */
export function namedRole(role: string): string | null {
  return role === 'narrator' || role === 'N' ? null : role
}

export type TimedSegment = AudioSegment & { startMs: number }

export type PartTimeline = {
  part: number
  startMs: number
  durationMs: number
  segments: TimedSegment[]
}

/** Gom đoạn theo Part, giữ thứ tự, gắn mốc bắt đầu tính từ đầu bài nghe. */
export function partTimelines(script: AudioScript): PartTimeline[] {
  const parts: PartTimeline[] = []
  let clock = 0
  for (const segment of script.segments) {
    let current = parts.at(-1)
    if (!current || current.part !== segment.part) {
      current = {
        part: segment.part,
        startMs: clock,
        durationMs: 0,
        segments: [],
      }
      parts.push(current)
    }
    current.segments.push({ ...segment, startMs: clock })
    current.durationMs += segment.durationMs
    clock += segment.durationMs
  }
  return parts
}

export type DurationVerdict = 'empty' | 'partial' | 'short' | 'ok' | 'long'

/** So tổng thời lượng với mục tiêu; chỉ so khi đủ 100 câu nghe. */
export function durationVerdict(script: AudioScript): DurationVerdict {
  if (script.listeningQuestions === 0) return 'empty'
  // Mục tiêu 44–46 phút chỉ áp cho đề đúng 100 câu nghe, như bộ kiểm tra đề
  if (script.listeningQuestions !== 100) return 'partial'
  const [min, max] = script.targetMs
  if (script.totalMs < min) return 'short'
  if (script.totalMs > max) return 'long'
  return 'ok'
}
