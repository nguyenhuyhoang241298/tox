import {
  type AnswerSheet,
  emptyAnswer,
  initialSheet,
  pendingAnswers,
  sheetReducer,
} from './answer-sheet'

const empty: AnswerSheet = { answers: {}, pending: [] }

test('chọn đáp án: lần đầu không tính là đổi, đổi sang đáp án khác mới tính', () => {
  let sheet = sheetReducer(empty, {
    type: 'choose',
    questionId: 'q1',
    choice: 'A',
  })
  expect(sheet.answers.q1).toMatchObject({ choice: 'A', changeCount: 0 })
  expect(
    sheetReducer(sheet, { type: 'choose', questionId: 'q1', choice: 'A' }),
  ).toBe(sheet)
  sheet = sheetReducer(sheet, { type: 'choose', questionId: 'q1', choice: 'C' })
  expect(sheet.answers.q1).toMatchObject({ choice: 'C', changeCount: 1 })
  expect(sheet.pending).toEqual(['q1'])
})

test('đánh dấu và cộng thời gian cũng chờ gửi; thời gian không quá 4 giờ', () => {
  let sheet = sheetReducer(empty, { type: 'toggleMark', questionId: 'q2' })
  sheet = sheetReducer(sheet, {
    type: 'addTime',
    questionId: 'q1',
    ms: 5 * 60 * 60_000,
  })
  expect(sheet.answers.q2?.isMarked).toBe(true)
  expect(sheet.answers.q1?.timeSpentMs).toBe(4 * 60 * 60_000)
  expect(sheet.pending).toEqual(['q2', 'q1'])
})

test('server nhận rồi thì hết chờ, trừ câu đã đổi thêm lúc đang gửi', () => {
  let sheet = sheetReducer(empty, {
    type: 'choose',
    questionId: 'q1',
    choice: 'A',
  })
  sheet = sheetReducer(sheet, { type: 'choose', questionId: 'q2', choice: 'B' })
  const sent = pendingAnswers(sheet)
  sheet = sheetReducer(sheet, { type: 'choose', questionId: 'q2', choice: 'D' })
  sheet = sheetReducer(sheet, { type: 'sent', answers: sent })
  expect(sheet.pending).toEqual(['q2'])
})

test('mở lại: câu chưa gửi trên máy đè bản server, câu lạ bị bỏ', () => {
  const server = [
    { ...emptyAnswer('q1'), choice: 'A' as const },
    { ...emptyAnswer('q2'), choice: 'B' as const },
  ]
  const local: AnswerSheet = {
    answers: {
      q1: { ...emptyAnswer('q1'), choice: 'C' },
      q2: { ...emptyAnswer('q2'), choice: 'D' },
      zz: { ...emptyAnswer('zz'), choice: 'A' },
    },
    // q2 đã gửi xong trên máy: không đè
    pending: ['q1', 'zz'],
  }
  const sheet = initialSheet(server, local, new Set(['q1', 'q2']))
  expect(sheet.answers.q1?.choice).toBe('C')
  expect(sheet.answers.q2?.choice).toBe('B')
  expect(sheet.answers.zz).toBeUndefined()
  expect(sheet.pending).toEqual(['q1'])
})
