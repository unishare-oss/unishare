import type { PageContext } from '@/lib/assistant/page-context'
import { readSseEvents } from './ai-chat-stream'
import { ApiError } from './fetcher'

/**
 * One Assistant turn over SSE. Like the post AI chat, the endpoint is left out of openapi.json, so
 * this is written by hand next to the generated client.
 */

/** A field the confirm card lets the student change. Mirrors `EditableValue` in agent-tools. */
export interface EditableField {
  key: string
  label: string
  value: string
  maxLength: number
  required: boolean
  multiline: boolean
}

/** What a surface draws. Mirrors `SurfaceKind` in agent-tools/surfaces/surface.types.ts. */
export type SurfaceKind = 'practice_quiz' | 'flashcards' | 'choice' | 'exams' | 'courses'

/** Mirrors `AssistantStreamEvent` in apps/api/src/modules/assistant/assistant.service.ts. */
export type AssistantStreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; name: string; label: string }
  | { type: 'sources'; posts: { id: string; title: string }[] }
  | {
      type: 'action'
      id: string
      summary: string
      confirmLabel: string
      confirmIcon?: string
      editable: EditableField[]
    }
  | { type: 'point'; target: string }
  | {
      type: 'surface'
      id: string
      kind: SurfaceKind
      messages: Record<string, unknown>[]
      answers?: unknown
    }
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

  let finished = false
  for await (const event of readSseEvents<WireEvent>(response)) {
    if (event.type === 'done') finished = true
    yield event
  }
  // The connection closed without the closing frame (a proxy timed out, the network dropped).
  // Say so, or the drawer would just stop with no answer and no way forward.
  if (!finished && !signal?.aborted) {
    throw new ApiError('Noto stopped before it finished. Try asking again.', 0)
  }
}
