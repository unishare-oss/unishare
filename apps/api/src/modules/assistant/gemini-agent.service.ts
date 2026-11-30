import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiError, GoogleGenAI, type Content, type Part } from '@google/genai'
import type { GeminiDeclaration, ToolOutcome } from '@/modules/agent-tools/agent-tools.service'
import type { SourcePost } from '@/modules/agent-tools/agent-tool.types'

export const DEFAULT_ASSISTANT_MODEL = 'gemini-3.8-flash'
/** Function runs per message before Gemini has to answer with what it has. */
export const MAX_TOOL_RUNS = 5

/**
 * What a reply streams. `tool_call` and `sources` go to the page; `turns` (every function call,
 * result and answer Gemini produced) is for saving the reply, and is only sent when tools are on.
 */
export type AgentEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; name: string; label: string }
  | { type: 'sources'; posts: SourcePost[] }
  | { type: 'action'; id: string; summary: string }
  | { type: 'point'; target: string }
  /** Web pages a Google Search answer used, each once per reply. */
  | { type: 'web_sources'; sources: WebSource[] }
  /** Google's Search Suggestions, which its terms require to be shown with a grounded answer. */
  | { type: 'search_suggestions'; html: string }
  | { type: 'turns'; contents: Content[] }

export interface WebSource {
  uri: string
  title: string
}

/** The functions Gemini may call during one reply, already bound to the student. */
export interface AgentToolset {
  declarations: GeminiDeclaration[]
  run(name: string, args: unknown): Promise<ToolOutcome>
  label(name: string, args: unknown): string
  /** Let Gemini search the web with Google Search, beside the functions. */
  webSearch?: boolean
}

interface StreamChunk {
  text?: string
  candidates?: {
    finishReason?: string
    content?: { parts?: Part[] }
    groundingMetadata?: {
      webSearchQueries?: string[]
      groundingChunks?: { web?: { uri?: string; title?: string } }[]
      searchEntryPoint?: { renderedContent?: string }
    }
  }[]
  /** Set when Gemini refuses the question itself; then there are no candidates. */
  promptFeedback?: { blockReason?: string }
}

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
    let blocked = false
    const seenSources = new Set<string>()
    const seenWeb = new Set<string>()
    let searched = false
    let suggestions: string | undefined

    for (;;) {
      const useTools = !!toolset && runs < MAX_TOOL_RUNS
      let chunks: AsyncIterable<StreamChunk>
      try {
        chunks = await this.getClient().models.generateContentStream({
          model: this.model,
          contents,
          config: {
            systemInstruction: systemPrompt,
            abortSignal: signal,
            ...(useTools && {
              tools: [
                { functionDeclarations: toolset.declarations },
                ...(toolset.webSearch ? [{ googleSearch: {} }] : []),
              ],
            }),
            // Needed to combine Google Search with functions; the search steps then come back
            // as toolCall and toolResponse parts, which are saved and sent back like the rest.
            ...(useTools &&
              toolset.webSearch && { toolConfig: { includeServerSideToolInvocations: true } }),
          },
        })
      } catch (err) {
        throw this.toHttpError(err)
      }

      // Gemini's own parts are kept as they are: function calls carry a thought signature that
      // has to go back unchanged on the next call.
      const parts: Part[] = []
      for await (const chunk of chunks) {
        const chunkParts = chunk.candidates?.[0]?.content?.parts
        if (chunkParts?.length) parts.push(...chunkParts)
        else if (chunk.text) parts.push({ text: chunk.text })
        if (chunk.text) {
          sentText = true
          yield { type: 'text', delta: chunk.text }
        }
        const grounding = chunk.candidates?.[0]?.groundingMetadata
        if (grounding) {
          if (!searched && grounding.webSearchQueries?.some((q) => q.trim())) {
            searched = true
            yield { type: 'tool_call', name: 'google_search', label: 'Searching the web…' }
          }
          const fresh: WebSource[] = []
          for (const { web } of grounding.groundingChunks ?? []) {
            if (!web?.uri || seenWeb.has(web.uri)) continue
            seenWeb.add(web.uri)
            fresh.push({ uri: web.uri, title: web.title || web.uri })
          }
          if (fresh.length > 0) yield { type: 'web_sources', sources: fresh }
          suggestions = grounding.searchEntryPoint?.renderedContent ?? suggestions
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
    if (suggestions) yield { type: 'search_suggestions', html: suggestions }
    if (toolset) yield { type: 'turns', contents: produced }
  }

  private toHttpError(err: unknown) {
    if (err instanceof ApiError && err.status === 429) {
      return new ServiceUnavailableException('The Assistant is busy, try again in a minute')
    }
    this.logger.warn(`Gemini call failed: ${String(err)}`)
    return new ServiceUnavailableException('The Assistant is not available right now')
  }
}
