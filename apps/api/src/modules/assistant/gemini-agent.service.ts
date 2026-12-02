import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiError, GoogleGenAI, type Content, type Part } from '@google/genai'
import type {
  EditableValue,
  GeminiDeclaration,
  ToolOutcome,
} from '@/modules/agent-tools/agent-tools.service'
import type { SourcePost } from '@/modules/agent-tools/agent-tool.types'
import type { A2uiMessage, SurfaceKind } from '@/modules/agent-tools/surfaces/surface.types'

export const DEFAULT_ASSISTANT_MODEL = 'gemini-3.8-flash'
/** Function runs per message before Gemini has to answer with what it has. */
export const MAX_TOOL_RUNS = 5

/**
 * How long a Gemini call may go quiet. The proxy answers most calls in two or three seconds, then
 * now and then stalls for a minute or two and ends in a 524, so a call with no first chunk after
 * this long is dropped and tried again, rather than the student waiting out the stall.
 */
export const FIRST_CHUNK_TIMEOUT_MS = 25_000
/** Once a reply has started, how long it may go quiet between chunks before it is given up on. */
export const CHUNK_IDLE_TIMEOUT_MS = 30_000
/** Tries at one Gemini call (the first, and one more). Only before any of its reply was sent. */
export const MAX_CALL_ATTEMPTS = 2
/** Wait before trying again after "too many requests at once" or a server error. */
export const RETRY_DELAY_MS = 2_000

/**
 * What a reply streams. `tool_call` and `sources` go to the page; `turns` (every function call,
 * result and answer Gemini produced) is for saving the reply, and is only sent when tools are on.
 */
export type AgentEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; name: string; label: string }
  | { type: 'sources'; posts: SourcePost[] }
  | {
      type: 'action'
      id: string
      summary: string
      confirmLabel: string
      confirmIcon?: string
      editable: EditableValue[]
    }
  | { type: 'point'; target: string }
  | { type: 'surface'; id: string; kind: SurfaceKind; messages: A2uiMessage[]; answers?: unknown }
  | { type: 'turns'; contents: Content[] }

/** The functions Gemini may call during one reply, already bound to the student. */
export interface AgentToolset {
  declarations: GeminiDeclaration[]
  run(name: string, args: unknown): Promise<ToolOutcome>
  label(name: string, args: unknown): string
}

interface StreamChunk {
  text?: string
  candidates?: { finishReason?: string; content?: { parts?: Part[] } }[]
  /** Set when Gemini refuses the question itself; then there are no candidates. */
  promptFeedback?: { blockReason?: string }
}

/** A Gemini call that went quiet and was abandoned. */
class StalledError extends Error {
  constructor(readonly afterMs: number) {
    super(`Gemini was silent for ${afterMs} ms`)
  }
}

type StreamRequest = Parameters<GoogleGenAI['models']['generateContentStream']>[0]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const SAFETY_REFUSAL = "I can't help with that."
const OUT_OF_STEPS =
  '[Unishare: no more lookups for this message. Answer the student now with what you found, and say what you could not find.]'
/** Said when Gemini ends with no words, card or pointing (it ran out of steps, or gave up). */
const NO_ANSWER = "I couldn't find an answer to that. Try asking it a different way."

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
   * Streams Gemini's reply. With a toolset, Gemini may call functions: each call is run, its result
   * sent back, and Gemini called again, up to MAX_TOOL_RUNS runs; then it must answer without
   * tools. Anything that fails before the first chunk throws an HttpException, so the controller can
   * still answer with a real status code.
   */
  async *stream(
    history: Content[],
    systemPrompt: string,
    signal?: AbortSignal,
    toolset?: AgentToolset,
  ): AsyncGenerator<AgentEvent> {
    if (!this.enabled) throw new ServiceUnavailableException('The Assistant is turned off')

    const contents = [...history]
    const produced: Content[] = []
    let runs = 0
    let sentText = false
    // A card, a drawn surface or a ring on the page is an answer too, even without words.
    let showedSomething = false
    let blocked = false
    const seenSources = new Set<string>()

    for (;;) {
      const useTools = !!toolset && runs < MAX_TOOL_RUNS
      const request: StreamRequest = {
        model: this.model,
        contents,
        config: {
          // Without tools Gemini must answer, and it can return nothing after a function result
          // unless told to. The instruction goes here: a text part beside function results in
          // the same turn is refused ("Requests ending with a model turn are not supported").
          systemInstruction:
            useTools || runs === 0 ? systemPrompt : `${systemPrompt}\n${OUT_OF_STEPS}`,
          ...(useTools && { tools: [{ functionDeclarations: toolset.declarations }] }),
        },
      }

      // Gemini's own parts are kept as they are: function calls carry a thought signature that
      // has to go back unchanged on the next call.
      const parts: Part[] = []
      for await (const chunk of this.mapErrors(this.guardedStream(request, signal))) {
        const chunkParts = chunk.candidates?.[0]?.content?.parts
        if (chunkParts?.length) parts.push(...chunkParts)
        else if (chunk.text) parts.push({ text: chunk.text })
        if (chunk.text) {
          // Spaces alone are not an answer: the empty-answer fallback still applies.
          if (chunk.text.trim()) sentText = true
          yield { type: 'text', delta: chunk.text }
        }
        const reason = chunk.candidates?.[0]?.finishReason
        if (
          reason === 'SAFETY' ||
          reason === 'PROHIBITED_CONTENT' ||
          reason === 'BLOCKLIST' ||
          chunk.promptFeedback?.blockReason
        ) {
          blocked = true
        }
      }

      // Saved turns are replayed on the next message, and Gemini refuses a turn with no parts. A
      // blocked answer is saved as the refusal the student saw; an empty one is not saved at all.
      if (parts.length === 0 && blocked && !sentText) parts.push({ text: SAFETY_REFUSAL })
      const modelTurn: Content = { role: 'model', parts }
      const calls = parts.filter((part) => part.functionCall)
      if (!useTools || calls.length === 0) {
        if (parts.length > 0) produced.push(modelTurn)
        break
      }

      contents.push(modelTurn)
      produced.push(modelTurn)
      const responses: Part[] = []
      const newSources: SourcePost[] = []
      for (const part of calls) {
        const { id, name = 'unknown', args } = part.functionCall!
        if (runs >= MAX_TOOL_RUNS) {
          responses.push({
            functionResponse: {
              ...(id && { id }),
              name,
              response: { error: 'Step limit reached. Answer with what you have.' },
            },
          })
          continue
        }
        runs++
        yield { type: 'tool_call', name, label: toolset.label(name, args) }
        const outcome = await toolset.run(name, args ?? {})
        if (outcome.action) yield { type: 'action', ...outcome.action }
        if (outcome.point) yield { type: 'point', target: outcome.point }
        // Only a saved surface is shown: one without an id would be gone when the chat reopens.
        const surface = outcome.surface?.id ? { ...outcome.surface, id: outcome.surface.id } : null
        if (surface) yield { type: 'surface', ...surface }
        if (outcome.action || outcome.point || surface) showedSomething = true
        for (const post of outcome.sources) {
          if (seenSources.has(post.id)) continue
          seenSources.add(post.id)
          newSources.push(post)
        }
        responses.push({
          functionResponse: { ...(id && { id }), name, response: { result: outcome.result } },
        })
      }
      if (newSources.length > 0) yield { type: 'sources', posts: newSources }

      const resultTurn: Content = { role: 'user', parts: responses }
      contents.push(resultTurn)
      produced.push(resultTurn)
    }

    if (!sentText && blocked) yield { type: 'text', delta: SAFETY_REFUSAL }
    // Ending with nothing would leave the student an empty reply, and an empty bubble once the
    // chat is reopened. Say so instead, and save it as the model's turn.
    if (!sentText && !blocked && !showedSomething) {
      produced.push({ role: 'model', parts: [{ text: NO_ANSWER }] })
      yield { type: 'text', delta: NO_ANSWER }
    }
    if (toolset) yield { type: 'turns', contents: produced }
  }

  /**
   * One Gemini call, kept from hanging. It is dropped and tried again when it sends nothing for
   * `FIRST_CHUNK_TIMEOUT_MS`, or is refused as busy (429) or broken (5xx, a 524 included) before
   * any of its reply was sent. Once a chunk has gone out there is nothing safe to replay, so a call
   * that then goes quiet for `CHUNK_IDLE_TIMEOUT_MS` is given up on instead. A student who leaves
   * (`signal`) is never retried.
   */
  private async *guardedStream(
    request: StreamRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamChunk> {
    for (let attempt = 1; ; attempt++) {
      // A student who has already left gets no call at all.
      signal?.throwIfAborted()
      const controller = new AbortController()
      const leave = () => controller.abort()
      signal?.addEventListener('abort', leave, { once: true })

      let timer: ReturnType<typeof setTimeout> | undefined
      let stalledAfter: number | null = null
      const started = Date.now()
      const watch = (ms: number) => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          stalledAfter = Date.now() - started
          controller.abort()
        }, ms)
      }
      let sentAny = false
      try {
        watch(FIRST_CHUNK_TIMEOUT_MS)
        const chunks = await this.getClient().models.generateContentStream({
          ...request,
          config: { ...request.config, abortSignal: controller.signal },
        })
        for await (const chunk of chunks) {
          sentAny = true
          watch(CHUNK_IDLE_TIMEOUT_MS)
          yield chunk
        }
        return
      } catch (err) {
        if (signal?.aborted) throw err
        const stalled = stalledAfter !== null
        const status = err instanceof ApiError ? err.status : undefined
        const busyOrBroken = status === 429 || (status !== undefined && status >= 500)
        const canRetry = !sentAny && (stalled || busyOrBroken) && attempt < MAX_CALL_ATTEMPTS
        if (!canRetry) throw stalled ? new StalledError(stalledAfter ?? 0) : err
        this.logger.warn(
          `Gemini call ${attempt}/${MAX_CALL_ATTEMPTS} ${stalled ? `sent nothing for ${stalledAfter} ms` : `failed with ${status}`}, trying again`,
        )
        if (!stalled) await sleep(RETRY_DELAY_MS)
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', leave)
      }
    }
  }

  /** The stream's chunks, with a failure partway through mapped like one when the call opens. */
  private async *mapErrors(chunks: AsyncIterable<StreamChunk>) {
    try {
      yield* chunks
    } catch (err) {
      throw this.toHttpError(err)
    }
  }

  private toHttpError(err: unknown) {
    if (err instanceof StalledError) {
      this.logger.warn(`Gemini call given up on: ${err.message}`)
      return new ServiceUnavailableException('The Assistant is busy, try again in a minute')
    }
    if (err instanceof ApiError && err.status === 429) {
      return new ServiceUnavailableException('The Assistant is busy, try again in a minute')
    }
    this.logger.warn(`Gemini call failed: ${String(err)}`)
    return new ServiceUnavailableException('The Assistant is not available right now')
  }
}
