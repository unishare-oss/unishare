import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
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

const SURFACE_NAMES = ['practice_quiz', 'show_flashcards', 'ask_choice']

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
      practiceQuiz: jest.fn(),
      practiceFlashcards: jest.fn(),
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
    it('offers the 6 read tools, the 5 write tools, point_at and the 3 surface tools', () => {
      expect(service.forAssistant().map((t) => t.name)).toEqual([
        ...READ_NAMES,
        ...WRITE_NAMES,
        'point_at',
        ...SURFACE_NAMES,
      ])
      expect(SURFACE_NAMES.some((name) => service.isWrite(name))).toBe(false)
      expect(service.isWrite('point_at')).toBe(false)
      expect(WRITE_NAMES.every((name) => service.isWrite(name))).toBe(true)
      expect(READ_NAMES.some((name) => service.isWrite(name))).toBe(false)
    })

    it('describes each tool to Gemini with a JSON schema of its input', () => {
      const declarations = service.geminiDeclarations()
      expect(declarations.map((d) => d.name)).toEqual([
        ...READ_NAMES,
        ...WRITE_NAMES,
        'point_at',
        ...SURFACE_NAMES,
      ])
      for (const d of declarations) {
        expect(d.description).toBeTruthy()
        expect(d.parametersJsonSchema).toMatchObject({ type: 'object' })
      }
    })

    describe('confirm icons', () => {
      it('reads the icon from the saved arguments of a reaction', () => {
        expect(service.iconFor('react_to_post', { postId: 'p1', type: 'WOW' })).toBe('reaction:WOW')
      })

      it('gives no icon to a tool without one, an unknown tool, or arguments that do not parse', () => {
        expect(service.iconFor('save_post', { postId: 'p1' })).toBeUndefined()
        expect(service.iconFor('search_posts', {})).toBeUndefined()
        expect(service.iconFor('react_to_post', { postId: 'p1', type: 'ANGRY' })).toBeUndefined()
        expect(service.iconFor('react_to_post', null)).toBeUndefined()
      })
    })

    describe('editable cards', () => {
      it('fills in the editable fields from the saved arguments', () => {
        expect(service.editableFor('comment_on_post', { postId: 'p1', body: 'Thanks!' })).toEqual([
          expect.objectContaining({ key: 'body', label: 'Comment', value: 'Thanks!' }),
        ])
        expect(service.editableFor('save_post', { postId: 'p1' })).toEqual([])
        expect(service.editableFor('search_posts', {})).toEqual([])
      })

      it('merges the student’s edits, and refuses any field the tool does not mark editable', () => {
        expect(
          service.withEdits(
            'comment_on_post',
            { postId: 'p1', body: 'Thanks!' },
            { body: 'Thanks a lot!' },
          ),
        ).toEqual({ postId: 'p1', body: 'Thanks a lot!' })
        // The target of a write can't be changed from the card.
        expect(() =>
          service.withEdits('comment_on_post', { postId: 'p1', body: 'x' }, { postId: 'p9' }),
        ).toThrow(BadRequestException)
        expect(() =>
          service.withEdits('comment_on_post', { postId: 'p1', body: 'x' }, { body: 5 }),
        ).toThrow(BadRequestException)
      })

      it('drops a blanked optional field instead of sending it empty', () => {
        expect(
          service.withEdits(
            'create_request',
            { courseCode: 'CSC209', title: 'Notes', description: 'Week 5', courseId: 'c209' },
            { description: '   ' },
          ),
        ).toEqual({ courseCode: 'CSC209', title: 'Notes', courseId: 'c209' })
      })

      it('keeps the editable marks out of what Gemini is told', () => {
        const comment = service.geminiDeclarations().find((d) => d.name === 'comment_on_post')
        const text = JSON.stringify(comment?.parametersJsonSchema)
        expect(text).toContain('"maxLength":2000')
        expect(text).not.toContain('editable')
        expect(text).not.toContain('multiline')
      })
    })

    describe('surface tools', () => {
      const QUIZ = {
        messages: [
          { version: '1.0', createSurface: { surfaceId: 'practice-quiz' } },
          {
            version: '1.0',
            updateComponents: {
              surfaceId: 'practice-quiz',
              components: [{ id: 'question_0', component: 'Text', text: 'What is a stack?' }],
            },
          },
        ],
        answers: [{ correct: 1, correctLabel: 'LIFO', explanation: 'Last in, first out' }],
      }

      it('practice_quiz draws the post quiz and tells Gemini its questions, not its A2UI', async () => {
        posts.practiceQuiz.mockResolvedValue(QUIZ)

        const outcome = await service.runForAssistant(CTX, 'practice_quiz', {
          postId: 'p1',
          count: 2,
        })

        expect(posts.practiceQuiz).toHaveBeenCalledWith('p1', { count: 2 }, CTX.scope)
        expect(outcome.surface).toEqual({ kind: 'practice_quiz', ...QUIZ })
        expect(outcome.result).toEqual({
          shown: 'practice quiz',
          questions: [
            { question: 'What is a stack?', answer: 'LIFO', explanation: 'Last in, first out' },
          ],
          note: expect.any(String),
        })
        expect(JSON.stringify(outcome.result)).not.toContain('updateComponents')
      })

      it('practice_quiz says why when the post has no summary, and draws nothing', async () => {
        posts.practiceQuiz.mockRejectedValue(new BadRequestException('no summary'))

        const outcome = await service.runForAssistant(CTX, 'practice_quiz', { postId: 'p1' })

        expect(outcome.surface).toBeUndefined()
        expect(outcome.result).toEqual({ error: expect.stringMatching(/no AI summary/) })
      })

      it('practice_quiz says so, and draws nothing, when the questions could not be written', async () => {
        posts.practiceQuiz.mockRejectedValue(new BadGatewayException('Could not generate'))

        const outcome = await service.runForAssistant(CTX, 'practice_quiz', { postId: 'p1' })

        expect(outcome.surface).toBeUndefined()
        expect(outcome.result).toEqual({ error: expect.stringMatching(/could not be written/) })
      })

      it('practice_quiz follows FEATURE_AI_CHAT', async () => {
        const off = new AgentToolsService(
          new FakeMcpToolsService() as unknown as McpToolsService,
          posts as unknown as PostsService,
          { findSaved: jest.fn() } as unknown as PostsRepository,
          { findAll: jest.fn() } as unknown as CoursesService,
          { findInRange: jest.fn() } as unknown as ExamsService,
          { create: jest.fn() } as unknown as CommentsService,
          { create: jest.fn() } as unknown as PostRequestsService,
          { getForStudent: jest.fn() } as unknown as MyCoursesService,
          { isEnabled: () => false } as never,
        )

        const outcome = await off.runForAssistant(CTX, 'practice_quiz', { postId: 'p1' })

        expect(posts.practiceQuiz).not.toHaveBeenCalled()
        expect(outcome.surface).toBeUndefined()
      })

      describe('show_flashcards', () => {
        const SET = {
          title: 'Week 1: Stacks',
          cards: [
            { front: 'What is a stack?', back: 'Last in, first out' },
            { front: 'What is a queue?', back: 'First in, first out' },
          ],
        }

        it('asks the server for cards about the post, so Gemini does not have to write them', async () => {
          posts.practiceFlashcards.mockResolvedValue(SET)

          const outcome = await service.runForAssistant(CTX, 'show_flashcards', {
            postId: 'p1',
            count: 4,
          })

          expect(posts.practiceFlashcards).toHaveBeenCalledWith('p1', { count: 4 }, CTX.scope)
          expect(outcome.surface?.kind).toBe('flashcards')
          expect(outcome.surface?.answers).toEqual(['Last in, first out', 'First in, first out'])
        })

        it('tells Gemini what the cards cover, not their answers', async () => {
          posts.practiceFlashcards.mockResolvedValue(SET)

          const outcome = await service.runForAssistant(CTX, 'show_flashcards', { postId: 'p1' })

          expect(outcome.result).toEqual({
            shown: 'flashcards',
            title: 'Week 1: Stacks',
            count: 2,
            fronts: ['What is a stack?', 'What is a queue?'],
            note: expect.any(String),
          })
          expect(JSON.stringify(outcome.result)).not.toContain('Last in, first out')
        })

        it('no longer takes cards from Gemini: only a post and a count', async () => {
          const outcome = await service.runForAssistant(CTX, 'show_flashcards', {
            title: 'Stacks',
            cards: [{ front: 'Q?', back: 'A' }],
          })

          expect(posts.practiceFlashcards).not.toHaveBeenCalled()
          expect(outcome.surface).toBeUndefined()
          expect(outcome.result).toEqual({ error: expect.stringMatching(/Invalid input/) })
        })

        it('cuts a long post title to fit the caption instead of refusing the set', async () => {
          posts.practiceFlashcards.mockResolvedValue({ ...SET, title: 'T'.repeat(300) })

          const outcome = await service.runForAssistant(CTX, 'show_flashcards', { postId: 'p1' })

          const caption = JSON.stringify(outcome.surface?.messages).match(
            /"id":"title","component":"Text","text":"(T+)"/,
          )
          expect(caption?.[1]).toHaveLength(80)
        })

        it.each([
          ['has no AI summary', new BadRequestException('no summary'), /no AI summary/],
          [
            'could not be written',
            new BadGatewayException('Could not generate flashcards'),
            /could not be written/,
          ],
          [
            'is unavailable',
            new ServiceUnavailableException('AI service not configured'),
            /unavailable/,
          ],
        ])('says so, and draws nothing, when the post %s', async (_name, error, message) => {
          posts.practiceFlashcards.mockRejectedValue(error)

          const outcome = await service.runForAssistant(CTX, 'show_flashcards', { postId: 'p1' })

          expect(outcome.surface).toBeUndefined()
          expect(outcome.result).toEqual({ error: expect.stringMatching(message) })
        })

        it('is switched off with the post AI chat (FEATURE_AI_CHAT)', async () => {
          const off = new AgentToolsService(
            new FakeMcpToolsService() as unknown as McpToolsService,
            posts as unknown as PostsService,
            { findSaved: jest.fn() } as unknown as PostsRepository,
            { findAll: jest.fn() } as unknown as CoursesService,
            { findInRange: jest.fn() } as unknown as ExamsService,
            { create: jest.fn() } as unknown as CommentsService,
            { create: jest.fn() } as unknown as PostRequestsService,
            { getForStudent: jest.fn() } as unknown as MyCoursesService,
            { isEnabled: () => false } as never,
          )

          const outcome = await off.runForAssistant(CTX, 'show_flashcards', { postId: 'p1' })

          expect(posts.practiceFlashcards).not.toHaveBeenCalled()
          expect(outcome.surface).toBeUndefined()
        })

        it('is a read function: it changes nothing, so it needs no confirmation', () => {
          expect(service.isWrite('show_flashcards')).toBe(false)
        })
      })

      it('ask_choice draws one button per option, and refuses repeated options', async () => {
        const outcome = await service.runForAssistant(CTX, 'ask_choice', {
          question: 'Which course?',
          options: ['CSC102', 'CSC209'],
        })
        expect(outcome.surface?.kind).toBe('choice')
        expect(outcome.surface?.answers).toEqual(['CSC102', 'CSC209'])

        const repeated = await service.runForAssistant(CTX, 'ask_choice', {
          question: 'Which course?',
          options: ['CSC102', 'CSC102'],
        })
        expect(repeated.surface).toBeUndefined()
        expect(repeated.result).toEqual({ error: expect.stringMatching(/different/) })
      })

      it('point_at still points, and the surface tools do not', async () => {
        const pointed = await service.runForAssistant(CTX, 'point_at', { target: 'calendar' })
        expect(pointed.point).toBe('calendar')
        const choice = await service.runForAssistant(CTX, 'ask_choice', {
          question: 'Which?',
          options: ['A', 'B'],
        })
        expect(choice.point).toBeUndefined()
      })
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
        confirmLabel: 'Save post',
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
