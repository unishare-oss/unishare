import { ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { FeaturesService } from '@/config/features.service'
import { z } from 'zod'
import { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import { PostsService } from '@/modules/posts/posts.service'
import { PostsRepository } from '@/modules/posts/posts.repository'
import { CoursesService } from '@/modules/courses/courses.service'
import { ExamsService } from '@/modules/exams/exams.service'
import { CommentsService } from '@/modules/posts/comments/comments.service'
import { PostRequestsService } from '@/modules/post-requests/post-requests.service'
import type { AgentTool, SourcePost, ToolContext } from './agent-tool.types'
import { mcpTools } from './mcp-tools'
import { readTools } from './read-tools'
import { writeTools } from './write-tools'
import { uiTools } from './ui-tools'

export interface ToolOutcome {
  result: unknown
  sources: SourcePost[]
  /** A write proposed for the student to confirm (US-43). */
  action?: { id: string; summary: string }
  /** A guide target for the page to point at (US-44). */
  point?: string
}

export type WriteProposal =
  | {
      ok: true
      tool: string
      args: Record<string, unknown>
      summary: string
      targetType: 'post' | 'course'
      targetId: string
    }
  | { ok: false; error: string }

const NOT_VISIBLE = 'Not found, or not visible to this student'

export interface GeminiDeclaration {
  name: string
  description: string
  parametersJsonSchema: unknown
}

/**
 * The one list of functions, shared by the MCP server and the Assistant (US-42). A tool says which
 * surfaces offer it; both run it through the normal scoped services.
 */
@Injectable()
export class AgentToolsService {
  private readonly logger = new Logger(AgentToolsService.name)
  private readonly tools: AgentTool[]

  constructor(
    mcpToolsService: McpToolsService,
    posts: PostsService,
    postsRepository: PostsRepository,
    courses: CoursesService,
    exams: ExamsService,
    comments: CommentsService,
    postRequests: PostRequestsService,
    @Optional() config?: ConfigService,
    @Optional() features?: FeaturesService,
  ) {
    const academicStartMonth = Number(config?.get<string>('ACADEMIC_START_MONTH') ?? 8)
    this.tools = [
      ...mcpTools(mcpToolsService),
      ...readTools({
        posts,
        postsRepository,
        courses,
        exams,
        academicStartMonth,
        aiChatEnabled: () => features?.isEnabled('aiChat') ?? true,
      }),
      ...writeTools({ posts, comments, postRequests, courses }),
      ...uiTools(),
    ]
  }

  /** Every MCP-surface tool. `McpService` keeps the ones a token's scopes allow. */
  forMcp(): AgentTool[] {
    return this.tools.filter((tool) => tool.surfaces.includes('mcp'))
  }

  /**
   * The tools the Assistant may call: read tools run at once, write tools need a Confirm, and ui
   * tools only tell the page what to show.
   */
  forAssistant(): AgentTool[] {
    return this.tools.filter((tool) => tool.surfaces.includes('assistant'))
  }

  isWrite(name: string): boolean {
    return this.forAssistant().some((tool) => tool.name === name && tool.kind === 'write')
  }

  geminiDeclarations(): GeminiDeclaration[] {
    return this.forAssistant().map((tool) => ({
      name: tool.name,
      description: tool.description,
      parametersJsonSchema: z.toJSONSchema(tool.input, { io: 'input' }),
    }))
  }

  labelFor(name: string, input: unknown): string {
    const tool = this.forAssistant().find((t) => t.name === name)
    return tool ? tool.label((input ?? {}) as never) : 'Working…'
  }

  /**
   * Runs one function call from Gemini. Problems come back as a result Gemini can read ("not
   * found"), never as a thrown error, so it can tell the student what went wrong.
   */
  async runForAssistant(ctx: ToolContext, name: string, args: unknown): Promise<ToolOutcome> {
    const tool = this.forAssistant().find((t) => t.name === name)
    if (!tool) return { result: { error: `Unknown function: ${name}` }, sources: [] }
    if (tool.kind === 'write') {
      return {
        result: { error: `${name} changes data and needs the student to confirm` },
        sources: [],
      }
    }

    const parsed = tool.input.safeParse(args ?? {})
    if (!parsed.success) {
      return { result: { error: `Invalid input: ${z.prettifyError(parsed.error)}` }, sources: [] }
    }

    try {
      const result = await tool.run(ctx, parsed.data)
      if (tool.kind === 'ui') {
        return { result, sources: [], point: (parsed.data as { target: string }).target }
      }
      return { result, sources: tool.sources?.(result) ?? [] }
    } catch (err) {
      if (err instanceof NotFoundException || err instanceof ForbiddenException) {
        return { result: { error: NOT_VISIBLE }, sources: [] }
      }
      this.logger.warn(`Assistant tool ${name} failed: ${String(err)}`)
      return { result: { error: 'That did not work. Try again later.' }, sources: [] }
    }
  }

  /**
   * A write Gemini asked for, checked and described but not run: what the confirm card shows and
   * what Confirm will run. Fails (and nothing is saved) for invalid input or an invisible target.
   */
  async proposeWrite(ctx: ToolContext, name: string, args: unknown): Promise<WriteProposal> {
    const tool = this.forAssistant().find((t) => t.name === name && t.kind === 'write')
    if (!tool?.describe) return { ok: false, error: `Unknown function: ${name}` }

    const parsed = tool.input.safeParse(args ?? {})
    if (!parsed.success)
      return { ok: false, error: `Invalid input: ${z.prettifyError(parsed.error)}` }

    try {
      const described = await tool.describe(ctx, parsed.data)
      return {
        ok: true,
        tool: name,
        args: (described.args ?? parsed.data) as Record<string, unknown>,
        summary: described.summary,
        targetType: described.targetType,
        targetId: described.targetId,
      }
    } catch (err) {
      if (err instanceof NotFoundException || err instanceof ForbiddenException) {
        return { ok: false, error: NOT_VISIBLE }
      }
      throw err
    }
  }

  /** Runs a write the student confirmed, with its saved arguments. Errors are thrown. */
  async runConfirmed(ctx: ToolContext, name: string, args: unknown): Promise<unknown> {
    const tool = this.forAssistant().find((t) => t.name === name && t.kind === 'write')
    if (!tool) throw new NotFoundException(`Unknown action: ${name}`)
    return tool.run(ctx, tool.input.parse(args))
  }
}
