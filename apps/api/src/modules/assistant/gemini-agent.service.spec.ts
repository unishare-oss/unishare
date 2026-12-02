import { ConfigService } from '@nestjs/config'
import { Logger, ServiceUnavailableException } from '@nestjs/common'
import { GoogleGenAI } from '@google/genai'
import type { Content } from '@google/genai'
import {
  CHUNK_IDLE_TIMEOUT_MS,
  FIRST_CHUNK_TIMEOUT_MS,
  GeminiAgentService,
  MAX_CALL_ATTEMPTS,
  RETRY_DELAY_MS,
} from './gemini-agent.service'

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
    jest.useFakeTimers()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    generateContentStream.mockRejectedValue(new ApiError(429))
    const service = new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))

    const promise = collect(service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p'))
    const rejected = expect(promise).rejects.toThrow('The Assistant is busy, try again in a minute')
    await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS)

    await rejected
    await expect(promise).rejects.toThrow(ServiceUnavailableException)
    jest.useRealTimers()
    jest.restoreAllMocks()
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

  describe('a call that stalls or is refused', () => {
    const ask = (service: GeminiAgentService, signal?: AbortSignal) =>
      service.stream([{ role: 'user', parts: [{ text: 'Hi' }] }], 'p', signal)
    const service = () => new GeminiAgentService(config({ ASSISTANT_GEMINI_API_KEY: 'k' }))
    const abortError = () =>
      Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
    /** A call that never answers until it is aborted, as the proxy does when it stalls. */
    const stalls = (request: { config: { abortSignal: AbortSignal } }) =>
      new Promise((_resolve, reject) => {
        request.config.abortSignal.addEventListener('abort', () => reject(abortError()))
      })

    beforeEach(() => {
      jest.useFakeTimers()
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    })
    afterEach(() => {
      jest.useRealTimers()
      jest.restoreAllMocks()
    })

    it('tries again when nothing arrives, and the second try can answer', async () => {
      generateContentStream
        .mockImplementationOnce(stalls)
        .mockResolvedValueOnce(chunks({ text: 'Hi' }))

      const promise = collect(ask(service()))
      await jest.advanceTimersByTimeAsync(FIRST_CHUNK_TIMEOUT_MS)

      await expect(promise).resolves.toContainEqual({ type: 'text', delta: 'Hi' })
      expect(generateContentStream).toHaveBeenCalledTimes(2)
    })

    it('abandons the stalled call, so it is not left running', async () => {
      const signals: AbortSignal[] = []
      generateContentStream
        .mockImplementationOnce((request) => {
          signals.push(request.config.abortSignal)
          return stalls(request)
        })
        .mockResolvedValueOnce(chunks({ text: 'Hi' }))

      const promise = collect(ask(service()))
      await jest.advanceTimersByTimeAsync(FIRST_CHUNK_TIMEOUT_MS)
      await promise

      expect(signals[0].aborted).toBe(true)
    })

    it(
      'answers "busy" when every try stalls, after only ' + MAX_CALL_ATTEMPTS + ' tries',
      async () => {
        generateContentStream.mockImplementation(stalls)

        const promise = collect(ask(service()))
        const rejected = expect(promise).rejects.toThrow(
          'The Assistant is busy, try again in a minute',
        )
        await jest.advanceTimersByTimeAsync(FIRST_CHUNK_TIMEOUT_MS * MAX_CALL_ATTEMPTS)

        await rejected
        await expect(promise).rejects.toBeInstanceOf(ServiceUnavailableException)
        expect(generateContentStream).toHaveBeenCalledTimes(MAX_CALL_ATTEMPTS)
      },
    )

    it.each([
      ['too many requests at once (429)', 429],
      ['the proxy timing out (524)', 524],
      ['a gateway error (502)', 502],
    ])('waits a moment and tries again after %s', async (_name, status) => {
      generateContentStream
        .mockRejectedValueOnce(new ApiError(status))
        .mockResolvedValueOnce(chunks({ text: 'Hi' }))

      const promise = collect(ask(service()))
      await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1)
      expect(generateContentStream).toHaveBeenCalledTimes(1)
      await jest.advanceTimersByTimeAsync(1)

      await expect(promise).resolves.toContainEqual({ type: 'text', delta: 'Hi' })
      expect(generateContentStream).toHaveBeenCalledTimes(2)
    })

    it('answers "busy" when it is still rate limited on the second try', async () => {
      generateContentStream.mockRejectedValue(new ApiError(429))

      const promise = collect(ask(service()))
      const rejected = expect(promise).rejects.toThrow(
        'The Assistant is busy, try again in a minute',
      )
      await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS)

      await rejected
      expect(generateContentStream).toHaveBeenCalledTimes(MAX_CALL_ATTEMPTS)
    })

    it.each([
      ['a bad request (400)', 400],
      ['a spending limit used up (402)', 402],
      ['a paused key (403)', 403],
    ])('does not try again after %s, which a retry cannot fix', async (_name, status) => {
      generateContentStream.mockRejectedValue(new ApiError(status))

      await expect(collect(ask(service()))).rejects.toThrow(ServiceUnavailableException)
      expect(generateContentStream).toHaveBeenCalledTimes(1)
    })

    it('never tries again once part of the reply has been sent, so nothing is said twice', async () => {
      generateContentStream.mockResolvedValue(
        (async function* () {
          yield { text: 'Half' }
          throw new ApiError(524)
        })(),
      )
      const seen: unknown[] = []
      const run = (async () => {
        for await (const event of ask(service())) seen.push(event)
      })()
      const rejected = expect(run).rejects.toThrow(ServiceUnavailableException)
      await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2)

      await rejected
      expect(seen).toContainEqual({ type: 'text', delta: 'Half' })
      expect(generateContentStream).toHaveBeenCalledTimes(1)
    })

    it('gives up on a reply that starts and then goes quiet, keeping what it said', async () => {
      generateContentStream.mockImplementation((request) =>
        Promise.resolve(
          (async function* () {
            yield { text: 'Half' }
            await stalls(request)
          })(),
        ),
      )
      const seen: unknown[] = []
      const run = (async () => {
        for await (const event of ask(service())) seen.push(event)
      })()
      const rejected = expect(run).rejects.toThrow('The Assistant is busy, try again in a minute')
      await jest.advanceTimersByTimeAsync(CHUNK_IDLE_TIMEOUT_MS)

      await rejected
      expect(seen).toContainEqual({ type: 'text', delta: 'Half' })
      expect(generateContentStream).toHaveBeenCalledTimes(1)
    })

    it('passes the student’s Stop on to Gemini, and does not try again', async () => {
      let given: AbortSignal | undefined
      generateContentStream.mockImplementation((request) => {
        given = request.config.abortSignal
        return stalls(request)
      })
      const controller = new AbortController()

      const promise = collect(ask(service(), controller.signal))
      const rejected = expect(promise).rejects.toThrow()
      await jest.advanceTimersByTimeAsync(10)
      controller.abort()

      await rejected
      expect(given?.aborted).toBe(true)
      expect(generateContentStream).toHaveBeenCalledTimes(1)
    })

    it('does not start at all for a student who has already left', async () => {
      generateContentStream.mockImplementation(stalls)
      const controller = new AbortController()
      controller.abort()

      await expect(collect(ask(service(), controller.signal))).rejects.toThrow()
      expect(generateContentStream).not.toHaveBeenCalled()
    })
  })
})
