import type { z } from 'zod'
import type { UniversityScope } from '@/common/university-scope'
import type { McpAuthSession } from '@/modules/mcp/dto/mcp-auth-session.dto'
import type { Surface } from './surfaces/surface.types'

/** Who a tool runs as. Built from the Better Auth session (Assistant) or the MCP token. */
export interface ToolContext {
  user: {
    id: string
    role?: string | null
    departmentId?: string | null
    enrollmentYear?: number | null
  }
  scope: UniversityScope
  /** Only on the MCP surface: the token session the MCP repository methods take. */
  mcpSession?: McpAuthSession
}

export interface SourcePost {
  id: string
  title: string
}

/** What a write tool would do, in plain words, before the student confirms it (US-43). */
export interface WriteDescription {
  summary: string
  /** The card's confirm button, saying what it does: "Post comment", "Save post". */
  confirmLabel: string
  targetType: 'post' | 'course'
  targetId: string
  /** The arguments to save, when describing found more (a course id from a course code). */
  args?: Record<string, unknown>
}

/** Annotations the MCP SDK shows to clients. */
export interface ToolAnnotations {
  readOnlyHint?: boolean
  destructiveHint?: boolean
}

/**
 * One function, defined once for every surface that offers it: the MCP server and the Assistant
 * (Gemini function calling).
 */
export interface AgentTool<I = any> {
  name: string
  description: string
  input: z.ZodType<I>
  /** `read` changes nothing; `write` changes data (US-43); `ui` runs nothing on the server (US-44). */
  kind: 'read' | 'write' | 'ui'
  surfaces: ('mcp' | 'assistant')[]
  /** The method whose `@RequireScope` decides whether an MCP token gets this tool. */
  scopedBy?: (...args: never[]) => unknown
  annotations?: ToolAnnotations
  /** The status line the Assistant shows while the tool runs. */
  label(input: Partial<I>): string
  run(ctx: ToolContext, input: I): Promise<unknown>
  /**
   * Write tools only: the confirm card text, read with the student's scope. Throws when the
   * target isn't visible, so no action is ever saved for it.
   */
  describe?(ctx: ToolContext, input: I): Promise<WriteDescription>
  /**
   * Write tools only: an icon for the confirm button, by name. The page maps names to its own
   * icons ("reaction:LOVE" is the Love reaction's heart), so a button can show what it will do.
   */
  confirmIcon?(args: I): string | undefined
  /** The posts a result used, for the links under the Assistant's answer. */
  sources?(result: unknown): SourcePost[]
  /** A control for the page to point at (US-44). */
  point?(input: I): string
  /** Something to draw under the Assistant's answer from a result, such as a quiz or a list. */
  surface?(result: unknown, input: I): Surface | undefined
  /**
   * What Gemini reads of a result, when that differs from the result: a drawn quiz is "shown, 3
   * questions" to Gemini, not its A2UI messages.
   */
  forModel?(result: unknown, input: I): unknown
}
