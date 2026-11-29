import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { PostType } from '@/generated/prisma/enums'
import { FileReleaseService } from '@/modules/files/file-release.service'
import { FilesRepository } from '@/modules/files/files.repository'
import type { StorageService } from '@/modules/storage/storage.service'
import { PrismaService } from '@/prisma/prisma.service'

// Run against a disposable, migrated PostgreSQL database with RUN_DB_TESTS=1.
const describeDb = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip

describeDb('File release (e2e)', () => {
  const id = `file-release-${randomUUID()}`
  const key = `posts/${id}/shared.pdf`
  const fileIds = [`${id}-first`, `${id}-second`]
  let prisma: PrismaService | undefined
  let seeded = false

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to a disposable test database')
    prisma = new PrismaService()
    await prisma.$transaction(async (tx) => {
      await tx.university.create({
        data: { id, name: id, slug: id, shortName: 'Test' },
      })
      await tx.faculty.create({ data: { id, name: 'Faculty', universityId: id } })
      await tx.department.create({ data: { id, name: 'Department', facultyId: id } })
      await tx.course.create({ data: { id, code: 'TEST', name: 'Test course', departmentId: id } })
      await tx.user.create({ data: { id, name: 'Test student', email: `${id}@example.test` } })
      await tx.post.create({
        data: {
          id,
          shortCode: id,
          type: PostType.NOTE,
          courseId: id,
          authorId: id,
          files: {
            create: fileIds.map((fileId) => ({
              id: fileId,
              key,
              name: 'shared.pdf',
              size: 10,
              mimeType: 'application/pdf',
            })),
          },
        },
      })
    })
    seeded = true
  }, 15_000)

  afterAll(async () => {
    if (!prisma) return
    try {
      if (seeded) {
        await prisma.$transaction([
          prisma.post.delete({ where: { id } }),
          prisma.user.delete({ where: { id } }),
          prisma.course.delete({ where: { id } }),
          prisma.department.delete({ where: { id } }),
          prisma.faculty.delete({ where: { id } }),
          prisma.university.delete({ where: { id } }),
        ])
      }
    } finally {
      await prisma.$disconnect()
    }
  })

  it('serializes overlapping releases and deletes the shared object exactly once', async () => {
    const db = prisma!
    let signalFirstCleanup!: () => void
    let finishFirstCleanup!: () => void
    const firstReachedStorage = new Promise<void>((resolve) => {
      signalFirstCleanup = resolve
    })
    const firstCanFinish = new Promise<void>((resolve) => {
      finishFirstCleanup = resolve
    })
    const storage = {
      deleteFile: jest.fn(),
      deleteFolder: jest.fn(async (prefix: string) => {
        if (prefix === `reading/${fileIds[0]}`) {
          signalFirstCleanup()
          await firstCanFinish
        }
      }),
    }
    const service = new FileReleaseService(
      new FilesRepository(db),
      storage as unknown as StorageService,
    )

    const first = service.releaseFile(fileIds[0])
    let settled: Promise<PromiseSettledResult<Awaited<typeof first>>[]> = Promise.allSettled([
      first,
    ])
    try {
      await Promise.race([
        firstReachedStorage,
        first.then(() => {
          throw new Error('First release finished before reaching storage')
        }),
      ])
      settled = Promise.allSettled([first, service.releaseFile(fileIds[1])])

      // Hold the first transaction open until PostgreSQL confirms the second is waiting.
      const deadline = Date.now() + 5_000
      while (true) {
        const [{ waiting }] = await db.$queryRaw<[{ waiting: boolean }]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_locks
            WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1
              AND objid::bigint = (hashtext(${key})::bigint & 4294967295::bigint)
          ) AS waiting
        `
        if (waiting) break
        if (Date.now() >= deadline)
          throw new Error('Second release did not wait on the object lock')
        await delay(25)
      }
      expect(storage.deleteFile).not.toHaveBeenCalled()
    } finally {
      finishFirstCleanup()
      await settled
    }

    expect(await settled).toEqual(
      fileIds.map((fileId) => ({
        status: 'fulfilled',
        value: expect.objectContaining({ id: fileId }),
      })),
    )
    expect(await db.file.count({ where: { key } })).toBe(0)
    expect(storage.deleteFolder.mock.calls.map(([prefix]) => prefix)).toEqual(
      fileIds.map((fileId) => `reading/${fileId}`),
    )
    expect(storage.deleteFile.mock.calls).toEqual([[key, expect.any(AbortSignal)]])
  }, 15_000)
})
