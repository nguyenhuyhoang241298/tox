import type { AudioScript } from '@/entities/exam'
import {
  durationVerdict,
  formatDuration,
  formatMinutes,
  formatSeconds,
  namedRole,
  partTimelines,
  voiceLabel,
} from './audio-script'

const script = (over: Partial<AudioScript> = {}): AudioScript => ({
  segments: [],
  totalMs: 0,
  targetMs: [44 * 60_000, 46 * 60_000],
  listeningQuestions: 0,
  voices: [],
  ...over,
})

describe('formatDuration', () => {
  it('phút:giây, giờ khi đủ 60 phút, không âm', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(65_900)).toBe('1:05')
    expect(formatDuration(3_725_000)).toBe('1:02:05')
    expect(formatDuration(-10)).toBe('0:00')
  })
})

describe('formatMinutes', () => {
  it('làm tròn 0,1 phút, dấu phẩy thập phân', () => {
    expect(formatMinutes(44.5 * 60_000)).toBe('44,5')
    expect(formatMinutes(45 * 60_000)).toBe('45')
  })
})

describe('formatSeconds', () => {
  it('giữ phần lẻ của giây', () => {
    expect(formatSeconds(400)).toBe('0,4 giây')
    expect(formatSeconds(12_000)).toBe('12 giây')
  })
})

describe('namedRole', () => {
  it('ẩn người dẫn và vai mặc định N', () => {
    expect(namedRole('narrator')).toBeNull()
    expect(namedRole('N')).toBeNull()
    expect(namedRole('Woman')).toBe('Woman')
  })
})

describe('voiceLabel', () => {
  it('người dẫn, giới tính · giọng, mã lạ giữ nguyên', () => {
    expect(voiceLabel('N')).toBe('Người dẫn')
    expect(voiceLabel('W-Br')).toBe('Nữ · Anh')
    expect(voiceLabel('W-Br-2')).toBe('Nữ · Anh (giọng 2)')
    expect(voiceLabel('X-Y')).toBe('X-Y')
    expect(voiceLabel('W-Br-3')).toBe('W-Br-3')
  })
})

describe('partTimelines', () => {
  it('gom theo Part, mốc bắt đầu cộng dồn', () => {
    const parts = partTimelines(
      script({
        segments: [
          {
            kind: 'speech',
            part: 1,
            questionNumber: null,
            role: 'N',
            voice: 'N',
            text: 'Part 1.',
            durationMs: 1000,
          },
          {
            kind: 'silence',
            part: 1,
            questionNumber: 1,
            reason: 'after_question',
            durationMs: 5000,
          },
          {
            kind: 'speech',
            part: 2,
            questionNumber: 7,
            role: 'N',
            voice: 'N',
            text: 'Number 7.',
            durationMs: 2000,
          },
        ],
      }),
    )
    expect(parts.map((p) => [p.part, p.startMs, p.durationMs])).toEqual([
      [1, 0, 6000],
      [2, 6000, 2000],
    ])
    expect(parts[0]!.segments.map((s) => s.startMs)).toEqual([0, 1000])
  })

  it('kịch bản rỗng: không có Part', () => {
    expect(partTimelines(script())).toEqual([])
  })
})

describe('durationVerdict', () => {
  it('chỉ so mục tiêu khi đủ 100 câu', () => {
    expect(durationVerdict(script())).toBe('empty')
    expect(
      durationVerdict(script({ listeningQuestions: 40, totalMs: 1 })),
    ).toBe('partial')
    expect(
      durationVerdict(
        script({ listeningQuestions: 100, totalMs: 40 * 60_000 }),
      ),
    ).toBe('short')
    expect(
      durationVerdict(
        script({ listeningQuestions: 100, totalMs: 45 * 60_000 }),
      ),
    ).toBe('ok')
    expect(
      durationVerdict(
        script({ listeningQuestions: 100, totalMs: 47 * 60_000 }),
      ),
    ).toBe('long')
  })
})
