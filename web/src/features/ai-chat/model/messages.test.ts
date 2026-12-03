import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { AI_CHAT_COPY, toAiChatErrorMessage } from './messages'

const apiError = (status: number) =>
  new Anthropic.APIError(status, undefined, 'boom', new Headers())

describe('toAiChatErrorMessage', () => {
  it.each([
    [400, AI_CHAT_COPY.errors.tooLong],
    [401, AI_CHAT_COPY.errors.unauthorized],
    [429, AI_CHAT_COPY.errors.rateLimited],
    [503, AI_CHAT_COPY.errors.unavailable],
    [500, AI_CHAT_COPY.errors.generic],
  ])('maps status %i', (status, message) => {
    expect(toAiChatErrorMessage(apiError(status))).toBe(message)
  })

  it('maps network errors to the generic message', () => {
    expect(toAiChatErrorMessage(new TypeError('Failed to fetch'))).toBe(
      AI_CHAT_COPY.errors.generic,
    )
  })

  it('maps a streamed api_error event (no HTTP status) to the unavailable message', () => {
    const error = new Anthropic.APIError(
      undefined,
      { type: 'error', error: { type: 'api_error', message: 'x' } },
      'x',
      new Headers(),
    )
    expect(toAiChatErrorMessage(error)).toBe(AI_CHAT_COPY.errors.unavailable)
  })
})
