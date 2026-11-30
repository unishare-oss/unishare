import { afterEach, describe, expect, it, vi } from 'vitest'
import { streamAssistantMessage, type AssistantStreamEvent } from './assistant-stream'
import { ApiError } from './fetcher'

const encode = (text: string) => new TextEncoder().encode(text)
const frame = (event: unknown) => `data: ${JSON.stringify(event)}\n\n`

function respondsWith(
  slices: string[],
  init: { ok?: boolean; status?: number; json?: unknown } = {},
) {
  let index = 0
  const fetchMock = vi.fn(async () => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => init.json,
    body: {
      getReader: () => ({
        read: async () =>
          index < slices.length
            ? { done: false, value: encode(slices[index++]) }
            : { done: true, value: undefined },
        cancel: async () => undefined,
      }),
    },
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function collect(...args: Parameters<typeof streamAssistantMessage>) {
  const events: AssistantStreamEvent[] = []
  for await (const event of streamAssistantMessage(...args)) events.push(event)
  return events
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('streamAssistantMessage', () => {
  it('posts the text and the page context to the conversation', async () => {
    const fetchMock = respondsWith([frame({ type: 'done', messageId: 'm1' })])

    await collect('c1', 'Explain this', { route: '/posts/p1', postId: 'p1' })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/assistant/conversations/c1/messages')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      text: 'Explain this',
      context: { route: '/posts/p1', postId: 'p1' },
    })
  })

  it('leaves the context out when there is none', async () => {
    const fetchMock = respondsWith([frame({ type: 'done', messageId: 'm1' })])

    await collect('c1', 'Hi', null)

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ text: 'Hi' })
  })

  it('yields every event the server streams, in order', async () => {
    respondsWith([
      frame({ type: 'tool_call', name: 'get_post', label: 'Reading this note…' }),
      frame({ type: 'text', delta: 'Hel' }) + frame({ type: 'text', delta: 'lo' }),
      frame({ type: 'sources', posts: [{ id: 'p1', title: 'Week 1' }] }),
      frame({ type: 'action', id: 'a1', summary: 'Save Week 1' }),
      frame({ type: 'web_sources', sources: [{ uri: 'https://a.example', title: 'A' }] }),
      frame({ type: 'search_suggestions', html: '<div/>' }),
      frame({ type: 'done', messageId: 'm1' }),
    ])

    expect(await collect('c1', 'q', null)).toEqual([
      { type: 'tool_call', name: 'get_post', label: 'Reading this note…' },
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
      { type: 'sources', posts: [{ id: 'p1', title: 'Week 1' }] },
      { type: 'action', id: 'a1', summary: 'Save Week 1' },
      { type: 'web_sources', sources: [{ uri: 'https://a.example', title: 'A' }] },
      { type: 'search_suggestions', html: '<div/>' },
      { type: 'done', messageId: 'm1' },
    ])
  })

  it('throws a mid-stream error with its status', async () => {
    respondsWith([frame({ type: 'error', status: 503, message: 'The Assistant is turned off' })])

    await expect(collect('c1', 'q', null)).rejects.toEqual(
      new ApiError('The Assistant is turned off', 503),
    )
  })

  it('says so when the stream ends without finishing, instead of going quiet', async () => {
    respondsWith([frame({ type: 'text', delta: 'Half an ans' })])

    const events: AssistantStreamEvent[] = []
    const error = await (async () => {
      for await (const event of streamAssistantMessage('c1', 'q', null)) events.push(event)
    })().catch((e: unknown) => e)

    expect(events).toEqual([{ type: 'text', delta: 'Half an ans' }])
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toMatch(/stopped before .* finished/i)
  })

  it('throws a refused request with its status and message', async () => {
    respondsWith([], {
      ok: false,
      status: 429,
      json: { message: 'You have used all 50 messages for today' },
    })

    await expect(collect('c1', 'q', null)).rejects.toMatchObject({
      status: 429,
      message: 'You have used all 50 messages for today',
    })
  })
})
