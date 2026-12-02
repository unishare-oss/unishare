import { format as formatDate } from 'date-fns'

type Message = Record<string, unknown>

interface FormatCall {
  '@call': 'formatDate'
  args: { value: string; format: string }
}

function isFormatCall(value: unknown): value is FormatCall {
  if (!value || typeof value !== 'object') return false
  const call = value as { '@call'?: unknown; args?: { value?: unknown; format?: unknown } }
  return (
    call['@call'] === 'formatDate' &&
    typeof call.args?.value === 'string' &&
    typeof call.args?.format === 'string'
  )
}

/**
 * Writes a surface's dates in the student's own time zone.
 *
 * A2UI's `formatDate` prints in UTC, so an exam at 09:00 in Bangkok would read 02:00. The server
 * sends times as ISO strings in that function, which keeps the surface valid against the catalog,
 * and this swaps each one for the same pattern formatted here by date-fns, as the calendar and
 * Today do. A call it can't format (a bad date or pattern) is left for A2UI. Messages are not
 * changed in place.
 */
export function localizeDates(messages: Message[]): Message[] {
  return messages.map((message) => {
    const update = message.updateComponents as
      { components?: Record<string, unknown>[] } | undefined
    if (!update?.components) return message
    return {
      ...message,
      updateComponents: {
        ...update,
        components: update.components.map((component) => {
          if (!isFormatCall(component.text)) return component
          const { value, format } = component.text.args
          const date = new Date(value)
          if (Number.isNaN(date.getTime())) return component
          try {
            return { ...component, text: formatDate(date, format) }
          } catch {
            return component
          }
        }),
      },
    }
  })
}
