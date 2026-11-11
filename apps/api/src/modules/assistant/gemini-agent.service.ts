import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiError, GoogleGenAI, type Content } from '@google/genai'

export const DEFAULT_ASSISTANT_MODEL = 'gemini-3.8-flash'

/** What the Assistant streams to the page. US-42 adds function events. */
export type AgentEvent = { type: 'text'; delta: string }

const SAFETY_REFUSAL = "I can't help with that."

/**
 * Gemini for the Assistant only. Separate from `LlmService` (summaries, quizzes) on purpose: it has
 * its own key and model, so it works whatever `AI_SUMMARY_PROVIDER` is, and it uses the current
 * `@google/genai` SDK. `ASSISTANT_GEMINI_BASE_URL` points it at a Gemini-compatible proxy.
 */
@Injectable()
export class GeminiAgentService {
  private readonly logger = new Logger(GeminiAgentService.name)
  private readonly apiKey: string
  private readonly baseUrl?: string
  private readonly model: string
  private client?: GoogleGenAI

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('ASSISTANT_GEMINI_API_KEY')?.trim() ?? ''
    this.baseUrl = config.get<string>('ASSISTANT_GEMINI_BASE_URL')?.trim() || undefined
    this.model = config.get<string>('ASSISTANT_MODEL')?.trim() || DEFAULT_ASSISTANT_MODEL
  }

  get enabled() {
    return this.apiKey.length > 0
  }

  private getClient() {
    this.client ??= new GoogleGenAI({
      apiKey: this.apiKey,
      ...(this.baseUrl && { httpOptions: { baseUrl: this.baseUrl } }),
    })
    return this.client
  }

  /**
   * Streams Gemini's reply. Anything that fails before the first chunk throws an HttpException, so
   * the controller can still answer with a real status code.
   */
  async *stream(
    history: Content[],
    systemPrompt: string,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentEvent> {
    if (!this.enabled) throw new ServiceUnavailableException('The Assistant is turned off')

    let chunks: AsyncIterable<{ text?: string; candidates?: { finishReason?: string }[] }>
    try {
      chunks = await this.getClient().models.generateContentStream({
        model: this.model,
        contents: history,
        config: { systemInstruction: systemPrompt, abortSignal: signal },
      })
    } catch (err) {
      throw this.toHttpError(err)
    }

    let sentText = false
    let blocked = false
    for await (const chunk of chunks) {
      const text = chunk.text
      if (text) {
        sentText = true
        yield { type: 'text', delta: text }
      }
      const reason = chunk.candidates?.[0]?.finishReason
      if (reason === 'SAFETY' || reason === 'PROHIBITED_CONTENT' || reason === 'BLOCKLIST') {
        blocked = true
      }
    }
    if (!sentText && blocked) yield { type: 'text', delta: SAFETY_REFUSAL }
  }

  private toHttpError(err: unknown) {
    if (err instanceof ApiError && err.status === 429) {
      return new ServiceUnavailableException('The Assistant is busy, try again in a minute')
    }
    this.logger.warn(`Gemini call failed: ${String(err)}`)
    return new ServiceUnavailableException('The Assistant is not available right now')
  }
}
