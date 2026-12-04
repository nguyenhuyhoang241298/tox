import { describe, expect, it } from 'vitest'
import { AI_CHAT_MAX_ASSISTANT_CHARS } from './messages'
import { toApiHistory, type ChatMessage } from './conversation'

let n = 0
const user = (content: string): ChatMessage => ({
  id: `u${n++}`,
  role: 'user',
  content,
  status: 'done',
})
const ai = (
  content: string,
  status: ChatMessage['status'] = 'done',
): ChatMessage => ({
  id: `a${n++}`,
  role: 'assistant',
  content,
  status,
})

describe('toApiHistory', () => {
  it('returns only the pending message for an empty conversation', () => {
    expect(toApiHistory([], 'hi')).toEqual([{ role: 'user', content: 'hi' }])
  })

  it('keeps done pairs', () => {
    expect(toApiHistory([user('a'), ai('b')], 'c')).toEqual([
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c' },
    ])
  })

  it('clips long assistant answers to the backend limit', () => {
    const history = toApiHistory([user('a'), ai('x'.repeat(9000))], 'c')
    expect(history[1]?.content).toHaveLength(AI_CHAT_MAX_ASSISTANT_CHARS)
  })

  it('drops pairs whose assistant is error, refused or empty-stopped; keeps stopped with text', () => {
    const history = toApiHistory(
      [
        user('1'),
        ai('', 'error'),
        user('2'),
        ai('x', 'refused'),
        user('3'),
        ai('', 'stopped'),
        user('4'),
        ai('partial', 'stopped'),
      ],
      'next',
    )
    expect(history).toEqual([
      { role: 'user', content: '4' },
      { role: 'assistant', content: 'partial' },
      { role: 'user', content: 'next' },
    ])
  })

  it('keeps the last 20 entries and starts with a user turn', () => {
    const messages = Array.from({ length: 15 }, (_, i) => [
      user(`q${i}`),
      ai(`a${i}`),
    ]).flat()
    const history = toApiHistory(messages, 'now')
    expect(history).toHaveLength(19)
    expect(history[0]?.role).toBe('user')
    expect(history.at(-1)).toEqual({ role: 'user', content: 'now' })
  })
})
