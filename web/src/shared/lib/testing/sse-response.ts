const encoder = new TextEncoder()

type SseEvent = { type: string } & Record<string, unknown>

// Dựng Response SSE (kiểu Anthropic) từ mảng sự kiện: `event: <type>\ndata: <json>\n\n`.
export function sseResponse(
  events: SseEvent[],
  init: ResponseInit = {},
): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(
          encoder.encode(
            `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
          ),
        )
      }
      controller.close()
    },
  })
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
    ...init,
  })
}
