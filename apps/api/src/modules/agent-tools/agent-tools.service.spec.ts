import { NotFoundException } from '@nestjs/common'
import { z } from 'zod'
import { RequireScope } from '@/common/decorators/require-scope.decorator'
import { AgentToolsService } from './agent-tools.service'
import type { ToolContext } from './agent-tool.types'
import type { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import type { PostsService } from '@/modules/posts/posts.service'
import type { PostsRepository } from '@/modules/posts/posts.repository'
import type { CoursesService } from '@/modules/courses/courses.service'
import type { ExamsService } from '@/modules/exams/exams.service'
import type { CommentsService } from '@/modules/posts/comments/comments.service'
import type { PostRequestsService } from '@/modules/post-requests/post-requests.service'
import type { MyCoursesService } from '@/modules/my-courses/my-courses.service'
import { createBoardSchema, boardSlugSchema } from '@/modules/mcp/dto/board.dto'
import { drawBoardSchema } from '@/modules/mcp/dto/draw-board.dto'
import { requestUploadUrlSchema } from '@/modules/mcp/dto/request-upload-url.dto'
import { createPostSchema } from '@/modules/mcp/dto/create-post.dto'
import { deletePostSchema } from '@/modules/mcp/dto/delete-post.dto'

jest.mock('@/modules/mcp/mcp-tools.service', () => ({ McpToolsService: class {} }))
jest.mock('@/modules/posts/posts.service', () => ({ PostsService: class {} }))
jest.mock('@/modules/posts/posts.repository', () => ({ PostsRepository: class {} }))
jest.mock('@/modules/courses/courses.service', () => ({ CoursesService: class {} }))
jest.mock('@/modules/exams/exams.service', () => ({ ExamsService: class {} }))
jest.mock('@/modules/posts/comments/comments.service', () => ({ CommentsService: class {} }))
jest.mock('@/modules/post-requests/post-requests.service', () => ({
  PostRequestsService: class {},
}))

/** A fake McpToolsService whose methods carry the same scopes as the real one. */
class FakeMcpToolsService {
  @RequireScope('boards:read') async listBoards() {
    return ['board']
  }
  @RequireScope('boards:write') async createBoard() {}
  @RequireScope('boards:write') async deleteBoard() {}
  @RequireScope('boards:read') async getBoard() {}
  @RequireScope('boards:write') async drawBoard() {}
  @RequireScope('courses:read') async listCourses() {}
  @RequireScope('posts:write') async createUploadUrl() {}
  @RequireScope('posts:write') async createPost() {}
  @RequireScope('posts:write') async deletePost() {}
}

const ALL_SCOPES = 'openid boards:read boards:write courses:read posts:write'
const MCP_NAMES = [
  'list_boards',
  'create_board',
  'delete_board',
  'get_board',
  'draw_board',
  'read_me',
  'list_courses',
  'request_upload_url',
  'create_post',
  'delete_post',
]
const READ_NAMES = [
  'search_posts',
  'get_post',
  'explain_post',
  'list_my_courses',
  'list_my_exams',
  'list_saved_posts',
]
const WRITE_NAMES = [
  'comment_on_post',
  'react_to_post',
  'save_post',
  'unsave_post',
  'create_request',
]

const CTX: ToolContext = {
  user: { id: 'u1', role: 'STUDENT', departmentId: 'd1', enrollmentYear: 2026 },
  scope: { kind: 'university', universityId: 'k' },
}

describe('AgentToolsService', () => {
  let posts: Record<string, jest.Mock>
  let service: AgentToolsService

  beforeEach(() => {
    posts = {
      findOne: jest.fn(),
      searchPosts: jest.fn(),
      chatWithPost: jest.fn(),
      savePost: jest.fn(),
    }
    service = new AgentToolsService(
      new FakeMcpToolsService() as unknown as McpToolsService,
      posts as unknown as PostsService,
      { findSaved: jest.fn() } as unknown as PostsRepository,
      { findAll: jest.fn() } as unknown as CoursesService,
      { findInRange: jest.fn() } as unknown as ExamsService,
      { create: jest.fn() } as unknown as CommentsService,
      { create: jest.fn() } as unknown as PostRequestsService,
      { getForStudent: jest.fn() } as unknown as MyCoursesService,
    )
  })

  describe('MCP', () => {
    it('lists the same 10 MCP tools as before, in the same order, with the same schemas', () => {
      const tools = service.forMcp()

      expect(tools.map((t) => t.name)).toEqual(MCP_NAMES)
      const schema = (name: string) => tools.find((t) => t.name === name)?.input
      expect(schema('create_board')).toBe(createBoardSchema)
      expect(schema('delete_board')).toBe(boardSlugSchema)
      expect(schema('get_board')).toBe(boardSlugSchema)
      expect(schema('draw_board')).toBe(drawBoardSchema)
      expect(schema('request_upload_url')).toBe(requestUploadUrlSchema)
      expect(schema('create_post')).toBe(createPostSchema)
      expect(schema('delete_post')).toBe(deletePostSchema)
    })

    it('runs an MCP tool with the MCP session', async () => {
      const session = { userId: 'u1', scopes: ALL_SCOPES }
      const listBoards = service.forMcp().find((t) => t.name === 'list_boards')!
      await expect(listBoards.run({ ...CTX, mcpSession: session }, {})).resolves.toEqual(['board'])
    })
  })

  describe('Assistant', () => {
    it('offers the 6 read tools, the 5 write tools and point_at', () => {
      expect(service.forAssistant().map((t) => t.name)).toEqual([
        ...READ_NAMES,
        ...WRITE_NAMES,
        'point_at',
      ])
      expect(service.isWrite('point_at')).toBe(false)
      expect(WRITE_NAMES.every((name) => service.isWrite(name))).toBe(true)
      expect(READ_NAMES.some((name) => service.isWrite(name))).toBe(false)
    })

    it('describes each tool to Gemini with a JSON schema of its input', () => {
      const declarations = service.geminiDeclarations()
      expect(declarations.map((d) => d.name)).toEqual([...READ_NAMES, ...WRITE_NAMES, 'point_at'])
      for (const d of declarations) {
        expect(d.description).toBeTruthy()
        expect(d.parametersJsonSchema).toMatchObject({ type: 'object' })
      }
    })

    it('answers "unknown function" for a name it does not offer, MCP-only tools included', async () => {
      await expect(service.runForAssistant(CTX, 'drop_tables', {})).resolves.toEqual({
        result: { error: 'Unknown function: drop_tables' },
        sources: [],
      })
      await expect(service.runForAssistant(CTX, 'create_post', {})).resolves.toMatchObject({
        result: { error: 'Unknown function: create_post' },
      })
    })

    it('answers with the validation message for invalid input, without running the tool', async () => {
      const outcome = await service.runForAssistant(CTX, 'get_post', { postId: 42 })
      expect((outcome.result as { error: string }).error).toMatch(/^Invalid input/)
      expect(posts.findOne).not.toHaveBeenCalled()
    })

    it('turns a 404 from the scoped service into a "not found" result', async () => {
      posts.findOne.mockRejectedValue(new NotFoundException('Post not found'))
      await expect(service.runForAssistant(CTX, 'get_post', { postId: 'p9' })).resolves.toEqual({
        result: { error: 'Not found, or not visible to this student' },
        sources: [],
      })
    })

    it('points at a guide target without touching any data', async () => {
      const outcome = await service.runForAssistant(CTX, 'point_at', { target: 'share_note' })

      expect(outcome.point).toBe('share_note')
      expect(outcome.result).toEqual({ pointed: 'share_note' })
      expect(Object.values(posts).every((fn) => fn.mock.calls.length === 0)).toBe(true)
    })

    it('refuses to point at something that is not a guide target', async () => {
      const outcome = await service.runForAssistant(CTX, 'point_at', { target: 'delete_account' })

      expect(outcome.point).toBeUndefined()
      expect(outcome.result).toMatchObject({ error: expect.stringContaining('Invalid input') })
    })

    it('returns the tool result and the posts it used', async () => {
      posts.findOne.mockResolvedValue({
        id: 'p1',
        title: 'Week 1',
        type: 'NOTE',
        course: { code: 'CSC102', name: 'Intro' },
        files: [],
      })
      const outcome = await service.runForAssistant(CTX, 'get_post', { postId: 'p1' })
      expect(outcome.result).toMatchObject({ id: 'p1', title: 'Week 1' })
      expect(outcome.sources).toEqual([{ id: 'p1', title: 'Week 1' }])
    })
  })

  describe('write tools', () => {
    it('never runs a write tool from a function call', async () => {
      const outcome = await service.runForAssistant(CTX, 'save_post', { postId: 'p1' })
      expect(outcome.result).toEqual({
        error: 'save_post changes data and needs the student to confirm',
      })
      expect(posts.savePost).not.toHaveBeenCalled()
    })

    it('proposes a write: validated arguments and the card text, without running it', async () => {
      posts.findOne.mockResolvedValue({ id: 'p1', title: 'Week 1' })

      await expect(service.proposeWrite(CTX, 'save_post', { postId: 'p1' })).resolves.toEqual({
        ok: true,
        tool: 'save_post',
        args: { postId: 'p1' },
        summary: 'Save Week 1',
        targetType: 'post',
        targetId: 'p1',
      })
      expect(posts.savePost).not.toHaveBeenCalled()
    })

    it('refuses to propose with invalid arguments or for a post the student cannot see', async () => {
      await expect(service.proposeWrite(CTX, 'save_post', {})).resolves.toMatchObject({ ok: false })
      posts.findOne.mockRejectedValue(new NotFoundException())
      await expect(service.proposeWrite(CTX, 'save_post', { postId: 'p9' })).resolves.toEqual({
        ok: false,
        error: 'Not found, or not visible to this student',
      })
    })

    it('runs a confirmed write with the saved arguments', async () => {
      await service.runConfirmed(CTX, 'save_post', { postId: 'p1' })
      expect(posts.savePost).toHaveBeenCalledWith('p1', 'u1', CTX.scope)
    })

    it('refuses to run anything but a write tool as a confirmed action', async () => {
      await expect(service.runConfirmed(CTX, 'get_post', { postId: 'p1' })).rejects.toThrow()
    })
  })

  it('validates input with zod schemas', () => {
    for (const tool of service.forAssistant()) expect(tool.input).toBeInstanceOf(z.ZodType)
  })
})
