import type { PageContext } from '@/lib/assistant/page-context'
import { errorFromResponse, parseSseFrames } from './ai-chat-stream'
import { ApiError } from './fetcher'

/**
 * One Assistant turn over SSE. Like the post AI chat, the endpoint is left out of openapi.json, so
 * this is written by hand next to the generated client.
 */

/** Mirrors `AssistantStreamEvent` in apps/api/src/modules/assistant/assistant.service.ts. */
export type AssistantStreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; name: string; label: string }
  | { type: 'sources'; posts: { id: string; title: string }[] }
  | { type: 'action'; id: string; summary: string }
  | { type: 'point'; target: string }
  | { type: 'web_sources'; sources: { uri: string; title: string }[] }
  | { type: 'search_suggestions'; html: string }
  | { type: 'done'; messageId: string }

type WireEvent = AssistantStreamEvent | { type: 'error'; status: number; message: string }

/**
 * Sends one message and yields what comes back. An `error` event is thrown as an `ApiError`, the
 * same as a refused request, so the caller has one place to handle a failure.
 */
export async function* streamAssistantMessage(
  conversationId: string,
  text: string,
  context: PageContext | null,
  signal?: AbortSignal,
): AsyncGenerator<AssistantStreamEvent> {
  const response = await fetch(`/api/assistant/conversations/${conversationId}/messages`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(context ? { text, context } : { text }),
    signal,
  })

  if (!response.ok) throw await errorFromResponse(response)
  if (!response.body) throw new ApiError('An error occurred', response.status)

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  let finished = false

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      buffered += decoder.decode(value, { stream: true })
      const { events, rest } = parseSseFrames<WireEvent>(buffered)
      buffered = rest

      for (const event of events) {
        if (event.type === 'error') {
          throw new ApiError(event.message || 'An error occurred', event.status)
        }
        if (event.type === 'done') finished = true
        yield event
      }
    }
    // The connection closed without the closing frame (a proxy timed out, the network dropped).
    // Say so, or the drawer would just stop with no answer and no way forward.
    if (!finished && !signal?.aborted) {
      throw new ApiError('Noto stopped before it finished. Try asking again.', 0)
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}
