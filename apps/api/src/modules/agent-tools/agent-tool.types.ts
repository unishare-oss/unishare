import type { z } from 'zod'
import type { UniversityScope } from '@/common/university-scope'
import type { McpAuthSession } from '@/modules/mcp/dto/mcp-auth-session.dto'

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
  /** The posts a result used, for the links under the Assistant's answer. */
  sources?(result: unknown): SourcePost[]
}
