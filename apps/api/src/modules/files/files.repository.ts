import { Injectable } from '@nestjs/common'
import { Prisma, ReadingStatus } from '@/generated/prisma/client'
import type { ReadingDoc } from '@/modules/reading-doc/reading-doc.types'
import { PrismaService } from '@/prisma/prisma.service'
import { ConfirmFileUploadDto } from './dto/confirm-file-upload.dto'
import type { PendingUploadFile } from '@/modules/storage/pending-uploads.types'
import { PendingUploadsRepository } from '@/modules/storage/pending-uploads.repository'

const RELEASE_TIMEOUT_MS = 30_000

@Injectable()
export class FilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(postId: string, dto: ConfirmFileUploadDto) {
    return this.prisma.file.create({ data: { postId, ...dto } })
  }

  async createWithPendingClaim(postId: string, dto: PendingUploadFile, ownerId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const claim = await transaction.pendingUpload.deleteMany({
        where: PendingUploadsRepository.claimableWhere(ownerId, [dto]),
      })
      if (claim.count !== 1) return { claimed: false as const }
      const file = await transaction.file.create({ data: { postId, ...dto } })
      return { claimed: true as const, file }
    })
  }

  findById(id: string) {
    return this.prisma.file.findUnique({
      where: { id },
      include: { post: { select: { authorId: true } } },
    })
  }

  async findReadingDoc(postId: string, id: string): Promise<ReadingDoc | null> {
    const file = await this.prisma.file.findFirst({
      where: { id, postId, readingStatus: ReadingStatus.READY },
      select: { readingDoc: true },
    })
    return (file?.readingDoc as ReadingDoc | null | undefined) ?? null
  }

  incrementDownloads(id: string) {
    return this.prisma.file.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    })
  }

  release(
    id: string,
    cleanup: (key: string, remaining: number, signal: AbortSignal) => Promise<void>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        // Stop storage requests before the transaction times out and releases the lock.
        const signal = AbortSignal.timeout(RELEASE_TIMEOUT_MS - 1_000)
        const file = await tx.file.findUnique({ where: { id } })
        if (!file) return null

        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${file.key}))`
        const deleted = await tx.file.deleteMany({ where: { id } })
        if (deleted.count === 0) return null

        const remaining = await tx.file.count({ where: { key: file.key } })
        await cleanup(file.key, remaining, signal)
        return file
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: RELEASE_TIMEOUT_MS,
      },
    )
  }
}
