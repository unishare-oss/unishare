import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { FeaturesService } from '@/config/features.service'
import { z } from 'zod'
import { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import { PostsService } from '@/modules/posts/posts.service'
import { PostsRepository } from '@/modules/posts/posts.repository'
import { CoursesService } from '@/modules/courses/courses.service'
import { ExamsService } from '@/modules/exams/exams.service'
import { MyCoursesService } from '@/modules/my-courses/my-courses.service'
import { CommentsService } from '@/modules/posts/comments/comments.service'
import { PostRequestsService } from '@/modules/post-requests/post-requests.service'
import type { AgentTool, SourcePost, ToolContext, WriteDescription } from './agent-tool.types'
import type { Surface } from './surfaces/surface.types'
import { editableFields, withoutUnishareMarks, type EditableField } from './fields'
import { mcpTools } from './mcp-tools'
import { readTools } from './read-tools'
import { writeTools } from './write-tools'
import { uiTools } from './ui-tools'
import { surfaceTools } from './surface-tools'

export interface ToolOutcome {
  result: unknown
  sources: SourcePost[]
  /** A write proposed for the student to confirm (US-43). */
  action?: {
    id: string
    summary: string
    confirmLabel: string
    confirmIcon?: string
    editable: EditableValue[]
  }
  /** A guide target for the page to point at (US-44). */
  point?: string
  /** Something to draw under the answer. `id` is set once the Assistant has saved it. */
  surface?: Surface & { id?: string }
}

/** A field the confirm card lets the student change, with what it says now. */
export interface EditableValue extends EditableField {
  value: string
}

export type WriteProposal =
  | ({ ok: true; tool: string; args: Record<string, unknown> } & Omit<WriteDescription, 'args'>)
  | { ok: false; error: string }

const NOT_VISIBLE = 'Not found, or not visible to this student'

/** A 404 or 403 from a scoped service: the student can't see it, which is all Gemini learns. */
const isNotVisible = (err: unknown) =>
  err instanceof NotFoundException || err instanceof ForbiddenException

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
    myCourses: MyCoursesService,
    @Optional() features?: FeaturesService,
  ) {
    this.tools = [
      ...mcpTools(mcpToolsService),
      ...readTools({
        posts,
        postsRepository,
        myCourses,
        exams,
        aiChatEnabled: () => features?.isEnabled('aiChat') ?? true,
      }),
      ...writeTools({ posts, comments, postRequests, courses }),
      ...uiTools(),
      ...surfaceTools({
        posts,
        aiChatEnabled: () => features?.isEnabled('aiChat') ?? true,
      }),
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
    return Boolean(this.assistantTool(name, 'write'))
  }

  /** An Assistant tool by name, and of a kind when one is given. */
  private assistantTool(name: string, kind?: AgentTool['kind']): AgentTool | undefined {
    return this.forAssistant().find((t) => t.name === name && (!kind || t.kind === kind))
  }

  /** The tool's input, checked; an error Gemini can read when it doesn't fit. */
  private parseInput(
    tool: AgentTool,
    args: unknown,
  ): { ok: true; data: unknown } | { ok: false; error: string } {
    const parsed = tool.input.safeParse(args ?? {})
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, error: `Invalid input: ${z.prettifyError(parsed.error)}` }
  }

  geminiDeclarations(): GeminiDeclaration[] {
    return this.forAssistant().map((tool) => ({
      name: tool.name,
      description: tool.description,
      parametersJsonSchema: withoutUnishareMarks(z.toJSONSchema(tool.input, { io: 'input' })),
    }))
  }

  labelFor(name: string, input: unknown): string {
    const tool = this.assistantTool(name)
    return tool ? tool.label((input ?? {}) as never) : 'Working…'
  }

  /**
   * Runs one function call from Gemini. Problems come back as a result Gemini can read ("not
   * found"), never as a thrown error, so it can tell the student what went wrong.
   */
  async runForAssistant(ctx: ToolContext, name: string, args: unknown): Promise<ToolOutcome> {
    const tool = this.assistantTool(name)
    if (!tool) return { result: { error: `Unknown function: ${name}` }, sources: [] }
    if (tool.kind === 'write') {
      return {
        result: { error: `${name} changes data and needs the student to confirm` },
        sources: [],
      }
    }

    const input = this.parseInput(tool, args)
    if (!input.ok) return { result: { error: input.error }, sources: [] }

    try {
      const result = await tool.run(ctx, input.data)
      const surface = tool.surface?.(result, input.data)
      const outcome: ToolOutcome = {
        result: tool.forModel ? tool.forModel(result, input.data) : result,
        sources: tool.sources?.(result) ?? [],
        ...(surface && { surface }),
      }
      if (tool.point) outcome.point = tool.point(input.data)
      return outcome
    } catch (err) {
      if (isNotVisible(err)) return { result: { error: NOT_VISIBLE }, sources: [] }
      this.logger.warn(`Assistant tool ${name} failed: ${String(err)}`)
      return { result: { error: 'That did not work. Try again later.' }, sources: [] }
    }
  }

  /**
   * A write Gemini asked for, checked and described but not run: what the confirm card shows and
   * what Confirm will run. Fails (and nothing is saved) for invalid input or an invisible target.
   */
  async proposeWrite(ctx: ToolContext, name: string, args: unknown): Promise<WriteProposal> {
    const tool = this.assistantTool(name, 'write')
    if (!tool?.describe) return { ok: false, error: `Unknown function: ${name}` }

    const input = this.parseInput(tool, args)
    if (!input.ok) return input

    try {
      const described = await tool.describe(ctx, input.data)
      return {
        ok: true,
        tool: name,
        args: (described.args ?? input.data) as Record<string, unknown>,
        summary: described.summary,
        confirmLabel: described.confirmLabel,
        targetType: described.targetType,
        targetId: described.targetId,
      }
    } catch (err) {
      if (isNotVisible(err)) return { ok: false, error: NOT_VISIBLE }
      throw err
    }
  }

  /** The icon for a write's confirm button, from its saved arguments, when its tool has one. */
  iconFor(name: string, args: unknown): string | undefined {
    const tool = this.assistantTool(name, 'write')
    if (!tool?.confirmIcon) return undefined
    const parsed = tool.input.safeParse(args ?? {})
    return parsed.success ? tool.confirmIcon(parsed.data) : undefined
  }

  /** The fields a write's confirm card may change, filled in from its saved arguments. */
  editableFor(name: string, args: unknown): EditableValue[] {
    const tool = this.assistantTool(name, 'write')
    if (!tool) return []
    const saved = (args ?? {}) as Record<string, unknown>
    return editableFields(tool.input).map((field) => ({
      ...field,
      value: typeof saved[field.key] === 'string' ? (saved[field.key] as string) : '',
    }))
  }

  /**
   * A write's saved arguments with the student's edits from its card. Only fields the tool marks
   * editable are taken; anything else is refused, so a card can't change what a write targets.
   * Blank optional fields are dropped. The result still has to pass `proposeWrite`.
   */
  withEdits(name: string, args: unknown, edits: Record<string, unknown>): Record<string, unknown> {
    const tool = this.assistantTool(name, 'write')
    if (!tool) throw new NotFoundException(`Unknown action: ${name}`)
    const fields = new Map(editableFields(tool.input).map((field) => [field.key, field]))
    const merged = { ...((args ?? {}) as Record<string, unknown>) }
    for (const [key, value] of Object.entries(edits)) {
      const field = fields.get(key)
      if (!field) throw new BadRequestException(`${key} can't be changed on this card`)
      if (typeof value !== 'string') throw new BadRequestException(`${field.label} must be text`)
      if (!field.required && !value.trim()) delete merged[key]
      else merged[key] = value
    }
    return merged
  }

  /** Runs a write the student confirmed, with its saved arguments. Errors are thrown. */
  async runConfirmed(ctx: ToolContext, name: string, args: unknown): Promise<unknown> {
    const tool = this.assistantTool(name, 'write')
    if (!tool) throw new NotFoundException(`Unknown action: ${name}`)
    return tool.run(ctx, tool.input.parse(args))
  }
}
