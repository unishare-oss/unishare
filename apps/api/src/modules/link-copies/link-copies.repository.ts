import { LinkCopyStatus } from '@/generated/prisma/enums'
import { Injectable } from '@nestjs/common'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { PrismaService } from '@/prisma/prisma.service'
import { extractUrlsFromText, normalizeLinkUrl } from './link-candidate-url'

@Injectable()
export class LinkCopiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createForPost(postId: string, requestedById: string, urls: string[]) {
    if (!urls.length) return []
    return this.prisma.linkCopy.createManyAndReturn({
      data: urls.map((url) => ({ postId, requestedById, url })),
      skipDuplicates: true,
      select: { id: true },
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
