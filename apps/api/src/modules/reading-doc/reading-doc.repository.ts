import { Injectable } from '@nestjs/common'
import { IngestStatus, Prisma, ReadingStatus } from '@/generated/prisma/client'
import { PrismaService } from '@/prisma/prisma.service'
import { READING_DOC_VERSION } from './pdf-reading-doc'
import { DOCX_MIME_TYPE, type ReadingBuildResult } from './reading-doc.types'

// Bound the number of files loaded by each serial backfill sweep.
const BACKFILL_BATCH_SIZE = 5

export const needsReadingDoc: Prisma.FileWhereInput = {
  OR: [{ readingStatus: ReadingStatus.NOT_BUILT }, { readingVersion: { lt: READING_DOC_VERSION } }],
}

const backfillEligible: Prisma.FileWhereInput = {
  ...needsReadingDoc,
  mimeType: { in: ['application/pdf', DOCX_MIME_TYPE] },
  ingestStatus: { notIn: [IngestStatus.PENDING, IngestStatus.PROCESSING] },
}

@Injectable()
export class ReadingDocRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBackfillBatch() {
    return this.prisma.file.findMany({
      where: backfillEligible,
      select: { id: true, key: true, mimeType: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: BACKFILL_BATCH_SIZE,
    })
  }

  async save(id: string, result: ReadingBuildResult, backfill = false): Promise<void> {
    await this.prisma.file.updateMany({
      where: { id, ...(backfill ? backfillEligible : {}) },
      data: {
        readingDoc: result.doc ?? Prisma.DbNull,
        readingStatus: result.status,
        readingVersion: READING_DOC_VERSION,
      },
    })
  }
}
