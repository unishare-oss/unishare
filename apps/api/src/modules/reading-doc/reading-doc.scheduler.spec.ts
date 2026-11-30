import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CronLockService } from '@/common/cron-lock.service'
import type { PrismaService } from '@/prisma/prisma.service'
import type { StorageService } from '@/modules/storage/storage.service'
import { READING_DOC_VERSION } from './pdf-reading-doc'
import { ReadingDocRepository } from './reading-doc.repository'
import { ReadingDocService } from './reading-doc.service'
import { ReadingDocScheduler } from './reading-doc.scheduler'

function setup() {
  const prisma = {
    file: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'f1', key: 'first', mimeType: 'application/pdf' },
        { id: 'f2', key: 'second', mimeType: 'application/pdf' },
      ]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const lock = {
    acquire: jest.fn().mockResolvedValue(true),
    release: jest.fn().mockResolvedValue(undefined),
  }
  const storage = { getObjectBuffer: jest.fn(), putObject: jest.fn().mockResolvedValue(undefined) }
  const repository = new ReadingDocRepository(prisma as unknown as PrismaService)
  const scheduler = new ReadingDocScheduler(
    lock as unknown as CronLockService,
    repository,
    new ReadingDocService(repository, storage as unknown as StorageService),
    storage as unknown as StorageService,
  )
  return { scheduler, prisma, lock, storage }
}

describe('ReadingDocScheduler', () => {
  it('backfills a Word file with its images', async () => {
    const { scheduler, prisma, storage } = setup()
    const docx = readFileSync(join(__dirname, '../../../test/fixtures/reading.docx'))
    prisma.file.findMany.mockResolvedValue([
      {
        id: 'f1',
        key: 'first',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      },
    ])
    storage.getObjectBuffer.mockResolvedValue(docx)

    await scheduler.sweep()

    expect(storage.putObject).toHaveBeenCalledWith(
      'reading/f1/1.png',
      expect.any(Buffer),
      'image/png',
    )
    expect(prisma.file.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          readingStatus: 'READY',
          readingDoc: expect.objectContaining({ source: 'docx' }),
        }),
      }),
    )
  })

  it('skips a sweep when another replica holds the lock', async () => {
    const { scheduler, prisma, lock } = setup()
    lock.acquire.mockResolvedValue(false)

    await scheduler.sweep()

    expect(prisma.file.findMany).not.toHaveBeenCalled()
    expect(lock.release).not.toHaveBeenCalled()
  })

  it('retries a transient storage failure on a later sweep', async () => {
    const { scheduler, prisma, storage } = setup()
    const validPdf = readFileSync(join(__dirname, '../../../test/fixtures/golden/document.pdf'))
    prisma.file.findMany.mockResolvedValue([
      { id: 'f1', key: 'first', mimeType: 'application/pdf' },
    ])
    storage.getObjectBuffer
      .mockRejectedValueOnce(new Error('storage unavailable'))
      .mockResolvedValueOnce(validPdf)

    await scheduler.sweep()
    expect(prisma.file.updateMany).not.toHaveBeenCalled()

    await scheduler.sweep()
    expect(prisma.file.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'f1' }),
        data: expect.objectContaining({ readingStatus: 'READY' }),
      }),
    )
  })

  it('processes eligible PDFs serially and keeps going after a builder failure', async () => {
    const { scheduler, prisma, lock, storage } = setup()
    const validPdf = readFileSync(join(__dirname, '../../../test/fixtures/golden/document.pdf'))
    storage.getObjectBuffer.mockResolvedValueOnce(Buffer.from('damaged PDF'))
    storage.getObjectBuffer.mockImplementationOnce(async () => {
      expect(prisma.file.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'f1' }),
          data: expect.objectContaining({
            readingStatus: 'FAILED',
            readingVersion: READING_DOC_VERSION,
          }),
        }),
      )
      return validPdf
    })

    await scheduler.sweep()

    expect(prisma.file.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          mimeType: {
            in: [
              'application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ],
          },
          ingestStatus: { notIn: ['PENDING', 'PROCESSING'] },
          OR: [{ readingStatus: 'NOT_BUILT' }, { readingVersion: { lt: READING_DOC_VERSION } }],
        },
        take: 5,
      }),
    )
    expect(prisma.file.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'f2' }),
        data: expect.objectContaining({
          readingStatus: 'READY',
          readingVersion: READING_DOC_VERSION,
          readingDoc: expect.objectContaining({ source: 'pdf' }),
        }),
      }),
    )
    expect(lock.release).toHaveBeenCalledWith('reading-doc-backfill')
  })
})
