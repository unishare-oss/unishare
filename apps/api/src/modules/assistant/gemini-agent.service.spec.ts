import { ConfigService } from '@nestjs/config'
import { ServiceUnavailableException } from '@nestjs/common'
import { GoogleGenAI } from '@google/genai'
import type { Content } from '@google/genai'
import { GeminiAgentService } from './gemini-agent.service'

jest.mock('@google/genai', () => {
  class ApiError extends Error {
    constructor(
      public status: number,
      message = 'api error',
    ) {
      super(message)
    }
  }
  return { GoogleGenAI: jest.fn(), ApiError }
})

const { ApiError } = jest.requireMock('@google/genai') as {
  ApiError: new (status: number, message?: string) => Error
}

function config(values: Record<string, string | undefined>) {
  return { get: jest.fn((key: string) => values[key]) } as unknown as ConfigService
}

async function* chunks(...items: unknown[]) {
  for (const item of items) yield item
}

async function collect<T>(iterable: AsyncIterable<T>) {
  const out: T[] = []
  for await (const item of iterable) out.push(item)
  return out
}

describe('GeminiAgentService', () => {
  let generateContentStream: jest.Mock

  beforeEach(() => {
    generateContentStream = jest.fn()
    ;(GoogleGenAI as unknown as jest.Mock).mockImplementation(() => ({
      models: { generateContentStream },
    }))
  })

  afterEach(() => jest.clearAllMocks())

  it('is turned off when ASSISTANT_GEMINI_API_KEY is empty', () => {
    expect(new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: '' })).enabled).toBe(false)
    expect(new GeminiAgentService(config({})).enabled).toBe(false)
  })

  it('is turned on when the key is set', () => {
    expect(new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' })).enabled).toBe(true)
  })

  it('sends calls to ASSISTANT_GEMINI_BASE_URL when it is set', async () => {
    generateContentStream.mockResolvedValue(chunks({ text: 'Hi' }))
    const service = new GeminiAgentService(
      config({ ASSISTANT_GEMINI_API_KEY: 'k', ASSISTANT_GEMINI_BASE_URL: 'https://proxy.test' }),
    )

    await collect(service.stream([{ role: 'user', parts: [{ text: 'Hello' }] }], 'prompt'))

    expect(GoogleGenAI).toHaveBeenCalledWith({
      apiKey: 'k',
      httpOptions: { baseUrl: 'https://proxy.test' },
    })
  })

  it('streams each chunk of text as a text event, with the model, history and system prompt', async () => {
    generateContentStream.mockResolvedValue(chunks({ text: 'Hel' }, { text: 'lo' }, { text: '!' }))
    const service = new GeminiAgentService(
      config({ ASSISTANT_GEMINI_API_KEY: 'k', ASSISTANT_MODEL: 'gemini-3.8-flash' }),
    )
    const history = [{ role: 'user' as const, parts: [{ text: 'Hi' }] }]

    const events = await collect(service.stream(history, 'You are the study assistant'))

    expect(events).toEqual([
      { type: 'text', delta: 'Hel' },
      { type: 'text', delta: 'lo' },
      { type: 'text', delta: '!' },
    ])
    expect(generateContentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-3.8-flash',
        contents: history,
        config: expect.objectContaining({ systemInstruction: 'You are the study assistant' }),
      }),
    )
  })

  it('uses gemini-3.8-flash when ASSISTANT_MODEL is not set', async () => {
    generateContentStream.mockResolvedValue(chunks({ text: 'ok' }))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    await collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p'))

    expect(generateContentStream).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-3.8-flash' }),
    )
  })

  it('answers 503 "busy" when Gemini rate-limits the first call', async () => {
    generateContentStream.mockRejectedValue(new ApiError(429))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const promise = collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p'))

    await expect(promise).rejects.toThrow(ServiceUnavailableException)
    await expect(promise).rejects.toThrow('The Assistant is busy, try again in a minute')
  })

  // Gemini can fail after it has started answering, not only when the call opens.
  it('answers 503 "busy" when Gemini rate-limits partway through a reply', async () => {
    generateContentStream.mockResolvedValue(
      (async function* () {
        yield { text: 'Half' }
        throw new ApiError(429)
      })(),
    )
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const promise = collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p'))

    await expect(promise).rejects.toThrow('The Assistant is busy, try again in a minute')
  })

  it('answers 503 when the connection drops partway through a reply', async () => {
    generateContentStream.mockResolvedValue(
      (async function* () {
        yield { text: 'Half' }
        throw new TypeError('fetch failed')
      })(),
    )
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    await expect(
      collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p')),
    ).rejects.toThrow(ServiceUnavailableException)
  })

  it('answers 503 when the stream cannot start for another reason', async () => {
    generateContentStream.mockRejectedValue(new ApiError(402, 'limit'))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    await expect(
      collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p')),
    ).rejects.toThrow(ServiceUnavailableException)
  })

  it('refuses to stream when turned off', async () => {
    const service = new GeminiAgentService(config({}))

    await expect(
      collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p')),
    ).rejects.toThrow('The Assistant is turned off')
    expect(generateContentStream).not.toHaveBeenCalled()
  })

  it('replies with a short refusal when the safety filter blocks the answer', async () => {
    generateContentStream.mockResolvedValue(
      chunks({ text: undefined, candidates: [{ finishReason: 'SAFETY' }] }),
    )
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(service.stream([{ role: 'user', parts: [{ text: 'x' }] }], 'p'))

    expect(events).toEqual([{ type: 'text', delta: "I can't help with that." }])
  })

  it('saves the refusal as the model turn when the safety filter blocks the answer', async () => {
    generateContentStream.mockResolvedValueOnce(
      chunks({ candidates: [{ finishReason: 'SAFETY', content: { role: 'model', parts: [] } }] }),
    )
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(
      service.stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
        declarations: [],
        run: jest.fn(),
        label: () => '',
      }),
    )

    const turns = events.find((e) => e.type === 'turns') as { contents: { parts: unknown[] }[] }
    expect(turns.contents.every((c) => c.parts.length > 0)).toBe(true)
    expect(turns.contents.at(-1)).toEqual({
      role: 'model',
      parts: [{ text: "I can't help with that." }],
    })
  })

  it('replies with the refusal when Gemini blocks the question itself', async () => {
    generateContentStream.mockResolvedValueOnce(
      chunks({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }),
    )
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(
      service.stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
        declarations: [],
        run: jest.fn(),
        label: () => '',
      }),
    )

    expect(events).toEqual([
      { type: 'text', delta: "I can't help with that." },
      {
        type: 'turns',
        contents: [{ role: 'model', parts: [{ text: "I can't help with that." }] }],
      },
    ])
  })

  it('saves no empty model turn when Gemini sends nothing back', async () => {
    generateContentStream.mockResolvedValueOnce(chunks({ candidates: [{ finishReason: 'STOP' }] }))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(
      service.stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
        declarations: [],
        run: jest.fn(),
        label: () => '',
      }),
    )

    const turns = events.find((e) => e.type === 'turns') as { contents: { parts: unknown[] }[] }
    expect(turns.contents.every((c) => c.parts.length > 0)).toBe(true)
  })

  it('says it could not answer when Gemini ends without any words, instead of an empty reply', async () => {
    generateContentStream.mockResolvedValueOnce(chunks({ candidates: [{ finishReason: 'STOP' }] }))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(
      service.stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
        declarations: [],
        run: jest.fn(),
        label: () => '',
      }),
    )

    const text = events.filter((e) => e.type === 'text') as { delta: string }[]
    expect(text.map((t) => t.delta).join('')).toMatch(/couldn.t find an answer/i)
    const turns = events.find((e) => e.type === 'turns') as { contents: Content[] }
    expect(turns.contents.at(-1)).toEqual({ role: 'model', parts: [{ text: text[0].delta }] })
  })

  it('says it could not answer when Gemini sends only spaces', async () => {
    generateContentStream.mockResolvedValueOnce(chunks({ text: '  ' }, { text: '\n' }))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const events = await collect(
      service.stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
        declarations: [],
        run: jest.fn(),
        label: () => '',
      }),
    )

    const text = (events.filter((e) => e.type === 'text') as { delta: string }[])
      .map((t) => t.delta)
      .join('')
    expect(text).toMatch(/couldn.t find an answer/i)
  })

  describe('function calling', () => {
    const DECLARATIONS = [{ name: 'search_posts', description: 'Search', parametersJsonSchema: {} }]
    const callPart = (name: string, args: object) => ({
      functionCall: { name, args, id: `call-${name}` },
      thoughtSignature: 'sig',
    })
    const callChunk = (...parts: object[]) => ({
      candidates: [{ content: { role: 'model', parts } }],
    })
    const textChunk = (text: string) => ({
      text,
      candidates: [{ content: { role: 'model', parts: [{ text }] } }],
    })

    function service() {
      return new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))
    }

    it('runs the function Gemini asks for, sends back the result, then streams the answer', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('search_posts', { query: 'stack' }))))
        .mockResolvedValueOnce(chunks(textChunk('Here are '), textChunk('two notes.')))
      const run = jest.fn().mockResolvedValue({
        result: { posts: [{ id: 'p1' }] },
        sources: [{ id: 'p1', title: 'Stacks' }],
      })
      const label = jest.fn().mockReturnValue('Searching posts…')

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'stack notes?' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label,
        }),
      )

      expect(run).toHaveBeenCalledWith('search_posts', { query: 'stack' })
      expect(events.slice(0, 4)).toEqual([
        { type: 'tool_call', name: 'search_posts', label: 'Searching posts…' },
        { type: 'sources', posts: [{ id: 'p1', title: 'Stacks' }] },
        { type: 'text', delta: 'Here are ' },
        { type: 'text', delta: 'two notes.' },
      ])
      expect(generateContentStream.mock.calls[0][0].config.tools).toEqual([
        { functionDeclarations: DECLARATIONS },
      ])

      // The second call carries Gemini's own call part (signature intact) and the result.
      const secondContents = generateContentStream.mock.calls[1][0].contents
      expect(secondContents.at(-2)).toEqual({
        role: 'model',
        parts: [callPart('search_posts', { query: 'stack' })],
      })
      expect(secondContents.at(-1)).toEqual({
        role: 'user',
        parts: [
          {
            functionResponse: {
              id: 'call-search_posts',
              name: 'search_posts',
              response: { result: { posts: [{ id: 'p1' }] } },
            },
          },
        ],
      })

      // The whole exchange is handed back so it can be saved with the reply.
      expect(events.at(-1)).toEqual({
        type: 'turns',
        contents: [
          secondContents.at(-2),
          secondContents.at(-1),
          { role: 'model', parts: [{ text: 'Here are ' }, { text: 'two notes.' }] },
        ],
      })
    })

    it('stops after 5 function runs and makes Gemini answer without tools', async () => {
      // A Gemini that would keep asking for a function forever, but answers once tools are gone.
      let asked = 0
      generateContentStream.mockImplementation(
        async ({ config: c }: { config: { tools?: unknown } }) =>
          c.tools
            ? chunks(callChunk(callPart('search_posts', { query: `q${asked++}` })))
            : chunks(textChunk('Done.')),
      )
      const run = jest.fn().mockResolvedValue({ result: {}, sources: [] })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Searching…',
        }),
      )

      expect(run).toHaveBeenCalledTimes(5)
      expect(generateContentStream).toHaveBeenCalledTimes(6)
      expect(generateContentStream.mock.calls[5][0].config.tools).toBeUndefined()
      expect(events).toContainEqual({ type: 'text', delta: 'Done.' })
    })

    it('tells Gemini to answer with what it found when the steps run out', async () => {
      let finalCall:
        | { contents: { role: string; parts: Record<string, unknown>[] }[]; system: string }
        | undefined
      generateContentStream.mockImplementation(
        async ({
          config: c,
          contents,
        }: {
          config: { tools?: unknown; systemInstruction: string }
          contents: never[]
        }) => {
          if (c.tools) return chunks(callChunk(callPart('search_posts', { query: 'q' })))
          finalCall = { contents: structuredClone(contents), system: c.systemInstruction }
          return chunks(textChunk('Here is what I found.'))
        },
      )

      await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run: jest.fn().mockResolvedValue({ result: {}, sources: [] }),
          label: () => 'Searching…',
        }),
      )

      // Without being told, Gemini can return nothing after its last function result. The
      // instruction goes in the system prompt: a text part beside function results is refused.
      expect(finalCall!.system).toMatch(/answer the student now/i)
      const last = finalCall!.contents.at(-1)!
      expect(last.role).toBe('user')
      expect(last.parts.every((p) => 'functionResponse' in p)).toBe(true)
    })

    it('announces a proposed action so the page can show its confirm card', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('comment_on_post', { postId: 'p1' }))))
        .mockResolvedValueOnce(chunks(textChunk('Please confirm the comment.')))
      const run = jest.fn().mockResolvedValue({
        result: { status: 'pending_confirmation', actionId: 'a1' },
        sources: [],
        action: { id: 'a1', summary: 'Comment "Thanks!" on Week 1' },
      })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Preparing a comment…',
        }),
      )

      expect(events).toContainEqual({
        type: 'action',
        id: 'a1',
        summary: 'Comment "Thanks!" on Week 1',
      })
    })

    it('tells the page where to point when Gemini calls point_at', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('point_at', { target: 'share_note' }))))
        .mockResolvedValueOnce(chunks(textChunk('Use Share a note, highlighted now.')))
      const run = jest.fn().mockResolvedValue({
        result: { pointed: 'share_note' },
        sources: [],
        point: 'share_note',
      })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Finding it on this page…',
        }),
      )

      expect(events).toContainEqual({ type: 'point', target: 'share_note' })
    })

    const QUIZ_SURFACE = {
      kind: 'practice_quiz' as const,
      messages: [{ version: '1.0', createSurface: { surfaceId: 's' } }],
      answers: [{ correct: 0 }],
    }

    it('streams a saved surface, and counts it as an answer without words', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('practice_quiz', { postId: 'p1' }))))
        .mockResolvedValueOnce(chunks())
      const run = jest.fn().mockResolvedValue({
        result: { shown: 'practice quiz' },
        sources: [],
        surface: { ...QUIZ_SURFACE, id: 's1' },
      })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Writing questions…',
        }),
      )

      expect(events).toContainEqual({ type: 'surface', id: 's1', ...QUIZ_SURFACE })
      // The quiz is the answer: no "couldn't find an answer" under it.
      expect(events.some((e) => e.type === 'text')).toBe(false)
    })

    it('does not stream a surface that was not saved', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('practice_quiz', { postId: 'p1' }))))
        .mockResolvedValueOnce(chunks(textChunk('Here is a quiz.')))
      const run = jest.fn().mockResolvedValue({
        result: { shown: 'practice quiz' },
        sources: [],
        surface: QUIZ_SURFACE,
      })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Writing questions…',
        }),
      )

      expect(events.some((e) => e.type === 'surface')).toBe(false)
    })

    it('lists each source post once per reply, even when two steps used it', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('search_posts', {}))))
        .mockResolvedValueOnce(chunks(callChunk(callPart('get_post', { postId: 'p1' }))))
        .mockResolvedValueOnce(chunks(textChunk('ok')))
      const run = jest
        .fn()
        .mockResolvedValueOnce({ result: {}, sources: [{ id: 'p1', title: 'Loops' }] })
        .mockResolvedValueOnce({
          result: {},
          sources: [
            { id: 'p1', title: 'Loops' },
            { id: 'p2', title: 'Ranges' },
          ],
        })

      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run,
          label: () => 'Working…',
        }),
      )

      expect(events.filter((e) => e.type === 'sources')).toEqual([
        { type: 'sources', posts: [{ id: 'p1', title: 'Loops' }] },
        { type: 'sources', posts: [{ id: 'p2', title: 'Ranges' }] },
      ])
    })

    it('does not send sources when a function used no posts', async () => {
      generateContentStream
        .mockResolvedValueOnce(chunks(callChunk(callPart('search_posts', {}))))
        .mockResolvedValueOnce(chunks(textChunk('ok')))
      const events = await collect(
        service().stream([{ role: 'user', parts: [{ text: 'q' }] }], 'p', undefined, {
          declarations: DECLARATIONS,
          run: jest.fn().mockResolvedValue({ result: {}, sources: [] }),
          label: () => 'Searching…',
        }),
      )
      expect(events.some((e) => e.type === 'sources')).toBe(false)
    })
  })

  it('passes the abort signal to Gemini so Stop ends the generation', async () => {
    generateContentStream.mockResolvedValue(chunks({ text: 'a' }))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))
    const controller = new AbortController()

    await collect(
      service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p', controller.signal),
    )

    expect(generateContentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ abortSignal: controller.signal }),
      }),
    )
  })
})
