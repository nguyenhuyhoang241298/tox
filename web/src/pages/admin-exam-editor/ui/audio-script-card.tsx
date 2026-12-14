import { CircleCheck, Info, TriangleAlert } from 'lucide-react'
import {
  type AudioScript,
  type ExamDetail,
  useExamAudioScriptQuery,
} from '@/entities/exam'
import { useSessionExpiry } from '@/entities/session'
import {
  Card,
  CardContent,
  CardHeader,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'
import {
  durationVerdict,
  formatDuration,
  formatMinutes,
  formatSeconds,
  namedRole,
  partTimelines,
  SILENCE_LABELS,
  voiceLabel,
} from '../lib/audio-script'

/**
 * Kịch bản audio phần nghe (GET /:id/audio-script): tổng thời lượng ước lượng so với mục tiêu, giọng dùng cho
 * từng vai, và từng đoạn đọc/khoảng lặng theo Part. Chưa tạo file audio thật (cần tài khoản Azure Speech).
 */
export function AudioScriptCard({ exam }: { exam: ExamDetail }) {
  const script = useExamAudioScriptQuery(exam.id)
  useSessionExpiry(script.error)

  return (
    <Card role="region" aria-labelledby="audio-script-title">
      <CardHeader>
        <h2 id="audio-script-title" className="text-h2">
          Kịch bản audio
        </h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {script.isPending ? (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Đang dựng kịch bản audio…</span>
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-6 w-full" />
          </div>
        ) : !script.data ? (
          <LoadErrorAlert
            onRetry={() => script.refetch()}
            retrying={script.isFetching}
          >
            {`Không tải được kịch bản audio. ${script.error?.message ?? ''}`.trim()}
          </LoadErrorAlert>
        ) : (
          <ScriptBody script={script.data} />
        )}
      </CardContent>
    </Card>
  )
}

function ScriptBody({ script }: { script: AudioScript }) {
  if (script.listeningQuestions === 0) {
    return (
      <p className="text-body text-muted-foreground">
        Đề chưa có nhóm câu phần nghe nào nên chưa có kịch bản audio.
      </p>
    )
  }
  const parts = partTimelines(script)
  return (
    <>
      <DurationSummary script={script} />
      <VoiceTable script={script} />
      <div className="flex flex-col gap-2">
        {parts.map((part) => (
          <details
            key={part.part}
            className="border-border rounded-md border p-3"
          >
            <summary className="text-body cursor-pointer font-semibold">
              Kịch bản Part {part.part} · bắt đầu {formatDuration(part.startMs)}{' '}
              · dài {formatDuration(part.durationMs)}
            </summary>
            <ol className="mt-3 flex flex-col gap-1">
              {part.segments.map((segment, index) => (
                <li
                  key={index}
                  className="text-body grid grid-cols-[4rem_1fr] gap-2"
                >
                  <span className="text-muted-foreground tabular-nums">
                    {formatDuration(segment.startMs)}
                  </span>
                  {segment.kind === 'speech' ? (
                    <span>
                      <span className="font-semibold">
                        {voiceLabel(segment.voice)}
                        {namedRole(segment.role)
                          ? ` (${namedRole(segment.role)})`
                          : ''}
                        :
                      </span>{' '}
                      {segment.text}
                    </span>
                  ) : (
                    <span className="text-muted-foreground italic">
                      {SILENCE_LABELS[segment.reason]},{' '}
                      {formatSeconds(segment.durationMs)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
      <p className="text-caption text-muted-foreground flex items-start gap-2">
        <Info
          className="mt-0.5 size-4 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
        Thời lượng ước lượng theo số từ và tốc độ đọc từng Part. Để tạo file
        audio thật cần nối một tài khoản Azure Speech, hiện chưa cấu hình.
      </p>
    </>
  )
}

function DurationSummary({ script }: { script: AudioScript }) {
  const verdict = durationVerdict(script)
  const [min, max] = script.targetMs
  const target = `${formatMinutes(min)}–${formatMinutes(max)} phút`
  const total = `Ước lượng ${formatMinutes(script.totalMs)} phút cho ${script.listeningQuestions} câu nghe`
  if (verdict === 'ok') {
    return (
      <p className="text-body text-success flex items-center gap-2">
        <CircleCheck
          className="size-5 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
        {total}, nằm trong mục tiêu {target}.
      </p>
    )
  }
  if (verdict === 'short' || verdict === 'long') {
    return (
      <p className="text-body text-warning flex items-center gap-2">
        <TriangleAlert
          className="size-5 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
        {total}, {verdict === 'short' ? 'ngắn hơn' : 'dài hơn'} mục tiêu{' '}
        {target}.
      </p>
    )
  }
  return (
    <p className="text-body">
      {total}. Mục tiêu {target} được so khi đủ 100 câu nghe.
    </p>
  )
}

function VoiceTable({ script }: { script: AudioScript }) {
  return (
    <div className="overflow-x-auto">
      <table className="text-body w-full text-left">
        <caption className="sr-only">Giọng đọc dùng trong kịch bản</caption>
        <thead>
          <tr className="border-border border-b">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Giọng
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Giọng Azure
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Số đoạn
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Thời lượng
            </th>
          </tr>
        </thead>
        <tbody>
          {script.voices.map((voice) => (
            <tr
              key={voice.code}
              className="border-border border-b last:border-0"
            >
              <td className="py-2 pr-3">{voiceLabel(voice.code)}</td>
              <td className="py-2 pr-3">
                {voice.name}{' '}
                <span className="text-muted-foreground">({voice.locale})</span>
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {voice.segments}
              </td>
              <td className="py-2 text-right tabular-nums">
                {formatDuration(voice.durationMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
