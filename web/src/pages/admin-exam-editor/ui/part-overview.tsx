import {
  type ExamDetail,
  PART_INFO,
  PART_NUMBERS,
  type PartNumber,
} from '@/entities/exam'
import { cn } from '@/shared/lib'
import { ProgressBar } from '@/shared/ui'
import { partCounts } from '../lib/part-counts'

/** Tổng quan 7 Part: số câu đã có trên số câu cần có; bấm để xem nhóm của Part đó. */
export function PartOverview({
  exam,
  selected,
  onSelect,
}: {
  exam: ExamDetail
  selected: PartNumber
  onSelect: (part: PartNumber) => void
}) {
  const sections = [
    {
      title: 'Nghe',
      parts: PART_NUMBERS.filter((p) => PART_INFO[p].skill === 'listening'),
    },
    {
      title: 'Đọc',
      parts: PART_NUMBERS.filter((p) => PART_INFO[p].skill === 'reading'),
    },
  ]
  return (
    <section
      aria-labelledby="part-overview-title"
      className="flex flex-col gap-3"
    >
      <h2 id="part-overview-title" className="text-h2">
        Các Part
      </h2>
      {sections.map((section) => (
        <div key={section.title} className="flex flex-col gap-2">
          <h3 className="text-label text-muted-foreground">{section.title}</h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {section.parts.map((part) => {
              const info = PART_INFO[part]
              const count = partCounts(exam, part)
              const active = part === selected
              return (
                <li key={part}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelect(part)}
                    className={cn(
                      'border-border bg-card flex min-h-11 w-full flex-col gap-2 rounded-lg border p-3 text-left transition-colors',
                      'hover:bg-muted focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                      active &&
                        'border-primary bg-primary-soft hover:bg-primary-soft',
                    )}
                  >
                    <span className="flex flex-col">
                      <span className="text-label font-semibold">
                        Part {part}
                      </span>
                      <span className="text-caption text-muted-foreground">
                        {info.name} · {count.groups}/{info.groups} nhóm
                      </span>
                    </span>
                    <ProgressBar
                      value={count.questions}
                      max={info.questions}
                      label={`Part ${part}: số câu đã có`}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
