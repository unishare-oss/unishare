import { Injectable } from '@nestjs/common'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { Request, Response } from 'express'
import { getRequiredScopes } from '@/common/decorators/require-scope.decorator'
import { AgentToolsService } from '@/modules/agent-tools/agent-tools.service'
import type { AgentTool, ToolContext } from '@/modules/agent-tools/agent-tool.types'
import type { McpAuthSession } from './dto/mcp-auth-session.dto'

@Injectable()
export class McpService {
  constructor(private readonly agentTools: AgentToolsService) {}

  /** A tool with no backing repository method (e.g. read_me) has no scope requirement. */
  private isAllowed(session: McpAuthSession, method?: (...args: never[]) => unknown): boolean {
    if (!method) return true
    const required = getRequiredScopes(method)
    if (required.length === 0) return true
    const granted = session.scopes.split(/\s+/)
    return required.every((scope) => granted.includes(scope))
  }

  /** The shared tools (US-42) this token's scopes allow, in their usual order. */
  toolsFor(session: McpAuthSession): AgentTool[] {
    return this.agentTools.forMcp().filter((tool) => this.isAllowed(session, tool.scopedBy))
  }

  async handleRequest(req: Request, res: Response, session: McpAuthSession, parsedBody?: unknown) {
    const server = new McpServer({ name: 'unishare-mcp', version: '1.0.0' })
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined }) //stateless
    // MCP tools run through the repository with the token session; the scope is not used here.
    const ctx: ToolContext = {
      user: { id: session.userId },
      scope: { kind: 'none' },
      mcpSession: session,
    }

    for (const tool of this.toolsFor(session)) {
      server.registerTool(
        tool.name,
        {
          description: tool.description,
          inputSchema: tool.input,
          ...(tool.annotations && { annotations: tool.annotations }),
        },
        async (input: unknown) => this.toToolResult(await tool.run(ctx, input ?? {})),
      )
    }

    try {
      await server.connect(transport)
      await transport.handleRequest(req, res, parsedBody)
    } finally {
      await transport.close()
      await server.close()
    }
  }

  private toToolResult(data: unknown) {
    return {
      content: [
        {
          type: 'text' as const,
          text: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
        },
      ],
    }
  }
}
