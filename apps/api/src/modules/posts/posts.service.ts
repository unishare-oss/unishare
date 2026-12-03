import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { nanoid } from 'nanoid'
import {
  IngestStatus,
  LinkCopyStatus,
  PostStatus,
  PostType,
  UserRole,
  PostPublicationStatus,
  Prisma,
} from '@/generated/prisma/client'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { postInScope, UniversityScope } from '@/common/university-scope'
import { NotificationsService } from '../notifications/notifications.service'
import { FollowsService } from '../follows/follows.service'
import { TagsService } from '../tags/tags.service'
import { AiChatStreamEvent, AiSummaryService } from '../ai-summary/ai-summary.service'
import { buildPracticeQuiz, type PracticeQuiz } from '../ai-summary/practice-quiz-surface'
import { FLASHCARD_LIMITS, type Flashcard } from '../ai-summary/flashcards'
import { PrismaService } from '@/prisma/prisma.service'
import { PostsRepository } from './posts.repository'
import { CreatePostDto } from './dto/create-post.dto'
import { ListPostsDto } from './dto/list-posts.dto'
import { UpdatePostDto } from './dto/update-post.dto'
import { UpdatePostStatusDto } from './dto/update-post-status.dto'
import { ReactToPostDto } from './dto/react-to-post.dto'
import { AiChatDto, AiChatResponse } from './dto/ai-chat.dto'
import { PRACTICE_QUIZ_DEFAULT_COUNT, PracticeQuizDto } from './dto/practice-quiz.dto'
import { AiIndexState, AiIndexStatusDto } from './dto/ai-index-status.dto'
import { SUPPORTED_MIME_TYPES } from '../ai/extraction/document-extractor.service'
import { EmbeddingService } from '../ai/embedding/embedding.service'
import { AuditService } from '../audit/audit.service'
import { AuditAction } from '../audit/audit.actions'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  POST_CREATED_LINK_COPY_EVENT,
  POST_UPDATED_LINK_COPY_EVENT,
} from '../link-copies/link-copies.constants'
import { extractUrlsFromText, normalizeLinkUrl } from '../link-copies/link-candidate-url'
import type { LinkCopyRequest } from '../link-copies/link-copy-request'

interface LinkCopyView {
  url: string
  status: LinkCopyStatus
  fileId: string | null
}

// Hide released copies (kept only for quota) and copies whose link is no longer on the post.
function withVisibleLinkCopies<
  T extends { externalUrl?: string | null; description?: string | null },
>(post: T): T {
  const { linkCopies } = post as T & { linkCopies?: LinkCopyView[] }
  if (!linkCopies) return post
  const liveUrls = new Set(
    [post.externalUrl ?? '', ...extractUrlsFromText(post.description)].map(normalizeLinkUrl),
  )
  return {
    ...post,
    linkCopies: linkCopies.filter(
      (copy) =>
        liveUrls.has(copy.url) && (copy.status !== LinkCopyStatus.COPIED || copy.fileId !== null),
    ),
  }
}

type PostSummaryOptions = { summary: string; summarizedAt: Date }

@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name)

  constructor(
    private readonly postsRepository: PostsRepository,
    private readonly notificationsService: NotificationsService,
    private readonly followsService: FollowsService,
    private readonly tagsService: TagsService,
    private readonly prisma: PrismaService,
    private readonly aiSummaryService: AiSummaryService,
    private readonly embedding: EmbeddingService,
    private readonly audit: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Helper method to filter for published posts only.
   * Used in all user-facing queries to ensure soft-deleted posts never appear.
   */
  private wherePublished() {
    return {
      publicationStatus: PostPublicationStatus.PUBLISHED,
    }
  }

  async create(
    dto: CreatePostDto,
    userId: string,
    departmentId: string | null | undefined,
    scope: UniversityScope,
    summaryOptions?: PostSummaryOptions,
  ) {
    if (!departmentId) {
      throw new BadRequestException('Please set your department before creating a post')
    }

    // Another university's course is a 404, the same as on every read
    const course = await this.postsRepository.findCourseDepartmentInScope(dto.courseId, scope)
    if (!course) throw new NotFoundException('Course not found')

    if (course.departmentId !== departmentId) {
      throw new ForbiddenException('You can only create posts in your department')
    }

    // Extract tags and handle separately
    const { tags, ...postData } = dto

    const shortCode = nanoid(8)
    const post = await this.postsRepository.create(
      { shortCode, authorId: userId, ...postData, ...(summaryOptions ?? {}) },
      { id: userId },
    )
    // Add tags if provided
    if (tags && tags.length > 0) {
      await this.applyTags(post.id, tags)
    }

    const linkCopyRequest: LinkCopyRequest = {
      id: post.id,
      authorId: userId,
      externalUrl: post.externalUrl,
      description: post.description,
    }
    this.eventEmitter.emit(POST_CREATED_LINK_COPY_EVENT, linkCopyRequest)

    // Re-fetch so the response includes any applied tags
    const created = await this.postsRepository.findById(post.id, { id: userId })

    if (created?.status === PostStatus.APPROVED) {
      void this.followsService.getFollowers(userId).then((followers) =>
        this.notificationsService.notifyFollowersNewPost(
          post.id,
          post.author?.name ?? 'Someone',
          post.title,
          followers.map((f) => f.id),
        ),
      )
      // void this.aiSummaryService.summarizePost(post.id)
    }

    return created ?? post
  }

  clearSummary(postId: string) {
    return this.postsRepository.clearSummary(postId)
  }

  async findAll(
    query: ListPostsDto,
    scope: UniversityScope,
    user?: { role?: UserRole; id?: string },
  ) {
    const userRole = user?.role
    const userId = user?.id

    const isPrivileged = userRole === UserRole.MODERATOR || userRole === UserRole.ADMIN
    const canSeeAllStatuses = isPrivileged

    const {
      courseId,
      departmentId,
      yearLevel,
      moduleNumber,
      type,
      status,
      authorId,
      tagSlug,
      hasSummary,
      ...pagination
    } = query

    const courseWhere = {
      ...(departmentId && { departmentId }),
    }

    const isViewingOwnPosts = authorId != null && authorId === userId

    const where = {
      deletedAt: null,
      ...(courseId && { courseId }),
      ...(yearLevel != null && { year: yearLevel }),
      ...(moduleNumber != null && { moduleNumber }),
      ...(type && { type }),
      ...(Object.keys(courseWhere).length > 0 && { course: courseWhere }),
      ...(authorId && { authorId }),
      ...(authorId && !isPrivileged && !isViewingOwnPosts && { isAnonymous: false }),
      ...(tagSlug && { tags: { some: { tag: { slug: tagSlug } } } }),
      ...(hasSummary && { summary: { not: null } }),
      status: canSeeAllStatuses && status ? status : PostStatus.APPROVED,
    }

    return this.postsRepository.findAll({ AND: [where, postInScope(scope)] }, pagination, {
      id: userId,
      role: userRole,
    })
  }

  /**
   * A post in the viewer's scope. Opening it counts a view; `recordView: false` reads it without
   * one, for lookups the viewer didn't make themselves (Noto reading a post for them).
   */
  async findOne(
    id: string,
    scope: UniversityScope,
    viewer?: { id?: string; role?: UserRole },
    { recordView = true }: { recordView?: boolean } = {},
  ) {
    const post = await this.postsRepository.findInScope(id, scope, viewer)
    if (!post) throw new NotFoundException('Post not found')
    if (recordView && viewer?.id) void this.postsRepository.recordView(id, viewer.id)
    return withVisibleLinkCopies(post)
  }

  async findByShortCode(
    shortCode: string,
    scope: UniversityScope,
    viewer?: { id?: string; role?: UserRole },
  ) {
    const post = await this.postsRepository.findByShortCode(shortCode, scope, viewer)
    if (!post) throw new NotFoundException('Post not found')
    return withVisibleLinkCopies(post)
  }

  async assertPostInScope(id: string, scope: UniversityScope) {
    const post = await this.postsRepository.findIdInScope(id, scope)
    if (!post) throw new NotFoundException('Post not found')
  }

  async getNotificationTarget(id: string, scope: UniversityScope) {
    const post = await this.postsRepository.findNotificationTarget(id, scope)
    if (!post) throw new NotFoundException('Post not found')
    return post
  }

  // Looked up in scope before the ownership check, so another university's post is a 404, not a 403.
  async update(id: string, dto: UpdatePostDto, userId: string, scope: UniversityScope) {
    const post = await this.findOne(id, scope, { id: userId })
    if (!post.isOwner) {
      throw new ForbiddenException('You do not own this post')
    }

    if (post.type === PostType.NOTE && dto.examYear !== undefined) {
      throw new BadRequestException('Exam year can only be updated for old question posts')
    }

    // Extract tags and handle separately
    const { tags, ...postData } = dto

    // Treat empty string or null as null to explicitly clear the field
    if (postData.externalUrl === '' || postData.externalUrl === null) {
      ;(postData as Record<string, unknown>).externalUrl = null
    }

    const { post: updatedPost, authorId } = await this.postsRepository.update(
      id,
      { ...postData, editedAt: new Date() },
      { id: userId },
    )

    if (
      post.externalUrl !== updatedPost.externalUrl ||
      post.description !== updatedPost.description
    ) {
      await this.eventEmitter.emitAsync(
        POST_UPDATED_LINK_COPY_EVENT,
        { id, authorId },
        { externalUrl: post.externalUrl, description: post.description },
        { externalUrl: updatedPost.externalUrl, description: updatedPost.description },
      )
    }

    // Update tags if provided
    if (tags) {
      await this.applyTags(id, tags)
    }

    // Re-fetch so the response includes updated tags and attachments.
    return (await this.postsRepository.findById(id, { id: userId })) ?? updatedPost
  }

  async remove(id: string, userId: string, userRole: UserRole, scope: UniversityScope) {
    const viewer = { id: userId, role: userRole }
    const post = await this.findOne(id, scope, viewer)

    const isAdmin = userRole === UserRole.ADMIN
    if (!post.isOwner && !isAdmin) throw new ForbiddenException('You do not own this post')

    const deleted = await this.postsRepository.softDelete(id)
    this.audit.record({
      action: AuditAction.PostDelete,
      actorId: userId,
      actorRole: userRole,
      targetType: 'post',
      targetId: id,
      metadata: { title: post.title, authorId: post.authorId, byOwner: post.isOwner },
    })
    return deleted
  }

  // A moderator's scope is their university: another university's post is a 404 before anything
  // changes, is notified or is summarized. Admins have scope `all`.
  async updateStatus(
    id: string,
    dto: UpdatePostStatusDto,
    scope: UniversityScope,
    viewer: { id: string; role: UserRole },
  ) {
    const post = await this.findOne(id, scope, viewer)
    if (!post.authorId) throw new NotFoundException('Post not found')

    const updated = await this.postsRepository.updateStatus(id, dto.status, viewer)
    this.audit.record({
      action: AuditAction.PostStatusChange,
      actorId: viewer.id,
      actorRole: viewer.role,
      targetType: 'post',
      targetId: id,
      metadata: { title: post.title, from: post.status, to: dto.status },
    })
    void this.notificationsService.notifyPostStatus(id, post.authorId, dto.status, post.title)
    if (dto.status === PostStatus.APPROVED) {
      void this.followsService.getFollowers(post.authorId).then((followers) =>
        this.notificationsService.notifyFollowersNewPost(
          id,
          post.author?.name ?? 'Someone',
          post.title,
          followers.map((f) => f.id),
        ),
      )
      void this.aiSummaryService.summarizePost(id)
    }
    return updated
  }

  async savePost(postId: string, userId: string, scope: UniversityScope) {
    await this.assertPostInScope(postId, scope)
    return this.postsRepository.savePost(postId, userId)
  }

  async regenerateSummary(id: string, userId: string, role: UserRole, scope: UniversityScope) {
    const post = await this.findOne(id, scope, { id: userId, role })
    if (!post.isOwner && role !== UserRole.ADMIN && role !== UserRole.MODERATOR) {
      throw new ForbiddenException('You do not own this post')
    }
    if (post.summary) {
      throw new BadRequestException('Summary already exists')
    }
    void this.aiSummaryService.summarizePost(id)
    return post
  }

  unsavePost(postId: string, userId: string) {
    return this.postsRepository.unsavePost(postId, userId)
  }

  getSavedPosts(userId: string, scope: UniversityScope, query: PaginationDto) {
    return this.postsRepository.findSaved({ id: userId }, scope, query)
  }

  getReadingListPosts(
    listId: string,
    scope: UniversityScope,
    query: PaginationDto,
    viewer?: { id?: string; role?: UserRole },
  ) {
    return this.postsRepository.findByReadingList(listId, scope, viewer ?? {}, query)
  }

  async toggleReaction(
    id: string,
    dto: ReactToPostDto,
    userId: string,
    scope: UniversityScope,
    role?: UserRole,
  ) {
    await this.assertPostInScope(id, scope)
    return this.postsRepository.toggleReaction(id, { id: userId, role }, dto.type)
  }

  /**
   * Search posts by full-text search
   * Searches across title, description, and course code using PostgreSQL FTS.
   * `courseCode` keeps one course, before the limit, so a page is full of that course's posts.
   */
  async searchPosts(
    query: string,
    scope: UniversityScope,
    limit: number = 20,
    page: number = 1,
    courseCode?: string,
  ): Promise<{
    results: any[]
    total: number
    page: number
    limit: number
  }> {
    if (!query || query.trim().length === 0 || scope.kind === 'none') {
      return { results: [], total: 0, page, limit }
    }

    const searchQuery = query.trim()
    const universityJoin =
      scope.kind === 'university'
        ? Prisma.sql`JOIN "department" d ON d.id = c."departmentId"
      JOIN "faculty" f ON f.id = d."facultyId"`
        : Prisma.empty
    const inUniversity =
      scope.kind === 'university'
        ? Prisma.sql`AND f."universityId" = ${scope.universityId}`
        : Prisma.empty
    const inCourse = courseCode
      ? Prisma.sql`AND UPPER(c.code) = ${courseCode.toUpperCase()}`
      : Prisma.empty

    // Use raw SQL only to get ordered IDs — avoids deserializing the Unsupported tsvector column.
    // Uses 'simple' dictionary (no stemming) so alphanumeric course codes like "csc217" are
    // preserved and match correctly. Also falls back to ILIKE on course code and tag name.
    const ranked = (await this.prisma.$queryRaw`
      SELECT DISTINCT ON (p.id) p.id,
        ts_rank(p."searchVector", plainto_tsquery('simple', ${searchQuery})) as relevance
      FROM "post" p
      LEFT JOIN "course" c ON c.id = p."courseId"
      ${universityJoin}
      LEFT JOIN "post_tag" pt ON pt."postId" = p.id
      LEFT JOIN "tag" t ON t.id = pt."tagId"
      WHERE (
        p."searchVector" @@ plainto_tsquery('simple', ${searchQuery})
        OR c.code ILIKE ${'%' + searchQuery + '%'}
        OR t.name ILIKE ${'%' + searchQuery + '%'}
      )
        AND p.status = ${'APPROVED'}
        AND p."publicationStatus" = ${'PUBLISHED'}
        AND p."deletedAt" IS NULL
        ${inUniversity}
        ${inCourse}
      ORDER BY p.id, relevance DESC, p."createdAt" DESC
      LIMIT ${limit}
      OFFSET ${(page - 1) * limit}
    `) as { id: string; relevance: number }[]

    const totalResult = (await this.prisma.$queryRaw`
      SELECT COUNT(DISTINCT p.id) as count
      FROM "post" p
      LEFT JOIN "course" c ON c.id = p."courseId"
      ${universityJoin}
      LEFT JOIN "post_tag" pt ON pt."postId" = p.id
      LEFT JOIN "tag" t ON t.id = pt."tagId"
      WHERE (
        p."searchVector" @@ plainto_tsquery('simple', ${searchQuery})
        OR c.code ILIKE ${'%' + searchQuery + '%'}
        OR t.name ILIKE ${'%' + searchQuery + '%'}
      )
        AND p.status = ${'APPROVED'}
        AND p."publicationStatus" = ${'PUBLISHED'}
        AND p."deletedAt" IS NULL
        ${inUniversity}
        ${inCourse}
    `) as { count: bigint }[]

    const total = Number(totalResult[0]?.count ?? 0n)

    const orderedIds = ranked.map((r) => r.id)
    const posts = await this.postsRepository.findByIds(orderedIds)

    // Preserve the relevance ordering from the raw query
    const postsById = new Map(posts.map((p) => [p.id, p]))
    const results = orderedIds.map((id) => postsById.get(id)).filter(Boolean)

    return { results, total, page, limit }
  }

  /**
   * Tag a post with multiple tags
   * Creates tags if they don't exist
   * Another university's post is a 404 before the author check, moderators included.
   */
  async tagPost(
    postId: string,
    tagNames: string[],
    userId: string,
    userRole: UserRole,
    scope: UniversityScope,
  ): Promise<any> {
    const post = await this.postsRepository.findInScope(postId, scope)
    if (!post) throw new NotFoundException('Post not found')
    if (
      post.authorId !== userId &&
      userRole !== UserRole.ADMIN &&
      userRole !== UserRole.MODERATOR
    ) {
      throw new ForbiddenException('Only the post author can modify tags')
    }
    return this.applyTags(postId, tagNames)
  }

  private async applyTags(postId: string, tagNames: string[]): Promise<any> {
    this.logger.debug(`applyTags called: postId=${postId}, tags=${JSON.stringify(tagNames)}`)
    try {
      const tags = await Promise.all(tagNames.map((name) => this.tagsService.findOrCreate(name)))

      await this.prisma.$transaction(async (tx) => {
        await tx.postTag.deleteMany({ where: { postId } })
        await tx.postTag.createMany({
          data: tags.map((tag) => ({ postId, tagId: tag.id })),
        })
      })

      this.logger.debug(`applyTags succeeded: saved ${tags.length} tags for post ${postId}`)
    } catch (err) {
      this.logger.error(`applyTags failed for post ${postId}`, err)
      throw err
    }
  }

  /**
   * Remove a tag from a post. Looked up in scope first, like `tagPost`.
   */
  async untagPost(
    postId: string,
    tagId: string,
    userId: string,
    userRole: UserRole,
    scope: UniversityScope,
  ): Promise<void> {
    const post = await this.postsRepository.findInScope(postId, scope)
    if (!post) throw new NotFoundException('Post not found')
    if (
      post.authorId !== userId &&
      userRole !== UserRole.ADMIN &&
      userRole !== UserRole.MODERATOR
    ) {
      throw new ForbiddenException('Only the post author can remove tags')
    }

    const postTag = await this.prisma.postTag.findUnique({
      where: {
        postId_tagId: {
          postId,
          tagId,
        },
      },
    })

    if (!postTag) {
      throw new BadRequestException('Tag not associated with this post')
    }

    await this.prisma.postTag.delete({
      where: {
        postId_tagId: {
          postId,
          tagId,
        },
      },
    })
  }

  /**
   * Find posts with a specific tag
   */
  async findPostsByTag(
    tagSlug: string,
    limit: number = 20,
    page: number = 1,
  ): Promise<{ results: any[]; total: number }> {
    const results = await this.prisma.post.findMany({
      where: {
        tags: {
          some: {
            tag: {
              slug: tagSlug,
            },
          },
        },
        ...this.wherePublished(),
        status: PostStatus.APPROVED,
        deletedAt: null,
      },
      take: limit,
      skip: (page - 1) * limit,
    })

    const total = await this.prisma.post.count({
      where: {
        tags: {
          some: {
            tag: {
              slug: tagSlug,
            },
          },
        },
        ...this.wherePublished(),
        status: PostStatus.APPROVED,
        deletedAt: null,
      },
    })

    return {
      results,
      total,
    }
  }

  /**
   * Find posts that have all specified tags
   */
  async findPostsByMultipleTags(
    tagSlugs: string[],
    limit: number = 20,
    page: number = 1,
  ): Promise<any[]> {
    if (tagSlugs.length === 0) {
      return []
    }

    // Get posts that have all specified tags
    const posts = await this.prisma.post.findMany({
      where: {
        AND: tagSlugs.map((slug) => ({
          tags: {
            some: {
              tag: {
                slug,
              },
            },
          },
        })),
        ...this.wherePublished(),
        status: PostStatus.APPROVED,
        deletedAt: null,
      },
      take: limit,
      skip: (page - 1) * limit,
      include: {
        tags: {
          include: {
            tag: true,
          },
        },
      },
    })

    return posts
  }

  async chatWithPost(
    postId: string,
    dto: AiChatDto,
    scope: UniversityScope,
  ): Promise<AiChatResponse> {
    await this.assertChatable(postId, scope)
    return this.aiSummaryService.chatWithPost(postId, dto.messages)
  }

  /**
   * The streaming twin of `chatWithPost`.
   *
   * `async` returning an iterable rather than an async generator itself, and that is deliberate:
   * a generator body runs nothing until its first `next()`, so the 404 and 403 below would fire
   * after the controller had already committed to a 200 and sent SSE headers. Awaiting them here
   * keeps them real HTTP status codes, which is what the frontend's error copy is keyed on.
   */
  async chatWithPostStream(
    postId: string,
    dto: AiChatDto,
    scope: UniversityScope,
  ): Promise<AsyncIterable<AiChatStreamEvent>> {
    await this.assertChatable(postId, scope)
    return this.aiSummaryService.chatWithPostStream(postId, dto.messages)
  }

  /**
   * A few multiple-choice questions about the post, as an A2UI surface the chat can draw.
   *
   * Built from the post's stored summary, as `QuizzesService.generateQuizFromPost` is, and unlike
   * that method nothing is saved: these are for the student who asked, not a quiz others take.
   * Same access gate as chat, so it is reachable on exactly the posts chat is.
   */
  async practiceQuiz(
    postId: string,
    dto: PracticeQuizDto,
    scope: UniversityScope,
  ): Promise<PracticeQuiz> {
    const post = await this.summaryForPractice(postId, scope)

    try {
      const questions = await this.aiSummaryService.generateQuizQuestions(
        post.summary,
        dto.count ?? PRACTICE_QUIZ_DEFAULT_COUNT,
      )
      // generateQuizQuestions only checks the questions it gets, so "[]" comes back as success.
      if (questions.length === 0) throw new Error('The model returned no questions')
      return buildPracticeQuiz(questions)
    } catch (err) {
      // An unconfigured provider is a deployment state and must stay a 503, as it is for chat.
      if (err instanceof ServiceUnavailableException) throw err
      this.logger.warn(`Practice quiz failed for post ${postId}: ${(err as Error).message}`)
      throw new BadGatewayException('Could not generate practice questions')
    }
  }

  /**
   * Flashcards about the post, for Noto to draw.
   *
   * Written from the post's stored summary in one validated call, like the practice quiz, and
   * behind the same access gate. Nothing is saved: the cards are for the student who asked.
   */
  async practiceFlashcards(
    postId: string,
    dto: { count?: number },
    scope: UniversityScope,
  ): Promise<{ title: string; cards: Flashcard[] }> {
    const post = await this.summaryForPractice(postId, scope)

    try {
      const cards = await this.aiSummaryService.generateFlashcards(
        post.summary,
        dto.count ?? FLASHCARD_LIMITS.default,
      )
      if (cards.length === 0) throw new Error('The model returned no flashcards')
      return { title: post.title || 'Flashcards', cards }
    } catch (err) {
      // Not configured, or busy: a state of the deployment, not a bad generation.
      if (err instanceof ServiceUnavailableException) throw err
      this.logger.warn(`Flashcards failed for post ${postId}: ${(err as Error).message}`)
      throw new BadGatewayException('Could not generate flashcards')
    }
  }

  /**
   * The post a practice quiz or flashcards are written from: chat's access gate, then the post's
   * own AI summary, which is all they are built from.
   */
  private async summaryForPractice(postId: string, scope: UniversityScope) {
    await this.assertChatable(postId, scope)

    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, AND: [postInScope(scope)] },
      select: { title: true, summary: true },
    })
    if (!post?.summary?.trim()) {
      throw new BadRequestException('This post does not have an AI summary yet')
    }
    return { title: post.title, summary: post.summary }
  }

  /**
   * Questions a student might ask about this post, for the chat panel's one-tap suggestions.
   *
   * Written when the summary is, so this normally just reads them back. A post summarised before
   * that existed, or one whose summary was supplied by a client, has none stored, so they are
   * written and saved here on first request and read from the post after that.
   *
   * Never an error for a missing summary or a model with nothing to say: the panel falls back to
   * generic prompts on an empty list, and a suggestion is not worth a failed request. The access
   * gate still applies, so it is reachable on exactly the posts chat is.
   */
  async suggestedQuestions(
    postId: string,
    scope: UniversityScope,
  ): Promise<{ questions: string[] }> {
    await this.assertChatable(postId, scope)

    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, AND: [postInScope(scope)] },
      select: { summary: true, suggestedQuestions: true },
    })
    // No summary, no suggestions, whatever is stored: questions outlive nothing they came from.
    if (!post?.summary?.trim()) return { questions: [] }
    if (post.suggestedQuestions.length > 0) return { questions: post.suggestedQuestions }

    // The summary goes in exactly as stored, because the save is conditional on it still matching.
    const questions = await this.aiSummaryService.generateAndStoreSuggestions(postId, post.summary)
    return { questions }
  }

  /**
   * The access gate both chat paths share, so neither can be reachable on a post the other refuses.
   * Looked up in scope first, so another university's post is a 404 and no AI call is made.
   */
  private async assertChatable(postId: string, scope: UniversityScope): Promise<void> {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, AND: [postInScope(scope)] },
      select: { id: true, publicationStatus: true, status: true },
    })
    if (!post) throw new NotFoundException('Post not found')

    if (
      post.publicationStatus !== PostPublicationStatus.PUBLISHED ||
      post.status !== PostStatus.APPROVED
    ) {
      throw new ForbiddenException('Post is not available')
    }
  }

  /**
   * Powers the "preparing this document" notice in the AI chat panel.
   *
   * AI chat degrades gracefully when a post has no chunks yet — it stuffs the whole document
   * into the prompt and answers without citations — and that fallback used to be completely
   * invisible. Embedding is slow enough to land inside (~26s per 32-chunk batch on CPU-only
   * Ollama, so minutes for a large PDF), so the frontend needs a way to say so.
   */
  async getAiIndexStatus(postId: string, scope: UniversityScope): Promise<AiIndexStatusDto> {
    // Embedding disabled is a supported mode, and in it nothing will ever move a row off
    // PENDING: ingestFile returns before writing a status and the recovery sweep skips too.
    // Reporting 'preparing' would be a permanent lie AND would poll forever. 'unsupported' is
    // the honest answer -- chat still works (it runs off the LLM, not embeddings), the
    // whole-document fallback is simply the only path.
    if (!this.embedding.enabled) {
      return { state: 'unsupported', indexedChunks: 0, supportedFiles: 0, readyFiles: 0 }
    }

    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, AND: [postInScope(scope)] },
      select: {
        publicationStatus: true,
        status: true,
        files: { select: { mimeType: true, ingestStatus: true } },
      },
    })
    if (!post) throw new NotFoundException('Post not found')

    // Same gate chatWithPost enforces. Without it an author viewing their own draft would be
    // told "you can ask questions now" while every send comes back 403 'Post is not available'.
    // Reported as 'unsupported' (render nothing) rather than 403, because the notice is
    // decoration on a page the author is legitimately allowed to see.
    if (
      post.publicationStatus !== PostPublicationStatus.PUBLISHED ||
      post.status !== PostStatus.APPROVED
    ) {
      return { state: 'unsupported', indexedChunks: 0, supportedFiles: 0, readyFiles: 0 }
    }

    const supported = post.files.filter((f) => SUPPORTED_MIME_TYPES.includes(f.mimeType))
    if (supported.length === 0) {
      return { state: 'unsupported', indexedChunks: 0, supportedFiles: 0, readyFiles: 0 }
    }

    const readyFiles = supported.filter((f) => f.ingestStatus === IngestStatus.READY).length
    const inFlight = supported.filter(
      (f) => f.ingestStatus === IngestStatus.PENDING || f.ingestStatus === IngestStatus.PROCESSING,
    ).length

    // Counting rows rather than tracking a total: the total is unknowable until chunking
    // finishes, so this is an honest "how far has it got" signal and never a fake percentage.
    const indexedChunks = await this.prisma.postChunk.count({ where: { postId } })

    // Keyed off what is still in flight rather than off the FAILED count, so neither of the
    // two easy mistakes can happen: one failed file among several still in flight reads as
    // 'preparing' (not a total failure), and a post where nothing is left to do never sits
    // on 'preparing' forever. Settled with at least one indexed file reads as 'ready' —
    // retrieval genuinely works for that file, so claiming 'failed' would be wrong.
    const state: AiIndexState = inFlight > 0 ? 'preparing' : readyFiles > 0 ? 'ready' : 'failed'

    return { state, indexedChunks, supportedFiles: supported.length, readyFiles }
  }
}
