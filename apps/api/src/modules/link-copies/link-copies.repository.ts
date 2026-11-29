import { LinkCopyStatus } from '@/generated/prisma/enums'
import { Prisma } from '@/generated/prisma/client'
import { Injectable } from '@nestjs/common'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { PrismaService } from '@/prisma/prisma.service'
import { extractUrlsFromText, normalizeLinkUrl } from './link-candidate-url'
import type { LinkCopyRequest } from './link-copy-request'

@Injectable()
export class LinkCopiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  withAdmissionLock<T>(run: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(
      async (tx) => {
        // Serializes all admissions so both student and server counts include prior commits.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(0, hashtext('link-copy-admission'))`
        return run(tx)
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    )
  }

  async usageSince(tx: Prisma.TransactionClient, since: Date, requestedById?: string) {
    const usage = await tx.linkCopy.aggregate({
      where: {
        createdAt: { gte: since },
        ...(requestedById !== undefined
          ? { requestedById }
          : {
              // Include QUEUED/COPIED rows and ordinary failures, including nullable reasons.
              OR: [
                { status: { not: LinkCopyStatus.FAILED } },
                { reason: null },
                { reason: { not: LinkCopyReason.daily_limit } },
              ],
            }),
      },
      _count: true,
      _sum: { bytes: true },
    })
    return { count: usage._count, bytes: usage._sum.bytes ?? 0 }
  }

  countUnstarted(tx: Prisma.TransactionClient) {
    return tx.linkCopy.count({ where: { status: LinkCopyStatus.QUEUED, startedAt: null } })
  }

  async newUrls(tx: Prisma.TransactionClient, postId: string, urls: string[]) {
    const existing = await tx.linkCopy.findMany({
      where: { postId, url: { in: urls } },
      select: { url: true },
    })
    const seen = new Set(existing.map(({ url }) => url))
    return urls.filter((url) => !seen.has(url))
  }

  createForPost(
    tx: Prisma.TransactionClient,
    post: Pick<LinkCopyRequest, 'id' | 'authorId'>,
    urls: string[],
    available: number,
    createdAt: Date,
  ) {
    return tx.linkCopy.createManyAndReturn({
      data: urls.map((url, index) => {
        const allowed = index < available
        return {
          postId: post.id,
          requestedById: post.authorId,
          url,
          createdAt,
          status: allowed ? LinkCopyStatus.QUEUED : LinkCopyStatus.FAILED,
          reason: allowed ? null : LinkCopyReason.daily_limit,
        }
      }),
      skipDuplicates: true,
      select: { id: true, status: true },
    })
  }

  findForJob(id: string) {
    return this.prisma.linkCopy.findUnique({
      where: { id },
      select: { id: true, postId: true, requestedById: true, url: true, status: true },
    })
  }

  markStarted(id: string) {
    return this.prisma.linkCopy.updateMany({
      where: { id, status: LinkCopyStatus.QUEUED },
      data: { startedAt: new Date() },
    })
  }

  async attach(
    id: string,
    fileData: {
      key: string
      name: string
      size: number
      mimeType: string
      copiedFromUrl: string
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const copy = await tx.linkCopy.findUnique({ where: { id } })
      if (!copy || copy.status !== LinkCopyStatus.QUEUED) return null
      const post = await tx.post.findFirst({
        where: { id: copy.postId, deletedAt: null },
        select: { id: true, status: true, externalUrl: true, description: true },
      })
      const liveUrls = [post?.externalUrl ?? '', ...extractUrlsFromText(post?.description)]
      if (!post || !liveUrls.some((url) => normalizeLinkUrl(url) === normalizeLinkUrl(copy.url))) {
        await tx.linkCopy.deleteMany({ where: { id, status: LinkCopyStatus.QUEUED } })
        return null
      }
      const file = await tx.file.create({
        data: {
          postId: post.id,
          ...fileData,
          copiedAt: new Date(),
        },
      })
      const changed = await tx.linkCopy.updateMany({
        where: { id, status: LinkCopyStatus.QUEUED },
        data: { status: LinkCopyStatus.COPIED, bytes: fileData.size, fileId: file.id },
      })
      if (!changed.count) throw new Error('Link copy was no longer queued')
      return { file, post }
    })
  }

  failQueued(id: string, reason: LinkCopyReason) {
    return this.prisma.linkCopy.updateMany({
      where: { id, status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.FAILED, reason },
    })
  }

  findWaiting(cutoff: Date, take: number) {
    return this.prisma.linkCopy.findMany({
      where: { status: LinkCopyStatus.QUEUED, startedAt: null, createdAt: { lt: cutoff } },
      select: { id: true },
      take,
      orderBy: { createdAt: 'asc' },
    })
  }

  findDeadStarted(cutoff: Date, take: number) {
    return this.prisma.linkCopy.findMany({
      where: { status: LinkCopyStatus.QUEUED, startedAt: { lt: cutoff } },
      select: { id: true },
      take,
      orderBy: { startedAt: 'asc' },
    })
  }

  failIds(ids: string[], reason: LinkCopyReason) {
    if (!ids.length) return Promise.resolve({ count: 0 })
    return this.prisma.linkCopy.updateMany({
      where: { id: { in: ids }, status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.FAILED, reason },
    })
  }
}
