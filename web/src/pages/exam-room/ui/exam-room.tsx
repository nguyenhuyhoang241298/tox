import { ChevronLeft, ChevronRight, Flag, LayoutGrid, Send } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  type AttemptDetail,
  type OptionLetter,
  useSubmitAttempt,
} from '@/entities/attempt'
import { attemptResultPath } from '@/shared/config'
import { cn } from '@/shared/lib'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  ExamTimer,
  FormAlert,
  QuestionNavigator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui'
import { initialSheet, sheetReducer } from '../model/answer-sheet'
import {
  clearLocalSheet,
  readCurrentQuestion,
  readLocalSheet,
  writeCurrentQuestion,
} from '../model/local-sheet'
import { useAutosave } from '../model/use-autosave'
import { useExamClock } from '../model/use-exam-clock'
import { useExamKeys } from '../model/use-exam-keys'
import { hasPassage } from '../model/passages'
import { PassagePanel } from './passage-panel'
import { QuestionPanel } from './question-panel'
import { SaveBanner, SaveIndicator } from './save-status'

type Finish = 'user' | 'timeout'

const SUBMIT_OFFLINE_MESSAGE =
  'Chưa gửi được đáp án lên máy chủ nên chưa nộp. Đáp án vẫn giữ trên máy này; kiểm tra mạng rồi bấm “Nộp bài” lần nữa.'

/** Phòng thi một lượt (ROOM-06): câu hỏi, đồng hồ, tự lưu, đánh dấu, danh sách câu, nộp và tự nộp khi hết giờ. */
export function ExamRoom({ attempt }: { attempt: AttemptDetail }) {
  const navigate = useNavigate()
  const items = useMemo(
    () =>
      attempt.exam.groups.flatMap((group) =>
        group.questions.map((question) => ({ group, question })),
      ),
    [attempt.exam],
  )
  const [sheet, dispatch] = useReducer(sheetReducer, null, () =>
    initialSheet(
      attempt.answers,
      readLocalSheet(attempt.id),
      new Set(items.map((i) => i.question.id)),
    ),
  )
  const [index, setIndex] = useState(() => {
    const saved = readCurrentQuestion(attempt.id)
    return Math.max(
      0,
      items.findIndex((i) => i.question.id === saved),
    )
  })
  // ExamRoomPage chỉ mở phòng khi đề có ít nhất một câu
  const current = (items[index] ?? items[0]) as (typeof items)[number]
  const clock = useExamClock(attempt.deadlineAt, attempt.serverNow)
  const autosave = useAutosave({
    attemptId: attempt.id,
    sheet,
    dispatch,
    onServerNow: clock.syncServerNow,
  })
  const submit = useSubmitAttempt()
  const [confirming, setConfirming] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [tab, setTab] = useState<'passage' | 'question'>('question')
  const [finishing, setFinishing] = useState<Finish | null>(null)
  const [finishError, setFinishError] = useState<string | null>(null)
  const finishingRef = useRef(false)
  const submittedRef = useRef(false)

  // Cộng thời gian nhìn câu khi chuyển sang câu khác; nhớ câu đang xem để tải lại mở đúng chỗ
  const entered = useRef({ id: current.question.id, at: Date.now() })
  useEffect(() => {
    const id = current.question.id
    const previous = entered.current
    if (previous.id !== id) {
      dispatch({
        type: 'addTime',
        questionId: previous.id,
        ms: Date.now() - previous.at,
      })
      entered.current = { id, at: Date.now() }
    }
    if (!submittedRef.current) writeCurrentQuestion(attempt.id, id)
  }, [attempt.id, current.question.id])

  const finish = async (reason: Finish) => {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishing(reason)
    setFinishError(null)
    const saved = await autosave.flush()
    // Tự bấm nộp mà đáp án chưa lên server: dừng lại, không nộp thiếu. Hết giờ thì vẫn nộp phần server đã có.
    if (reason === 'user' && (saved === 'offline' || saved === 'error')) {
      setFinishError(SUBMIT_OFFLINE_MESSAGE)
      setFinishing(null)
      finishingRef.current = false
      return
    }
    try {
      await submit.mutateAsync(attempt.id)
      autosave.close()
      submittedRef.current = true
      clearLocalSheet(attempt.id)
      navigate(attemptResultPath(attempt.id), { replace: true })
    } catch (error) {
      setFinishError(
        `Chưa nộp được bài. ${error instanceof Error ? error.message : ''}`.trim(),
      )
      if (reason === 'user') setFinishing(null)
      finishingRef.current = false
    }
  }

  const timeUp = clock.remainingMs <= 0
  // Hết giờ, hoặc server báo lượt đã đóng (nộp ở tab khác, quá hạn): nộp để lấy kết quả
  useEffect(() => {
    if (timeUp || autosave.status === 'closed') void finish('timeout')
    // finish đọc trạng thái mới nhất qua ref; chỉ chạy lại khi điều kiện đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, autosave.status])

  const goTo = (next: number) => {
    setIndex(Math.min(items.length - 1, Math.max(0, next)))
    setTab('question')
  }
  const choose = (letter: OptionLetter) =>
    dispatch({
      type: 'choose',
      questionId: current.question.id,
      choice: letter,
    })

  useExamKeys({
    enabled: !confirming && !navOpen && finishing === null,
    letters: current.question.letters,
    onChoose: choose,
    onPrev: () => goTo(index - 1),
    onNext: () => goTo(index + 1),
  })

  const answer = sheet.answers[current.question.id]
  const answered = items.filter(
    (i) => sheet.answers[i.question.id]?.choice,
  ).length
  const marked = items.filter(
    (i) => sheet.answers[i.question.id]?.isMarked,
  ).length
  const split = hasPassage(current.group)

  const question = (
    <QuestionPanel
      group={current.group}
      question={current.question}
      answer={answer}
      position={index + 1}
      total={items.length}
      onChoose={choose}
    />
  )

  return (
    <div className="bg-background flex h-dvh flex-col">
      <header className="border-border bg-card flex items-center gap-2 border-b px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:gap-4 md:px-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-label truncate font-semibold">
            {attempt.exam.title}
          </h1>
          <p className="text-caption text-muted-foreground tabular-nums">
            Reading · {answered}/{items.length} câu đã làm
          </p>
        </div>
        <SaveIndicator status={autosave.status} />
        <ExamTimer remainingMs={clock.remainingMs} />
        <Button
          onClick={() => setConfirming(true)}
          disabled={finishing !== null}
          className="px-3 md:px-5"
        >
          <Send strokeWidth={1.75} aria-hidden />
          {finishing === 'user' ? 'Đang nộp…' : 'Nộp bài'}
        </Button>
      </header>
      <SaveBanner status={autosave.status} />
      {finishError && finishing !== 'timeout' && (
        <div className="px-3 pt-3 md:px-6">
          <FormAlert>{finishError}</FormAlert>
        </div>
      )}

      {split ? (
        <>
          <div
            role="tablist"
            aria-label="Nội dung câu"
            className="border-border flex border-b md:hidden"
          >
            {(
              [
                ['passage', 'Đoạn văn'],
                ['question', 'Câu hỏi'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  'text-label min-h-11 flex-1 border-b-2 font-semibold',
                  tab === value
                    ? 'border-primary text-primary'
                    : 'text-muted-foreground border-transparent',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 md:grid md:grid-cols-[3fr_2fr]">
            <div
              className={cn(
                'h-full overflow-y-auto p-4 md:block md:p-6',
                tab === 'passage' ? 'block' : 'hidden',
              )}
            >
              <PassagePanel
                key={current.group.id}
                group={current.group}
                currentNumber={current.question.number}
              />
            </div>
            <div
              className={cn(
                'border-border h-full overflow-y-auto p-4 md:block md:border-l md:p-6',
                tab === 'question' ? 'block' : 'hidden',
              )}
            >
              {question}
            </div>
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl p-4 md:p-6">{question}</div>
        </div>
      )}

      <footer className="border-border bg-card flex items-center gap-2 border-t px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:px-6">
        <Button
          variant="secondary"
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          aria-label="Câu trước"
          className="px-3 sm:px-5"
        >
          <ChevronLeft strokeWidth={1.75} aria-hidden />
          <span className="hidden sm:inline">Câu trước</span>
        </Button>
        <Button
          variant={answer?.isMarked ? 'secondary' : 'ghost'}
          aria-pressed={answer?.isMarked ?? false}
          aria-label="Đánh dấu"
          onClick={() =>
            dispatch({ type: 'toggleMark', questionId: current.question.id })
          }
          className={cn('px-3 sm:px-5', answer?.isMarked && 'text-warning')}
        >
          <Flag
            strokeWidth={1.75}
            fill={answer?.isMarked ? 'currentColor' : 'none'}
            aria-hidden
          />
          <span className="hidden sm:inline">Đánh dấu</span>
        </Button>
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <Button
            variant="ghost"
            onClick={() => setNavOpen(true)}
            className="ml-auto px-3 sm:px-5"
          >
            <LayoutGrid strokeWidth={1.75} aria-hidden />
            <span className="tabular-nums">
              {answered}/{items.length}
            </span>
            <span className="sr-only">câu đã làm, mở danh sách câu</span>
          </Button>
          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="text-h3">Danh sách câu</SheetTitle>
              <SheetDescription>
                {answered}/{items.length} câu đã làm · {marked} câu đánh dấu
              </SheetDescription>
            </SheetHeader>
            <QuestionNavigator
              className="px-4 pb-6"
              currentId={current.question.id}
              items={items.map(({ question: q }) => ({
                id: q.id,
                number: q.number,
                answered: Boolean(sheet.answers[q.id]?.choice),
                marked: sheet.answers[q.id]?.isMarked ?? false,
              }))}
              onSelect={(id) => {
                goTo(items.findIndex((i) => i.question.id === id))
                setNavOpen(false)
              }}
            />
          </SheetContent>
        </Sheet>
        <Button
          onClick={() => goTo(index + 1)}
          disabled={index === items.length - 1}
          aria-label="Câu sau"
          className="px-3 sm:px-5"
        >
          <span className="hidden sm:inline">Câu sau</span>
          <ChevronRight strokeWidth={1.75} aria-hidden />
        </Button>
      </footer>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nộp bài?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Bạn còn ${items.length - answered} câu bỏ trống và ${marked} câu đánh dấu. Nộp rồi thì không sửa được nữa.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Làm tiếp</AlertDialogCancel>
            <AlertDialogAction onClick={() => void finish('user')}>
              Nộp bài
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={finishing === 'timeout'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hết giờ làm bài</AlertDialogTitle>
            <AlertDialogDescription>
              {finishError ?? 'Đang nộp bài của bạn…'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {finishError && (
            <AlertDialogFooter>
              <Button onClick={() => void finish('timeout')}>Nộp lại</Button>
            </AlertDialogFooter>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
