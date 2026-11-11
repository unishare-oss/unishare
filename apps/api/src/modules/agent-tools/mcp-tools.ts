import { z } from 'zod'
import type { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import type { McpAuthSession } from '@/modules/mcp/dto/mcp-auth-session.dto'
import { createBoardSchema, boardSlugSchema } from '@/modules/mcp/dto/board.dto'
import { drawBoardSchema } from '@/modules/mcp/dto/draw-board.dto'
import { requestUploadUrlSchema } from '@/modules/mcp/dto/request-upload-url.dto'
import { createPostSchema } from '@/modules/mcp/dto/create-post.dto'
import { deletePostSchema } from '@/modules/mcp/dto/delete-post.dto'
import { drawingGuide } from '@/modules/mcp/mcp-drawing-guide'
import { postGuide } from '@/modules/mcp/mcp-post-guide'
import type { AgentTool, ToolContext } from './agent-tool.types'

export const createPostToolDescription =
  'Create a post (note, old question, or exercise) authored by the authenticated UniShare user. ' +
  'Call read_me before the first create_post call in a task and follow its rules: ask ONE field ' +
  'at a time in order (title -> type -> description -> courseId from list_courses -> optional ' +
  'fields with skip option), when files are included the AI client must write a summary from ' +
  'their content (required, use 3–6 • lines), show it in the confirmation preview ' +
  'for the user to edit, then confirm with the user before calling this tool.'

function session(ctx: ToolContext): McpAuthSession {
  if (!ctx.mcpSession) throw new Error('This tool only runs on the MCP surface')
  return ctx.mcpSession
}

/**
 * The tools the MCP server has always offered, moved here unchanged (names, descriptions, schemas,
 * annotations and order) so the Assistant can share the list. MCP-only for now.
 */
export function mcpTools(repo: McpToolsService): AgentTool[] {
  const mcp = { surfaces: ['mcp'] as AgentTool['surfaces'] }
  return [
    {
      ...mcp,
      name: 'list_boards',
      kind: 'read',
      description: 'List boards owned by the authenticated UniShare user',
      input: z.object({}),
      annotations: { readOnlyHint: true },
      scopedBy: repo.listBoards,
      label: () => 'Listing boards…',
      run: (ctx) => repo.listBoards(session(ctx)),
    },
    {
      ...mcp,
      name: 'create_board',
      kind: 'write',
      description: 'Create a board owned by the authenticated UniShare user',
      input: createBoardSchema,
      scopedBy: repo.createBoard,
      label: () => 'Creating a board…',
      run: (ctx, input) => repo.createBoard(session(ctx), input),
    },
    {
      ...mcp,
      name: 'delete_board',
      kind: 'write',
      description: 'Permanently delete a board owned by the authenticated UniShare user',
      input: boardSlugSchema,
      annotations: { destructiveHint: true },
      scopedBy: repo.deleteBoard,
      label: () => 'Deleting a board…',
      run: (ctx, input) => repo.deleteBoard(session(ctx), input),
    },
    {
      ...mcp,
      name: 'get_board',
      kind: 'read',
      description:
        'Get existing elements, occupied canvas bounds, and suggested placement anchors for a board. Call this before adding elements to an existing board to avoid overlapping.',
      input: boardSlugSchema,
      annotations: { readOnlyHint: true },
      scopedBy: repo.getBoard,
      label: () => 'Reading a board…',
      run: (ctx, input) => repo.getBoard(session(ctx), input),
    },
    {
      ...mcp,
      name: 'draw_board',
      kind: 'write',
      description:
        'Draw a clear, labeled diagram. Before the first draw_board call in a task, you MUST call read_me and apply its rules. For existing boards, call get_board to check occupied space before adding more elements. Pass elements as a JSON-stringified array. Arrows accept points as relative [x, y] waypoints for orthogonal or bent routes; use endX/endY only for a straight arrow.',
      input: drawBoardSchema,
      scopedBy: repo.drawBoard,
      label: () => 'Drawing on a board…',
      run: (ctx, input) => repo.drawBoard(session(ctx), input),
    },
    {
      ...mcp,
      // No backing repository method and no scope requirement: always available.
      name: 'read_me',
      kind: 'read',
      description:
        'Read the UniShare MCP rules and best practices for creating posts and drawing diagrams. Call this before the first draw_board or create_post call in a task and follow the rules.',
      input: z.object({}),
      annotations: { readOnlyHint: true },
      label: () => 'Reading the rules…',
      run: async () => `${postGuide.trim()}\n\n---\n\n${drawingGuide.trim()}`,
    },
    {
      ...mcp,
      name: 'list_courses',
      kind: 'read',
      description:
        'List available courses in the authenticated user’s department (returns IDs, codes, names)',
      input: z.object({}),
      annotations: { readOnlyHint: true },
      scopedBy: repo.listCourses,
      label: () => 'Listing courses…',
      run: (ctx) => repo.listCourses(session(ctx)),
    },
    {
      ...mcp,
      name: 'request_upload_url',
      kind: 'write',
      description:
        "Get a presigned S3 upload URL for a post attachment. Use this for real files (PDFs, images, documents) instead of inlining them: PUT the file's raw bytes to the returned url yourself (e.g. via curl or an HTTP tool) with the same Content-Type, then pass the returned key plus the file's byte size into create_post's files array. Only use inline base64Data/textData in create_post for small (<500KB) text content when you have no way to make outbound HTTP requests.",
      input: requestUploadUrlSchema,
      scopedBy: repo.createUploadUrl,
      label: () => 'Preparing an upload…',
      run: (ctx, input) => repo.createUploadUrl(session(ctx), input),
    },
    {
      ...mcp,
      name: 'create_post',
      kind: 'write',
      description: createPostToolDescription,
      input: createPostSchema,
      scopedBy: repo.createPost,
      label: () => 'Creating a post…',
      run: (ctx, input) => repo.createPost(session(ctx), input),
    },
    {
      ...mcp,
      name: 'delete_post',
      kind: 'write',
      description: 'Delete a post authored by the authenticated UniShare user',
      input: deletePostSchema,
      annotations: { destructiveHint: true },
      scopedBy: repo.deletePost,
      label: () => 'Deleting a post…',
      run: (ctx, input) => repo.deletePost(session(ctx), input),
    },
  ]
}
