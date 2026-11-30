import { Injectable } from '@nestjs/common'
import { PostStatus, PostType, Prisma, ReactionType, UserRole } from '@/generated/prisma/client'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { paginate } from '@/common/utils/paginate'
import { PrismaService } from '@/prisma/prisma.service'
import { courseInScope, postInScope, UniversityScope } from '@/common/university-scope'

type ViewerContext = {
  id?: string
  role?: UserRole
}

const postInclude = (viewerId?: string, includeLinkCopies = false): Prisma.PostInclude => ({
  author: {
    select: {
      id: true,
      name: true,
      image: true,
      enrollmentYear: true,
      department: { select: { id: true, name: true } },
    },
  },
  course: {
    select: {
      id: true,
      code: true,
      name: true,
      department: { select: { id: true, name: true } },
    },
  },
  files: {
    select: {
      id: true,
      key: true,
      name: true,
      size: true,
      mimeType: true,
      createdAt: true,
      downloads: true,
      // Free to select (same row, no extra query) and it is what lets the AI chat panel stop
      // silently degrading. The live chunk count deliberately does NOT live here: a
      // `_count: { chunks: true }` on postInclude would add a count query per post on every
      // feed render, so it is served by GET /posts/:id/ai-index-status instead.
      ingestStatus: true,
      ingestedAt: true,
      readingStatus: true,
      copiedFromUrl: true,
      copiedAt: true,
    },
  },
  ...(includeLinkCopies
    ? {
        linkCopies: {
          select: {
            id: true,
            url: true,
            status: true,
            reason: true,
            createdAt: true,
            fileId: true,
          },
        },
      }
    : {}),
  reactions: { select: { type: true, userId: true } },
  tags: {
    select: {
      tag: { select: { id: true, name: true, slug: true, color: true } },
    },
  },
  _count: {
    select: {
      comments: { where: { deletedAt: null } },
      savedBy: true,
    },
  },
  ...(viewerId ? { savedBy: { where: { userId: viewerId }, select: { userId: true } } } : {}),
})

function mapPost<T>(
  post: T,
  viewer?: ViewerContext,
): Omit<T, 'savedBy' | 'reactions'> & {
  savedByCurrentUser: boolean
  reactionCounts: Record<string, number>
  userReaction: string | null
  isOwner: boolean
} {
  const {
    savedBy,
    reactions,
    tags,
    linkCopies,
    author,
    isAnonymous,
    authorId,
    deletedAt: _deletedAt,
    courseId: _courseId,
    ...rest
  } = post as any
  const viewerId = viewer?.id
  const isAnonymousValue = isAnonymous ?? false

  const isPrivileged = viewer?.role === UserRole.MODERATOR || viewer?.role === UserRole.ADMIN
  const isOwner = viewerId != null && authorId === viewerId

  const reactionCounts: Record<string, number> = {}
  let userReaction: string | null = null
  for (const r of reactions ?? []) {
    reactionCounts[r.type] = (reactionCounts[r.type] ?? 0) + 1
    if (viewerId && r.userId === viewerId) userReaction = r.type
  }

  const base = {
    ...rest,
    tags: (tags ?? []).map((pt: any) => pt.tag),
    isAnonymous: isAnonymousValue,
    isOwner,
    ...(linkCopies
      ? {
          linkCopies: linkCopies.map((copy: any) => {
            if (isOwner) return copy
            const { reason: _reason, ...publicCopy } = copy
            return publicCopy
          }),
        }
      : {}),
    savedByCurrentUser: Array.isArray(savedBy) && savedBy.length > 0,
    reactionCounts,
    userReaction,
  }

  if (isAnonymousValue) {
    if (isPrivileged) return { ...base, author }
    return base
  }

  return { ...base, author }
}

@Injectable()
export class PostsRepository {
  constructor(private readonly prisma: PrismaService) {}

  clearSummary(postId: string) {
    return this.prisma.post.update({
      where: { id: postId },
      data: { summary: null, summarizedAt: null, suggestedQuestions: [] },
    })
  }

  async create(
    data: {
      shortCode: string
      authorId: string
      courseId: string
      type: PostType
      title?: string
      description?: string
      externalUrl?: string
      isAnonymous?: boolean
      examYear?: number
      moduleNumber?: number
      year?: number
      semester?: number
      summary?: string
      summarizedAt?: Date
    },
    viewer?: ViewerContext,
  ) {
    return this.prisma.post
      .create({ data, include: postInclude(viewer?.id) })
      .then((post) => mapPost({ ...post, savedBy: [] }, viewer))
  }

  async findAll(where: Prisma.PostWhereInput, pagination: PaginationDto, viewer?: ViewerContext) {
    const result = await paginate(
      this.prisma.post,
      { where, orderBy: { createdAt: 'desc' }, include: postInclude(viewer?.id) },
      pagination,
    )
    return { ...result, items: result.items.map((p) => mapPost(p, viewer)) }
  }

  async findByIds(ids: string[], viewer?: ViewerContext) {
    const posts = await this.prisma.post.findMany({
      where: { id: { in: ids }, deletedAt: null },
      include: postInclude(viewer?.id),
    })
    return posts.map((p) => mapPost(p, viewer))
  }

  async findById(id: string, viewer?: ViewerContext) {
    const post = await this.prisma.post.findUnique({
      where: { id, deletedAt: null },
      include: postInclude(viewer?.id),
    })
    return post ? mapPost(post, viewer) : null
  }

  async findInScope(id: string, scope: UniversityScope, viewer?: ViewerContext) {
    const post = await this.prisma.post.findUnique({
      where: { id, deletedAt: null, AND: [postInScope(scope)] },
      include: postInclude(viewer?.id, true),
    })
    return post ? mapPost(post, viewer) : null
  }

  async findByShortCode(shortCode: string, scope: UniversityScope, viewer?: ViewerContext) {
    const post = await this.prisma.post.findUnique({
      where: { shortCode, deletedAt: null, AND: [postInScope(scope)] },
      include: postInclude(viewer?.id, true),
    })
    return post ? mapPost(post, viewer) : null
  }

  /** The course a post would go on, if the scope may read it. */
  findCourseDepartmentInScope(courseId: string, scope: UniversityScope) {
    return this.prisma.course.findFirst({
      where: { AND: [{ id: courseId }, courseInScope(scope)] },
      select: { id: true, departmentId: true },
    })
  }

  findIdInScope(id: string, scope: UniversityScope) {
    return this.prisma.post.findUnique({
      where: { id, deletedAt: null, AND: [postInScope(scope)] },
      select: { id: true },
    })
  }

  findNotificationTarget(id: string, scope: UniversityScope) {
    return this.prisma.post.findUnique({
      where: { id, deletedAt: null, AND: [postInScope(scope)] },
      select: { id: true, authorId: true, title: true },
    })
  }

  update(id: string, data: Prisma.PostUpdateInput, viewer?: ViewerContext) {
    return this.prisma.post
      .update({ where: { id }, data, include: postInclude(viewer?.id) })
      .then((p) => ({ post: mapPost(p, viewer), authorId: p.authorId }))
  }

  async recordView(postId: string, userId: string) {
    const existing = await this.prisma.postView.findUnique({
      where: { userId_postId: { userId, postId } },
    })
    if (!existing) {
      await this.prisma.postView.create({ data: { userId, postId } })
      await this.prisma.post.update({ where: { id: postId }, data: { views: { increment: 1 } } })
    }
  }

  async toggleReaction(postId: string, viewer: ViewerContext & { id: string }, type: ReactionType) {
    const existing = await this.prisma.reaction.findUnique({
      where: { userId_postId: { userId: viewer.id, postId } },
    })
    if (existing?.type === type) {
      await this.prisma.reaction.delete({
        where: { userId_postId: { userId: viewer.id, postId } },
      })
    } else {
      await this.prisma.reaction.upsert({
        where: { userId_postId: { userId: viewer.id, postId } },
        create: { userId: viewer.id, postId, type },
        update: { type },
      })
    }
    return this.findById(postId, viewer)
  }

  softDelete(id: string) {
    return this.prisma.post.update({ where: { id }, data: { deletedAt: new Date() } })
  }

  updateStatus(id: string, status: PostStatus, viewer?: ViewerContext) {
    return this.prisma.post
      .update({ where: { id }, data: { status }, include: postInclude(viewer?.id) })
      .then((p) => mapPost(p, viewer))
  }

  savePost(postId: string, userId: string) {
    return this.prisma.savedPost.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId },
      update: {},
    })
  }

  unsavePost(postId: string, userId: string) {
    return this.prisma.savedPost.delete({
      where: { userId_postId: { userId, postId } },
    })
  }

  async findSaved(
    viewer: ViewerContext & { id: string },
    scope: UniversityScope,
    pagination: PaginationDto,
  ) {
    const result = await paginate(
      this.prisma.post,
      {
        where: {
          AND: [{ savedBy: { some: { userId: viewer.id } }, deletedAt: null }, postInScope(scope)],
        },
        orderBy: { createdAt: 'desc' },
        include: postInclude(viewer.id),
      },
      pagination,
    )
    return { ...result, items: result.items.map((p) => mapPost(p, viewer)) }
  }

  async findByReadingList(
    listId: string,
    scope: UniversityScope,
    viewer: ViewerContext,
    pagination: PaginationDto,
  ) {
    const result = await paginate(
      this.prisma.post,
      {
        where: {
          AND: [{ readingListItems: { some: { listId } }, deletedAt: null }, postInScope(scope)],
        },
        orderBy: { createdAt: 'desc' },
        include: postInclude(viewer?.id),
      },
      pagination,
    )
    return { ...result, items: result.items.map((p) => mapPost(p, viewer)) }
  }
}
