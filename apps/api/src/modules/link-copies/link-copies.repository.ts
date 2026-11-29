import { LinkCopyStatus } from '@/generated/prisma/enums'
import { Prisma } from '@/generated/prisma/client'
import { Injectable } from '@nestjs/common'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { PrismaService } from '@/prisma/prisma.service'
import { extractUrlsFromText, normalizeLinkUrl } from './link-candidate-url'
import type { LinkCopyRequest } from './link-copy-request'

// Longer than the 30 s release transaction, whose lock a reuse may have to wait out.
const REUSE_TRANSACTION_TIMEOUT_MS = 35_000

type AttachFileData = {
  key: string
  name: string
  size: number
  mimeType: string
  copiedFromUrl: string
}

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

  // Only active copies fill a post's slots, so replacing links does not block the post forever.
  // Removed copies still count toward the per-student limits, which sum every attempt.
  countForPost(tx: Prisma.TransactionClient, postId: string) {
    return tx.linkCopy.count({
      where: {
        postId,
        OR: [
          { status: LinkCopyStatus.QUEUED },
          { status: LinkCopyStatus.COPIED, fileId: { not: null } },
        ],
      },
    })
  }

  async newUrls(tx: Prisma.TransactionClient, postId: string, urls: string[]) {
    const existing = await tx.linkCopy.findMany({
      where: { postId, url: { in: urls } },
      select: { url: true },
    })
    const seen = new Set(existing.map(({ url }) => url))
    return urls.filter((url) => !seen.has(url))
  }

  findForUrls(postId: string, urls: string[]) {
    return this.prisma.linkCopy.findMany({
      where: { postId, url: { in: urls } },
      select: { id: true },
    })
  }

  async cancelIfQueued(id: string, db: Prisma.TransactionClient = this.prisma) {
    const unstarted = await db.linkCopy.deleteMany({
      where: { id, status: LinkCopyStatus.QUEUED, startedAt: null },
    })
    if (unstarted.count) return

    // A worker may have started since the edit read this row. Keep that attempt
    // in quota history and prevent it from attaching a file.
    await db.linkCopy.updateMany({
      where: { id, status: LinkCopyStatus.QUEUED, startedAt: { not: null } },
      data: { status: LinkCopyStatus.FAILED },
    })
  }

  findAttachment(id: string) {
    return this.prisma.linkCopy.findUnique({ where: { id }, select: { fileId: true } })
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

  // A live File (post not deleted) copied from this URL recently. Deliberately not tied to
  // LinkCopy.fileId, which is nulled when a File is deleted while another File may survive.
  findReusableFile(url: string, since: Date) {
    const normalized = normalizeLinkUrl(url) ?? url
    return this.prisma.file.findFirst({
      where: {
        copiedFromUrl: { in: [...new Set([url, normalized])] },
        copiedAt: { gte: since },
        post: { deletedAt: null },
      },
      orderBy: { copiedAt: 'desc' },
      select: { id: true },
    })
  }

  async attach(id: string, fileData: AttachFileData) {
    return this.prisma.$transaction((tx) =>
      this.attachInTransaction(tx, id, fileData, fileData.size),
    )
  }

  /**
   * Attaches a new File on the source File's stored object without downloading. Takes the same
   * per-key lock as FilesRepository.release, so a release cannot delete the object between the
   * re-check and the insert. Returns `vanished` when the source File is gone (caller fetches).
   * Records 0 bytes: reuse counts toward the link limit but not the byte budgets, which sum
   * LinkCopy.bytes.
   */
  async attachReused(id: string, sourceFileId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const source = await tx.file.findUnique({ where: { id: sourceFileId } })
        if (!source?.copiedAt) return 'vanished' as const
        // Waits for a release holding this key; the timeout below covers that wait.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${source.key}))`
        const live = await tx.file.findFirst({
          where: { id: sourceFileId, post: { deletedAt: null } },
          select: { id: true },
        })
        if (!live) return 'vanished' as const
        const copy = await tx.linkCopy.findUnique({ where: { id }, select: { url: true } })
        if (!copy) return null
        return this.attachInTransaction(
          tx,
          id,
          {
            key: source.key,
            name: source.name,
            size: source.size,
            mimeType: source.mimeType,
            copiedFromUrl: copy.url,
          },
          0,
          // Inherit the original fetch time so chained reuse cannot extend the 30-day window.
          source.copiedAt,
        )
      },
      { timeout: REUSE_TRANSACTION_TIMEOUT_MS },
    )
  }

  private async attachInTransaction(
    tx: Prisma.TransactionClient,
    id: string,
    fileData: AttachFileData,
    bytes: number,
    copiedAt = new Date(),
  ) {
    const copy = await tx.linkCopy.findUnique({ where: { id } })
    if (!copy || copy.status !== LinkCopyStatus.QUEUED) return null
    const post = await tx.post.findFirst({
      where: { id: copy.postId, deletedAt: null },
      select: { id: true, status: true, externalUrl: true, description: true },
    })
    const liveUrls = [post?.externalUrl ?? '', ...extractUrlsFromText(post?.description)]
    if (!post || !liveUrls.some((url) => normalizeLinkUrl(url) === normalizeLinkUrl(copy.url))) {
      // The worker already started, so keep the row for quota and end it now instead of leaving
      // it QUEUED until the reaper. `unreachable` is the closest reason; the owner never sees it
      // because post detail hides copies whose URL is gone.
      await tx.linkCopy.updateMany({
        where: { id, status: LinkCopyStatus.QUEUED },
        data: { status: LinkCopyStatus.FAILED, reason: LinkCopyReason.unreachable },
      })
      return null
    }
    const file = await tx.file.create({
      data: {
        postId: post.id,
        ...fileData,
        copiedAt,
      },
    })
    const changed = await tx.linkCopy.updateMany({
      where: { id, status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.COPIED, bytes, fileId: file.id },
    })
    if (!changed.count) throw new Error('Link copy was no longer queued')
    return { file, post }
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
