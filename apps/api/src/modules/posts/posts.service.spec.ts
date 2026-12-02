import { Test, TestingModule } from '@nestjs/testing'
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  IngestStatus,
  PostPublicationStatus,
  PostStatus,
  PostType,
  Prisma,
  UserRole,
  LinkCopyStatus,
} from '@/generated/prisma/client'
import { PrismaService } from '@/prisma/prisma.service'
import { PostsService } from './posts.service'
import { PostsRepository } from './posts.repository'
import { NotificationsService } from '../notifications/notifications.service'
import { FollowsService } from '../follows/follows.service'
import { TagsService } from '../tags/tags.service'
import { AiSummaryService } from '../ai-summary/ai-summary.service'
import { EmbeddingService } from '../ai/embedding/embedding.service'
import { AuditService } from '../audit/audit.service'
import { UniversityScope } from '@/common/university-scope'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  POST_CREATED_LINK_COPY_EVENT,
  POST_UPDATED_LINK_COPY_EVENT,
} from '../link-copies/link-copies.constants'

const PDF = 'application/pdf'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const IMAGE = 'image/png'

const ALL: UniversityScope = { kind: 'all' }
const U1: UniversityScope = { kind: 'university', universityId: 'u1' }
const NONE: UniversityScope = { kind: 'none' }
const IN_U1 = { course: { department: { faculty: { universityId: 'u1' } } } }

const chatDto = { messages: [{ role: 'user' as const, content: 'What is this about?' }] }

const UNSUPPORTED_RESULT = {
  state: 'unsupported',
  indexedChunks: 0,
  supportedFiles: 0,
  readyFiles: 0,
}

describe('PostsService', () => {
  let service: PostsService
  let prismaMock: any
  let embeddingMock: { enabled: boolean }
  let tagsMock: { findOrCreate: jest.Mock }
  let repoMock: any
  let notificationsMock: { notifyPostStatus: jest.Mock; notifyFollowersNewPost: jest.Mock }
  let followsMock: { getFollowers: jest.Mock }
  let aiSummaryMock: {
    chatWithPost: jest.Mock
    chatWithPostStream: jest.Mock
    generateQuizQuestions: jest.Mock
    generateFlashcards: jest.Mock
    generateAndStoreSuggestions: jest.Mock
    summarizePost: jest.Mock
  }
  let eventEmitterMock: { emit: jest.Mock; emitAsync: jest.Mock }

  beforeEach(async () => {
    prismaMock = {
      post: { findFirst: jest.fn() },
      $transaction: jest.fn(),
      $queryRaw: jest.fn(),
      postChunk: { count: jest.fn().mockResolvedValue(0) },
    }
    embeddingMock = { enabled: true }
    aiSummaryMock = {
      chatWithPost: jest.fn().mockResolvedValue({ reply: 'ok' }),
      chatWithPostStream: jest.fn().mockResolvedValue([]),
      generateQuizQuestions: jest.fn(),
      generateFlashcards: jest.fn(),
      generateAndStoreSuggestions: jest.fn().mockResolvedValue([]),
      summarizePost: jest.fn(),
    }
    repoMock = {
      findAll: jest.fn().mockResolvedValue({ items: [] }),
      findById: jest.fn(),
      findInScope: jest.fn(),
      findByShortCode: jest.fn(),
      findIdInScope: jest.fn(),
      findSaved: jest.fn(),
      findByIds: jest.fn().mockResolvedValue([]),
      savePost: jest.fn(),
      clearSummary: jest.fn().mockResolvedValue(undefined),
      toggleReaction: jest.fn(),
      recordView: jest.fn().mockResolvedValue(undefined),
      update: jest.fn(),
      updateStatus: jest.fn().mockResolvedValue({ id: 'p2' }),
    }
    notificationsMock = { notifyPostStatus: jest.fn(), notifyFollowersNewPost: jest.fn() }
    followsMock = { getFollowers: jest.fn().mockResolvedValue([]) }
    eventEmitterMock = { emit: jest.fn(), emitAsync: jest.fn().mockResolvedValue([]) }
    tagsMock = { findOrCreate: jest.fn().mockResolvedValue({ id: 'tag-1' }) }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: PostsRepository, useValue: repoMock },
        { provide: NotificationsService, useValue: notificationsMock },
        { provide: FollowsService, useValue: followsMock },
        { provide: TagsService, useValue: tagsMock },
        { provide: PrismaService, useValue: prismaMock },
        { provide: AiSummaryService, useValue: aiSummaryMock },
        { provide: EmbeddingService, useValue: embeddingMock },
        { provide: AuditService, useValue: { record: jest.fn() } },
        { provide: EventEmitter2, useValue: eventEmitterMock },
      ],
    }).compile()

    service = module.get<PostsService>(PostsService)
  })

  describe('getAiIndexStatus', () => {
    function givenFiles(files: { mimeType: string; ingestStatus: IngestStatus }[]) {
      prismaMock.post.findFirst.mockResolvedValue({
        publicationStatus: PostPublicationStatus.PUBLISHED,
        status: PostStatus.APPROVED,
        files,
      })
    }

    it('throws when the post does not exist', async () => {
      prismaMock.post.findFirst.mockResolvedValue(null)

      await expect(service.getAiIndexStatus('nope', ALL)).rejects.toThrow(NotFoundException)
    })

    it('reports ready when every supported file is READY', async () => {
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.READY },
        { mimeType: DOCX, ingestStatus: IngestStatus.READY },
      ])
      prismaMock.postChunk.count.mockResolvedValue(120)

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result).toEqual({
        state: 'ready',
        indexedChunks: 120,
        supportedFiles: 2,
        readyFiles: 2,
      })
    })

    it('reports preparing while any supported file is PENDING or PROCESSING', async () => {
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.READY },
        { mimeType: PDF, ingestStatus: IngestStatus.PROCESSING },
        { mimeType: DOCX, ingestStatus: IngestStatus.PENDING },
      ])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result.state).toBe('preparing')
      expect(result.supportedFiles).toBe(3)
      expect(result.readyFiles).toBe(1)
    })

    it('reports the live chunk count while preparing', async () => {
      givenFiles([{ mimeType: PDF, ingestStatus: IngestStatus.PROCESSING }])
      prismaMock.postChunk.count.mockResolvedValue(32)

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result).toEqual({
        state: 'preparing',
        indexedChunks: 32,
        supportedFiles: 1,
        readyFiles: 0,
      })
      expect(prismaMock.postChunk.count).toHaveBeenCalledWith({ where: { postId: 'post-1' } })
    })

    it('reports unsupported when the post has no supported files at all', async () => {
      givenFiles([
        { mimeType: IMAGE, ingestStatus: IngestStatus.UNSUPPORTED },
        { mimeType: 'text/plain', ingestStatus: IngestStatus.PENDING },
      ])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result).toEqual({
        state: 'unsupported',
        indexedChunks: 0,
        supportedFiles: 0,
        readyFiles: 0,
      })
      // No point running a count query for a post that can never have chunks.
      expect(prismaMock.postChunk.count).not.toHaveBeenCalled()
    })

    it('reports unsupported when the post has no files at all', async () => {
      givenFiles([])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result.state).toBe('unsupported')
    })

    it('reports failed only when every supported file FAILED', async () => {
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.FAILED },
        { mimeType: DOCX, ingestStatus: IngestStatus.FAILED },
      ])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result.state).toBe('failed')
      expect(result.readyFiles).toBe(0)
    })

    it('reports preparing when some failed but others are still in flight', async () => {
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.FAILED },
        { mimeType: DOCX, ingestStatus: IngestStatus.PENDING },
      ])

      const result = await service.getAiIndexStatus('post-1', ALL)

      // One failed file among several must not present as a total failure.
      expect(result.state).toBe('preparing')
    })

    it('reports ready — not failed — when indexing settled with a mix of READY and FAILED', async () => {
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.READY },
        { mimeType: DOCX, ingestStatus: IngestStatus.FAILED },
      ])
      prismaMock.postChunk.count.mockResolvedValue(44)

      const result = await service.getAiIndexStatus('post-1', ALL)

      // Nothing is left in flight, so this must settle rather than poll forever, and
      // retrieval genuinely works for the file that succeeded.
      expect(result.state).toBe('ready')
      expect(result.readyFiles).toBe(1)
      expect(result.supportedFiles).toBe(2)
    })

    it('does not sit on preparing when the only supported file is UNSUPPORTED', async () => {
      givenFiles([{ mimeType: PDF, ingestStatus: IngestStatus.UNSUPPORTED }])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result.state).toBe('failed')
    })

    it('ignores files whose mime type cannot be indexed when deciding state', async () => {
      // A PNG sits at PENDING forever: ingestFile early-returns for unsupported mime types and
      // the migration backfilled every row to PENDING. Aggregating over post.files instead of
      // `supported` would read that as 'preparing' and poll forever.
      givenFiles([
        { mimeType: PDF, ingestStatus: IngestStatus.READY },
        { mimeType: IMAGE, ingestStatus: IngestStatus.PENDING },
      ])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result.state).toBe('ready')
      expect(result.supportedFiles).toBe(1)
      expect(result.readyFiles).toBe(1)
    })

    it('reports unsupported when embedding is disabled, so it never polls forever', async () => {
      // Embedding off is a supported mode. ingestFile returns before writing a status and the
      // recovery sweep skips too, so every row stays PENDING permanently -- 'preparing' would
      // be a lie that never resolves.
      embeddingMock.enabled = false
      givenFiles([{ mimeType: PDF, ingestStatus: IngestStatus.PENDING }])

      const result = await service.getAiIndexStatus('post-1', ALL)

      expect(result).toEqual(UNSUPPORTED_RESULT)
      // Short-circuits before touching the database at all.
      expect(prismaMock.post.findFirst).not.toHaveBeenCalled()
      expect(prismaMock.postChunk.count).not.toHaveBeenCalled()
    })

    it.each([
      ['a draft', PostPublicationStatus.DRAFT, PostStatus.APPROVED],
      ['an unapproved post', PostPublicationStatus.PUBLISHED, PostStatus.PENDING],
    ])(
      'reports unsupported for %s, because chatWithPost would 403',
      async (_label, publicationStatus, status) => {
        prismaMock.post.findFirst.mockResolvedValue({
          publicationStatus,
          status,
          files: [{ mimeType: PDF, ingestStatus: IngestStatus.PENDING }],
        })

        const result = await service.getAiIndexStatus('post-1', ALL)

        // The notice must not say "you can ask questions now" when every send returns 403.
        expect(result).toEqual(UNSUPPORTED_RESULT)
        expect(prismaMock.postChunk.count).not.toHaveBeenCalled()
      },
    )
  })

  describe('findOne link copies', () => {
    it('hides released copies and copies whose link left the post', async () => {
      const url = 'https://example.com/live.pdf'
      const live = { id: 'live', url, status: LinkCopyStatus.FAILED, fileId: null }
      repoMock.findInScope.mockResolvedValue({
        id: 'p1',
        externalUrl: null,
        description: `${url}?utm_source=share`,
        linkCopies: [
          live,
          { id: 'released', url, status: LinkCopyStatus.COPIED, fileId: null },
          { id: 'removed', url: 'https://example.com/removed.pdf', status: 'FAILED', fileId: null },
        ],
      })

      await expect(service.findOne('p1', ALL)).resolves.toMatchObject({ linkCopies: [live] })
    })
  })

  describe('update', () => {
    it('publishes the old and saved URLs after the owner edits a link', async () => {
      const before = { description: 'Notes', externalUrl: 'https://example.com/old.pdf' }
      const after = { ...before, externalUrl: null }
      const post = { id: 'post-1', type: PostType.NOTE, isOwner: true }
      repoMock.findInScope.mockResolvedValue({ ...post, ...before })
      repoMock.update.mockResolvedValue({ post: { ...post, ...after }, authorId: 'user-1' })

      await service.update(post.id, { externalUrl: '' }, 'user-1', ALL)

      expect(eventEmitterMock.emitAsync).toHaveBeenCalledWith(
        POST_UPDATED_LINK_COPY_EVENT,
        { id: post.id, authorId: 'user-1' },
        before,
        after,
      )
    })

    it('emits no link-copy event when the link and description are unchanged', async () => {
      const same = { description: 'Notes', externalUrl: 'https://example.com/a.pdf' }
      const post = { id: 'post-1', type: PostType.NOTE, isOwner: true }
      repoMock.findInScope.mockResolvedValue({ ...post, ...same })
      repoMock.update.mockResolvedValue({ post: { ...post, ...same }, authorId: 'user-1' })

      await service.update(post.id, { title: 'New title' }, 'user-1', ALL)

      expect(eventEmitterMock.emitAsync).not.toHaveBeenCalled()
    })

    it('still refuses a non-owner, even an admin', async () => {
      repoMock.findInScope.mockResolvedValue({ id: 'post-1', type: PostType.NOTE, isOwner: false })

      await expect(service.update('post-1', { title: 'x' }, 'admin', ALL)).rejects.toThrow(
        'You do not own this post',
      )
      expect(repoMock.update).not.toHaveBeenCalled()
    })

    it('stamps editedAt when the owner edits the post', async () => {
      const post = { id: 'post-1', type: PostType.NOTE, isOwner: true }
      repoMock.findInScope.mockResolvedValue(post)
      repoMock.findById.mockResolvedValue(post)
      repoMock.update.mockResolvedValue({ post, authorId: 'user-1' })

      await service.update('post-1', { title: 'New title' }, 'user-1', ALL)

      expect(repoMock.update).toHaveBeenCalledWith(
        'post-1',
        expect.objectContaining({ title: 'New title', editedAt: expect.any(Date) }),
        { id: 'user-1' },
      )
    })
  })

  describe('university scope', () => {
    it('findAll combines the scope with the existing filters in AND', async () => {
      await service.findAll({ departmentId: 'd1' } as any, U1, { id: 'user-1' })

      const [where] = repoMock.findAll.mock.calls[0]
      expect(where.AND).toHaveLength(2)
      expect(where.AND[0]).toMatchObject({ course: { departmentId: 'd1' } })
      expect(where.AND[1]).toEqual(IN_U1)
    })

    it('findAll for a member with no university matches no post', async () => {
      await service.findAll({} as any, NONE, { id: 'user-1' })

      const [where] = repoMock.findAll.mock.calls[0]
      expect(where.AND[1]).toEqual({ course: { id: { in: [] } } })
    })

    it('getSavedPosts passes the scope to the repository', async () => {
      await service.getSavedPosts('user-1', U1, {} as any)

      expect(repoMock.findSaved).toHaveBeenCalledWith({ id: 'user-1' }, U1, {})
    })

    it('findOne answers 404 for a post outside the scope', async () => {
      repoMock.findInScope.mockResolvedValue(null)

      await expect(service.findOne('p2', U1, { id: 'user-1' })).rejects.toThrow(NotFoundException)
      expect(repoMock.findInScope).toHaveBeenCalledWith('p2', U1, { id: 'user-1' })
      expect(repoMock.recordView).not.toHaveBeenCalled()
    })

    it('findOne records a view for the viewer unless told not to', async () => {
      repoMock.findInScope.mockResolvedValue({ id: 'p1', linkCopies: [] })

      await service.findOne('p1', U1, { id: 'user-1' })
      expect(repoMock.recordView).toHaveBeenCalledWith('p1', 'user-1')

      repoMock.recordView.mockClear()
      await service.findOne('p1', U1, { id: 'user-1' }, { recordView: false })
      expect(repoMock.recordView).not.toHaveBeenCalled()
    })

    it('findOne answers 404 to a member with no university', async () => {
      repoMock.findInScope.mockResolvedValue(null)

      await expect(service.findOne('p1', NONE, { id: 'user-1' })).rejects.toThrow(NotFoundException)
      expect(repoMock.findInScope).toHaveBeenCalledWith('p1', NONE, { id: 'user-1' })
    })

    it('findByShortCode answers 404 for a post outside the scope', async () => {
      repoMock.findByShortCode.mockResolvedValue(null)

      await expect(service.findByShortCode('abc', U1)).rejects.toThrow(NotFoundException)
      expect(repoMock.findByShortCode).toHaveBeenCalledWith('abc', U1, undefined)
    })

    it('assertPostInScope answers 404 for a post outside the scope', async () => {
      repoMock.findIdInScope.mockResolvedValue(null)

      await expect(service.assertPostInScope('p2', U1)).rejects.toThrow(NotFoundException)
      expect(repoMock.findIdInScope).toHaveBeenCalledWith('p2', U1)
    })

    it('savePost answers 404 for a post outside the scope and saves nothing', async () => {
      repoMock.findIdInScope.mockResolvedValue(null)

      await expect(service.savePost('p2', 'user-1', U1)).rejects.toThrow(NotFoundException)
      expect(repoMock.findIdInScope).toHaveBeenCalledWith('p2', U1)
      expect(repoMock.savePost).not.toHaveBeenCalled()
    })

    it('toggleReaction answers 404 for a post outside the scope and returns no post', async () => {
      repoMock.findIdInScope.mockResolvedValue(null)

      await expect(
        service.toggleReaction('p2', { type: 'LIKE' } as any, 'user-1', U1),
      ).rejects.toThrow(NotFoundException)
      expect(repoMock.findIdInScope).toHaveBeenCalledWith('p2', U1)
      expect(repoMock.toggleReaction).not.toHaveBeenCalled()
    })

    it.each([
      ['update', (s: PostsService) => s.update('p2', { title: 'x' }, 'user-1', U1)],
      ['remove', (s: PostsService) => s.remove('p2', 'user-1', UserRole.STUDENT, U1)],
      [
        'regenerateSummary',
        (s: PostsService) => s.regenerateSummary('p2', 'user-1', UserRole.STUDENT, U1),
      ],
    ])('%s answers 404, not 403, for a post outside the scope', async (_name, call) => {
      repoMock.findInScope.mockResolvedValue(null)

      await expect(call(service)).rejects.toThrow(NotFoundException)
      expect(repoMock.findInScope).toHaveBeenCalledWith('p2', U1, expect.any(Object))
      expect(repoMock.update).not.toHaveBeenCalled()
      expect(aiSummaryMock.summarizePost).not.toHaveBeenCalled()
    })

    describe.each([
      [
        'chatWithPost',
        (s: PostsService, scope: UniversityScope) => s.chatWithPost('p2', chatDto, scope),
      ],
      [
        'chatWithPostStream',
        (s: PostsService, scope: UniversityScope) => s.chatWithPostStream('p2', chatDto, scope),
      ],
    ])('%s', (name, call) => {
      const aiCall = () => aiSummaryMock[name as keyof typeof aiSummaryMock]

      it('answers 404 for a post outside the university and makes no AI call', async () => {
        prismaMock.post.findFirst.mockResolvedValue(null)

        await expect(call(service, U1)).rejects.toThrow(NotFoundException)
        expect(prismaMock.post.findFirst.mock.calls[0][0].where).toEqual({
          id: 'p2',
          deletedAt: null,
          AND: [IN_U1],
        })
        expect(aiCall()).not.toHaveBeenCalled()
      })

      it('answers 404 to a member with no university and makes no AI call', async () => {
        prismaMock.post.findFirst.mockResolvedValue(null)

        await expect(call(service, NONE)).rejects.toThrow(NotFoundException)
        expect(prismaMock.post.findFirst.mock.calls[0][0].where.AND).toEqual([
          { course: { id: { in: [] } } },
        ])
        expect(aiCall()).not.toHaveBeenCalled()
      })

      it("lets an admin chat with any university's post", async () => {
        prismaMock.post.findFirst.mockResolvedValue({
          id: 'p2',
          publicationStatus: PostPublicationStatus.PUBLISHED,
          status: PostStatus.APPROVED,
        })

        await call(service, ALL)

        expect(prismaMock.post.findFirst.mock.calls[0][0].where.AND).toEqual([{}])
        expect(aiCall()).toHaveBeenCalledWith('p2', chatDto.messages)
      })
    })

    it('getAiIndexStatus looks the post up inside the scope', async () => {
      prismaMock.post.findFirst.mockResolvedValue(null)

      await expect(service.getAiIndexStatus('p2', U1)).rejects.toThrow(NotFoundException)
      expect(prismaMock.post.findFirst.mock.calls[0][0].where).toEqual({
        id: 'p2',
        deletedAt: null,
        AND: [IN_U1],
      })
    })

    describe('searchPosts', () => {
      const sqlOf = (call: unknown[]) => {
        const [strings, ...values] = call as [TemplateStringsArray, ...unknown[]]
        return Prisma.sql(strings, ...values)
      }

      beforeEach(() => {
        prismaMock.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ count: 0n }])
      })

      it('joins department and faculty and filters by the university in both queries', async () => {
        await service.searchPosts('calc', U1)

        expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(2)
        for (const call of prismaMock.$queryRaw.mock.calls) {
          const query = sqlOf(call)
          expect(query.sql).toContain('JOIN "department" d ON d.id = c."departmentId"')
          expect(query.sql).toContain('JOIN "faculty" f ON f.id = d."facultyId"')
          expect(query.sql).toContain('AND f."universityId" = ?')
          expect(query.values).toContain('u1')
        }
      })

      it('skips the join for an admin', async () => {
        await service.searchPosts('calc', ALL)

        for (const call of prismaMock.$queryRaw.mock.calls) {
          const query = sqlOf(call)
          expect(query.sql).not.toContain('"faculty"')
          expect(query.sql).not.toContain('universityId')
        }
      })

      it('keeps one course in both queries when a course code is given', async () => {
        await service.searchPosts('calc', U1, 8, 1, 'CSC165')

        for (const call of prismaMock.$queryRaw.mock.calls) {
          const query = sqlOf(call)
          expect(query.sql).toContain('AND UPPER(c.code) = ?')
          expect(query.values).toContain('CSC165')
        }
      })

      it('searches every course when no course code is given', async () => {
        await service.searchPosts('calc', U1)

        for (const call of prismaMock.$queryRaw.mock.calls) {
          expect(sqlOf(call).sql).not.toContain('UPPER(c.code)')
        }
      })

      it('returns an empty page without querying for a member with no university', async () => {
        const result = await service.searchPosts('calc', NONE, 20, 1)

        expect(result).toEqual({ results: [], total: 0, page: 1, limit: 20 })
        expect(prismaMock.$queryRaw).not.toHaveBeenCalled()
      })
    })
  })

  describe('moderation in scope', () => {
    const moderator = { id: 'mod-1', role: UserRole.MODERATOR }
    const approve = { status: PostStatus.APPROVED } as const

    it.each([
      ['another university', U1],
      ['no university', NONE],
    ])(
      'updateStatus answers 404 to a moderator with %s and changes nothing',
      async (_name, scope) => {
        repoMock.findInScope.mockResolvedValue(null)

        await expect(service.updateStatus('p2', approve, scope, moderator)).rejects.toThrow(
          NotFoundException,
        )
        expect(repoMock.findInScope).toHaveBeenCalledWith('p2', scope, moderator)
        expect(repoMock.updateStatus).not.toHaveBeenCalled()
        expect(notificationsMock.notifyPostStatus).not.toHaveBeenCalled()
        expect(aiSummaryMock.summarizePost).not.toHaveBeenCalled()
      },
    )

    it("lets an admin approve any university's post", async () => {
      const admin = { id: 'admin-1', role: UserRole.ADMIN }
      repoMock.findInScope.mockResolvedValue({
        id: 'p2',
        authorId: 'author-1',
        title: 'T',
        status: PostStatus.PENDING,
        author: { name: 'A' },
      })

      await service.updateStatus('p2', approve, ALL, admin)

      expect(repoMock.findInScope).toHaveBeenCalledWith('p2', ALL, admin)
      expect(repoMock.updateStatus).toHaveBeenCalledWith('p2', PostStatus.APPROVED, admin)
      expect(aiSummaryMock.summarizePost).toHaveBeenCalledWith('p2')
    })

    it('skips the summary LLM after approval when a summary already exists', async () => {
      const summaryPrisma = {
        post: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'p2',
            summary: 'Client supplied summary',
            files: [{ key: 'k.pdf', mimeType: PDF }],
            tags: [],
          }),
          update: jest.fn(),
        },
        postChunk: { findMany: jest.fn() },
        file: { count: jest.fn() },
      }
      const llm = { enabled: true, chat: jest.fn() }
      const summaryService = new AiSummaryService(
        summaryPrisma as never,
        {} as never,
        llm as never,
        {} as never,
        { enabled: true } as never,
        {} as never,
      )
      const summarizePost = jest.fn(summaryService.summarizePost.bind(summaryService))
      aiSummaryMock.summarizePost = summarizePost
      repoMock.findInScope.mockResolvedValue({
        id: 'p2',
        authorId: 'author-1',
        title: 'T',
        status: PostStatus.PENDING,
        summary: 'Client supplied summary',
        author: { name: 'A' },
      })

      await service.updateStatus('p2', approve, ALL, { id: 'mod-1', role: UserRole.MODERATOR })
      await new Promise((resolve) => setImmediate(resolve))

      expect(summarizePost).toHaveBeenCalledWith('p2')
      expect(summaryPrisma.post.findUnique).toHaveBeenCalled()
      expect(llm.chat).not.toHaveBeenCalled()
      expect(summaryPrisma.post.update).not.toHaveBeenCalled()
    })

    it.each([
      ['tagPost', (s: PostsService) => s.tagPost('p2', ['x'], 'mod-1', UserRole.MODERATOR, U1)],
      ['untagPost', (s: PostsService) => s.untagPost('p2', 't1', 'mod-1', UserRole.MODERATOR, U1)],
    ])("%s answers 404 to a moderator for another university's post", async (_name, call) => {
      repoMock.findInScope.mockResolvedValue(null)

      await expect(call(service)).rejects.toThrow(NotFoundException)
      expect(repoMock.findInScope).toHaveBeenCalledWith('p2', U1)
    })
  })

  describe('create in scope', () => {
    it('requests link copies only after post tags are applied', async () => {
      const order: string[] = []
      repoMock.findCourseDepartmentInScope = jest
        .fn()
        .mockResolvedValue({ id: 'c1', departmentId: 'd1' })
      repoMock.create = jest.fn().mockResolvedValue({ id: 'p2' })
      tagsMock.findOrCreate.mockImplementation(async () => {
        order.push('tag')
        return { id: 'tag-1' }
      })
      prismaMock.$transaction.mockImplementation(async (callback) =>
        callback({
          postTag: {
            deleteMany: jest.fn(),
            createMany: jest.fn().mockImplementation(async () => order.push('applied')),
          },
        }),
      )
      eventEmitterMock.emit.mockImplementation(() => order.push('event'))

      await service.create(
        { courseId: 'c1', title: 'T', type: PostType.NOTE, tags: ['math'] } as never,
        'u1',
        'd1',
        U1,
      )

      expect(order).toEqual(['tag', 'applied', 'event'])
    })

    it('passes summary metadata through the post creation path', async () => {
      const summarizedAt = new Date('2026-11-17T00:00:00.000Z')
      repoMock.findCourseDepartmentInScope = jest
        .fn()
        .mockResolvedValue({ id: 'c1', departmentId: 'd1' })
      repoMock.create = jest.fn().mockResolvedValue({ id: 'p2' })

      await service.create(
        { courseId: 'c1', title: 'T', type: PostType.NOTE } as never,
        'u1',
        'd1',
        U1,
        { summary: 'Client summary', summarizedAt },
      )

      expect(repoMock.create).toHaveBeenCalledWith(
        expect.objectContaining({ summary: 'Client summary', summarizedAt }),
        { id: 'u1' },
      )
      expect(eventEmitterMock.emit).toHaveBeenCalledWith(
        POST_CREATED_LINK_COPY_EVENT,
        expect.objectContaining({ id: 'p2', authorId: 'u1' }),
      )
    })

    it("gives 404 for another university's course, before the department check", async () => {
      repoMock.findCourseDepartmentInScope = jest.fn().mockResolvedValue(null)
      repoMock.create = jest.fn()
      await expect(
        service.create({ courseId: 'c-other', title: 't' } as never, 'u1', 'd1', U1),
      ).rejects.toThrow(NotFoundException)
      expect(repoMock.findCourseDepartmentInScope).toHaveBeenCalledWith('c-other', U1)
      expect(repoMock.create).not.toHaveBeenCalled()
    })

    it("still refuses a course in the user's university but another department", async () => {
      repoMock.findCourseDepartmentInScope = jest
        .fn()
        .mockResolvedValue({ id: 'c2', departmentId: 'd2' })
      repoMock.create = jest.fn()
      await expect(
        service.create({ courseId: 'c2', title: 't' } as never, 'u1', 'd1', U1),
      ).rejects.toThrow(ForbiddenException)
      expect(repoMock.create).not.toHaveBeenCalled()
    })
  })

  it('clears a post summary through PostsRepository', async () => {
    await expect(service.clearSummary('p1')).resolves.toBeUndefined()

    expect(repoMock.clearSummary).toHaveBeenCalledWith('p1')
  })

  describe('suggestedQuestions', () => {
    function givenChatablePost(post: { summary: string | null; suggestedQuestions: string[] }) {
      prismaMock.post.findFirst
        .mockResolvedValueOnce({
          id: 'p2',
          publicationStatus: PostPublicationStatus.PUBLISHED,
          status: PostStatus.APPROVED,
        })
        .mockResolvedValueOnce(post)
    }

    it('answers 404 for a post outside the university and writes nothing', async () => {
      prismaMock.post.findFirst.mockResolvedValue(null)

      await expect(service.suggestedQuestions('p2', U1)).rejects.toThrow(NotFoundException)
      expect(aiSummaryMock.generateAndStoreSuggestions).not.toHaveBeenCalled()
    })

    it('answers 403 for a post that is not published and approved', async () => {
      prismaMock.post.findFirst.mockResolvedValue({
        id: 'p2',
        publicationStatus: PostPublicationStatus.DRAFT,
        status: PostStatus.APPROVED,
      })

      await expect(service.suggestedQuestions('p2', ALL)).rejects.toThrow(ForbiddenException)
    })

    it('returns no stored questions for a post whose summary is gone', async () => {
      givenChatablePost({ summary: null, suggestedQuestions: ['Stale question here?'] })

      await expect(service.suggestedQuestions('p2', ALL)).resolves.toEqual({ questions: [] })
    })

    it('returns the questions stored on the post without asking the model', async () => {
      givenChatablePost({ summary: 'A summary.', suggestedQuestions: ['What is a norm?'] })

      await expect(service.suggestedQuestions('p2', ALL)).resolves.toEqual({
        questions: ['What is a norm?'],
      })
      expect(aiSummaryMock.generateAndStoreSuggestions).not.toHaveBeenCalled()
    })

    it('writes and saves them on first request when a post has a summary but none stored', async () => {
      givenChatablePost({ summary: '  A summary.  ', suggestedQuestions: [] })
      aiSummaryMock.generateAndStoreSuggestions.mockResolvedValue(['What is a norm?'])

      const result = await service.suggestedQuestions('p2', ALL)

      expect(result).toEqual({ questions: ['What is a norm?'] })
      // Exactly as stored: the save is conditional on the post still holding this very string.
      expect(aiSummaryMock.generateAndStoreSuggestions).toHaveBeenCalledWith('p2', '  A summary.  ')
    })

    it.each([[null], ['  ']])('returns no questions when the summary is %j', async (summary) => {
      givenChatablePost({ summary, suggestedQuestions: [] })

      await expect(service.suggestedQuestions('p2', ALL)).resolves.toEqual({ questions: [] })
      expect(aiSummaryMock.generateAndStoreSuggestions).not.toHaveBeenCalled()
    })

    it('returns no questions when the model has none to give', async () => {
      givenChatablePost({ summary: 'A summary.', suggestedQuestions: [] })
      aiSummaryMock.generateAndStoreSuggestions.mockResolvedValue([])

      await expect(service.suggestedQuestions('p2', ALL)).resolves.toEqual({ questions: [] })
    })
  })

  describe('practiceQuiz', () => {
    const question = {
      content: 'What is an eigenvalue?',
      options: ['A scalar', 'A matrix', 'A vector', 'A basis'],
      correctAnswer: 0,
      explanation: 'Av = λv.',
      difficulty: 'easy' as const,
    }

    function givenChatablePostWithSummary(summary: string | null = 'A summary of the notes.') {
      prismaMock.post.findFirst
        .mockResolvedValueOnce({
          id: 'p2',
          publicationStatus: PostPublicationStatus.PUBLISHED,
          status: PostStatus.APPROVED,
        })
        .mockResolvedValueOnce({ summary })
    }

    it('answers 404 for a post outside the university and generates nothing', async () => {
      prismaMock.post.findFirst.mockResolvedValue(null)

      await expect(service.practiceQuiz('p2', {}, U1)).rejects.toThrow(NotFoundException)
      expect(prismaMock.post.findFirst.mock.calls[0][0].where.AND).toEqual([IN_U1])
      expect(aiSummaryMock.generateQuizQuestions).not.toHaveBeenCalled()
    })

    it('answers 403 for a post that is not published and approved', async () => {
      prismaMock.post.findFirst.mockResolvedValue({
        id: 'p2',
        publicationStatus: PostPublicationStatus.DRAFT,
        status: PostStatus.APPROVED,
      })

      await expect(service.practiceQuiz('p2', {}, ALL)).rejects.toThrow(ForbiddenException)
      expect(aiSummaryMock.generateQuizQuestions).not.toHaveBeenCalled()
    })

    it.each([[null], ['   ']])('answers 400 when the post summary is %j', async (summary) => {
      givenChatablePostWithSummary(summary)

      await expect(service.practiceQuiz('p2', {}, ALL)).rejects.toThrow(BadRequestException)
      expect(aiSummaryMock.generateQuizQuestions).not.toHaveBeenCalled()
    })

    it('asks for three questions by default and returns the surface with the answers', async () => {
      givenChatablePostWithSummary('A summary of the notes.')
      aiSummaryMock.generateQuizQuestions.mockResolvedValue([question])

      const result = await service.practiceQuiz('p2', {}, ALL)

      expect(aiSummaryMock.generateQuizQuestions).toHaveBeenCalledWith('A summary of the notes.', 3)
      expect(result.answers).toEqual([
        { correct: 0, correctLabel: 'A scalar', explanation: 'Av = λv.' },
      ])
      expect(result.messages).toHaveLength(3)
    })

    it('asks for the requested number of questions', async () => {
      givenChatablePostWithSummary()
      aiSummaryMock.generateQuizQuestions.mockResolvedValue([question])

      await service.practiceQuiz('p2', { count: 5 }, ALL)

      expect(aiSummaryMock.generateQuizQuestions).toHaveBeenCalledWith(expect.any(String), 5)
    })

    it('keeps an unconfigured AI provider a 503', async () => {
      givenChatablePostWithSummary()
      aiSummaryMock.generateQuizQuestions.mockRejectedValue(
        new ServiceUnavailableException('AI service not configured'),
      )

      await expect(service.practiceQuiz('p2', {}, ALL)).rejects.toThrow(ServiceUnavailableException)
    })

    it('treats a model that returns no questions as a failed generation, not an empty quiz', async () => {
      givenChatablePostWithSummary()
      aiSummaryMock.generateQuizQuestions.mockResolvedValue([])

      await expect(service.practiceQuiz('p2', {}, ALL)).rejects.toThrow(BadGatewayException)
    })

    it('reports any other generation failure as a bad gateway', async () => {
      givenChatablePostWithSummary()
      aiSummaryMock.generateQuizQuestions.mockRejectedValue(new Error('Invalid response format'))

      await expect(service.practiceQuiz('p2', {}, ALL)).rejects.toThrow(BadGatewayException)
    })
  })

  describe('practiceFlashcards', () => {
    const cards = [{ front: 'What is a stack?', back: 'Last in, first out' }]

    function givenChatablePost(post: { title?: string | null; summary: string | null }) {
      prismaMock.post.findFirst
        .mockResolvedValueOnce({
          id: 'p2',
          publicationStatus: PostPublicationStatus.PUBLISHED,
          status: PostStatus.APPROVED,
        })
        .mockResolvedValueOnce(post)
    }

    it('answers 404 for a post outside the university and generates nothing', async () => {
      prismaMock.post.findFirst.mockResolvedValue(null)

      await expect(service.practiceFlashcards('p2', {}, U1)).rejects.toThrow(NotFoundException)
      expect(aiSummaryMock.generateFlashcards).not.toHaveBeenCalled()
    })

    it('refuses a post whose chat is not open to this student, as chat does', async () => {
      prismaMock.post.findFirst.mockResolvedValueOnce({
        id: 'p2',
        publicationStatus: PostPublicationStatus.PUBLISHED,
        status: PostStatus.PENDING,
      })

      await expect(service.practiceFlashcards('p2', {}, ALL)).rejects.toThrow(ForbiddenException)
      expect(aiSummaryMock.generateFlashcards).not.toHaveBeenCalled()
    })

    it('asks for a 400 when the post has no AI summary yet', async () => {
      givenChatablePost({ title: 'Week 1', summary: '   ' })

      await expect(service.practiceFlashcards('p2', {}, ALL)).rejects.toThrow(BadRequestException)
      expect(aiSummaryMock.generateFlashcards).not.toHaveBeenCalled()
    })

    it('writes the default number of cards from the summary and names the set after the post', async () => {
      givenChatablePost({ title: 'Week 1: Stacks', summary: 'Stacks are LIFO.' })
      aiSummaryMock.generateFlashcards.mockResolvedValue(cards)

      const result = await service.practiceFlashcards('p2', {}, ALL)

      expect(aiSummaryMock.generateFlashcards).toHaveBeenCalledWith('Stacks are LIFO.', 6)
      expect(result).toEqual({ title: 'Week 1: Stacks', cards })
    })

    it('asks for the requested number of cards', async () => {
      givenChatablePost({ title: 'Week 1', summary: 'A summary.' })
      aiSummaryMock.generateFlashcards.mockResolvedValue(cards)

      await service.practiceFlashcards('p2', { count: 10 }, ALL)

      expect(aiSummaryMock.generateFlashcards).toHaveBeenCalledWith('A summary.', 10)
    })

    it('falls back to a plain title for a post with none', async () => {
      givenChatablePost({ title: null, summary: 'A summary.' })
      aiSummaryMock.generateFlashcards.mockResolvedValue(cards)

      await expect(service.practiceFlashcards('p2', {}, ALL)).resolves.toMatchObject({
        title: 'Flashcards',
      })
    })

    it('keeps an unconfigured or busy AI a 503', async () => {
      givenChatablePost({ title: 'Week 1', summary: 'A summary.' })
      aiSummaryMock.generateFlashcards.mockRejectedValue(
        new ServiceUnavailableException('AI service not configured'),
      )

      await expect(service.practiceFlashcards('p2', {}, ALL)).rejects.toThrow(
        ServiceUnavailableException,
      )
    })

    it('treats an empty set as a failed generation, not an empty deck', async () => {
      givenChatablePost({ title: 'Week 1', summary: 'A summary.' })
      aiSummaryMock.generateFlashcards.mockResolvedValue([])

      await expect(service.practiceFlashcards('p2', {}, ALL)).rejects.toThrow(BadGatewayException)
    })

    it('reports any other generation failure as a bad gateway', async () => {
      givenChatablePost({ title: 'Week 1', summary: 'A summary.' })
      aiSummaryMock.generateFlashcards.mockRejectedValue(new Error('Invalid response format'))

      await expect(service.practiceFlashcards('p2', {}, ALL)).rejects.toThrow(BadGatewayException)
    })
  })
})
