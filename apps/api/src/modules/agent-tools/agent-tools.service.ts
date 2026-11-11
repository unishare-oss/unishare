import { ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { z } from 'zod'
import { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import { PostsService } from '@/modules/posts/posts.service'
import { PostsRepository } from '@/modules/posts/posts.repository'
import { CoursesService } from '@/modules/courses/courses.service'
import { ExamsService } from '@/modules/exams/exams.service'
import type { AgentTool, SourcePost, ToolContext } from './agent-tool.types'
import { mcpTools } from './mcp-tools'
import { readTools } from './read-tools'

export interface ToolOutcome {
  result: unknown
  sources: SourcePost[]
}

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
    @Optional() config?: ConfigService,
  ) {
    const academicStartMonth = Number(config?.get<string>('ACADEMIC_START_MONTH') ?? 8)
    this.tools = [
      ...mcpTools(mcpToolsService),
      ...readTools({ posts, postsRepository, courses, exams, academicStartMonth }),
    ]
  }

  /** Every MCP-surface tool. `McpService` keeps the ones a token's scopes allow. */
  forMcp(): AgentTool[] {
    return this.tools.filter((tool) => tool.surfaces.includes('mcp'))
  }

  /** The tools the Assistant may call. Write tools join in US-43. */
  forAssistant(): AgentTool[] {
    return this.tools.filter((tool) => tool.surfaces.includes('assistant') && tool.kind === 'read')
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

    const parsed = tool.input.safeParse(args ?? {})
    if (!parsed.success) {
      return { result: { error: `Invalid input: ${z.prettifyError(parsed.error)}` }, sources: [] }
    }

    try {
      const result = await tool.run(ctx, parsed.data)
      return { result, sources: tool.sources?.(result) ?? [] }
    } catch (err) {
      if (err instanceof NotFoundException || err instanceof ForbiddenException) {
        return { result: { error: 'Not found, or not visible to this student' }, sources: [] }
      }
      this.logger.warn(`Assistant tool ${name} failed: ${String(err)}`)
      return { result: { error: 'That did not work. Try again later.' }, sources: [] }
    }
  }
}
