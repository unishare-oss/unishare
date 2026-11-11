import { ConfigService } from '@nestjs/config'
import { ServiceUnavailableException } from '@nestjs/common'
import { GoogleGenAI } from '@google/genai'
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
