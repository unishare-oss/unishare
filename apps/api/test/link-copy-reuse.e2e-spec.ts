import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { LinkCopyStatus, PostType } from '@/generated/prisma/enums'
import { FileReleaseService } from '@/modules/files/file-release.service'
import { FilesRepository } from '@/modules/files/files.repository'
import { LinkCopiesRepository } from '@/modules/link-copies/link-copies.repository'
import type { StorageService } from '@/modules/storage/storage.service'
import { PrismaService } from '@/prisma/prisma.service'

// Run against a disposable, migrated PostgreSQL database with RUN_DB_TESTS=1.
const describeDb = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip

describeDb('Link copy reuse (e2e)', () => {
  const id = `link-reuse-${randomUUID()}`
  const url = 'https://example.com/shared.pdf'
  const key = `posts/${id}/link-a.pdf`
  const day = 24 * 60 * 60 * 1000
  const names = ['a', 'b', 'c', 'old', 'recent', 'deleted', 'race-src', 'race-reuse']
  const posts = names.map((n) => `${id}-${n}`)
  const post = (n: string) => `${id}-${n}`
  const urlOf = (n: string) => `https://example.com/${id}/${n}.pdf`
  const keyOf = (n: string) => `posts/${id}/${n}.pdf`
  const since = () => new Date(Date.now() - 30 * day)
  const copiedA = new Date(Date.now() - 20 * day)
  let prisma: PrismaService | undefined
  let seeded = false

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to a disposable test database')
    prisma = new PrismaService()
    await prisma.$transaction(async (tx) => {
      await tx.university.create({ data: { id, name: id, slug: id, shortName: 'Test' } })
      await tx.faculty.create({ data: { id, name: 'Faculty', universityId: id } })
      await tx.department.create({ data: { id, name: 'Department', facultyId: id } })
      await tx.course.create({ data: { id, code: 'TEST', name: 'Test course', departmentId: id } })
      await tx.user.create({ data: { id, name: 'Test student', email: `${id}@example.test` } })
      for (const [index, postId] of posts.entries()) {
        const n = names[index]
        const own = ['old', 'recent', 'deleted', 'race-src'].includes(n)
        const postUrl = own ? urlOf(n) : n === 'race-reuse' ? urlOf('race-src') : url
        await tx.post.create({
          data: {
            id: postId,
            shortCode: postId,
            type: PostType.NOTE,
            courseId: id,
            authorId: id,
            externalUrl: postUrl,
            deletedAt: n === 'deleted' ? new Date() : null,
          },
        })
        await tx.linkCopy.create({
          data: {
            id: postId,
            postId,
            requestedById: id,
            url: postUrl,
            status: LinkCopyStatus.QUEUED,
          },
        })
        if (own) {
          await tx.file.create({
            data: {
              id: `${id}-file-${n}`,
              postId,
              key: keyOf(n),
              name: `${n}.pdf`,
              size: 10,
              mimeType: 'application/pdf',
              copiedFromUrl: postUrl,
              copiedAt:
                n === 'old' ? new Date(Date.now() - 31 * day) : new Date(Date.now() - 29 * day),
            },
          })
        }
      }
      await tx.file.create({
        data: {
          id: `${id}-file-a`,
          postId: posts[0],
          key,
          name: 'shared.pdf',
          size: 10,
          mimeType: 'application/pdf',
          copiedFromUrl: url,
          copiedAt: copiedA,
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
          prisma.post.deleteMany({ where: { id: { in: posts } } }),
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

  it('shares one object across posts and survives the first file being deleted', async () => {
    const db = prisma!
    const repository = new LinkCopiesRepository(db)
    const storage = { deleteFile: jest.fn(), deleteFolder: jest.fn() }
    const release = new FileReleaseService(
      new FilesRepository(db),
      storage as unknown as StorageService,
    )

    // Post B reuses A's object.
    const sourceA = await repository.findReusableFile(url, since())
    expect(sourceA?.id).toBe(`${id}-file-a`)
    const b = await repository.attachReused(posts[1], sourceA!.id)
    expect(b).toEqual(expect.objectContaining({ file: expect.objectContaining({ key }) }))
    // Reuse inherits the original fetch time, so chains cannot extend the 30-day window.
    expect((b as { file: { copiedAt: Date } }).file.copiedAt).toEqual(copiedA)
    const copyB = await db.linkCopy.findUniqueOrThrow({ where: { id: posts[1] } })
    expect(copyB).toEqual(expect.objectContaining({ status: LinkCopyStatus.COPIED, bytes: 0 }))

    // Deleting A's file keeps B's file and the object.
    await release.releaseFile(`${id}-file-a`)
    expect(storage.deleteFile).not.toHaveBeenCalled()
    expect(await db.file.count({ where: { key, postId: posts[1] } })).toBe(1)

    // A third post still reuses through B, and nothing was downloaded again.
    const sourceB = await repository.findReusableFile(url, since())
    expect(sourceB?.id).toBe((b as { file: { id: string } }).file.id)
    const c = await repository.attachReused(posts[2], sourceB!.id)
    expect(c).toEqual(expect.objectContaining({ file: expect.objectContaining({ key }) }))
    expect(await db.file.count({ where: { key } })).toBe(2)

    // Once the source is gone, reuse reports vanished.
    await release.releaseFile((b as { file: { id: string } }).file.id)
    expect(await repository.attachReused(posts[1], sourceB!.id)).toBe('vanished')
    expect(storage.deleteFile).not.toHaveBeenCalled()
  }, 15_000)

  it('only reuses files copied within 30 days from live posts', async () => {
    const repository = new LinkCopiesRepository(prisma!)
    expect(await repository.findReusableFile(urlOf('old'), since())).toBeNull()
    expect((await repository.findReusableFile(urlOf('recent'), since()))?.id).toBe(
      `${id}-file-recent`,
    )
    expect(await repository.findReusableFile(urlOf('deleted'), since())).toBeNull()
  })

  it('makes a reuse wait for a release on the same key and never attach to the deleted object', async () => {
    const db = prisma!
    const repository = new LinkCopiesRepository(db)
    let signalStorage!: () => void
    let finishStorage!: () => void
    const reachedStorage = new Promise<void>((resolve) => (signalStorage = resolve))
    const canFinish = new Promise<void>((resolve) => (finishStorage = resolve))
    const storage = {
      deleteFolder: jest.fn(),
      deleteFile: jest.fn(async () => {
        signalStorage()
        await canFinish
      }),
    }
    const release = new FileReleaseService(
      new FilesRepository(db),
      storage as unknown as StorageService,
    )
    const sourceId = `${id}-file-race-src`
    const releasing = release.releaseFile(sourceId)
    let reuse: Promise<unknown> = Promise.resolve()
    let reuseDone = false
    try {
      await Promise.race([
        reachedStorage,
        releasing.then(() => {
          throw new Error('Release finished before reaching storage')
        }),
      ])
      reuse = repository
        .attachReused(post('race-reuse'), sourceId)
        .finally(() => (reuseDone = true))
      const deadline = Date.now() + 5_000
      while (true) {
        const [{ waiting }] = await db.$queryRaw<[{ waiting: boolean }]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_locks
            WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1
              AND objid::bigint = (hashtext(${keyOf('race-src')})::bigint & 4294967295::bigint)
          ) AS waiting
        `
        if (waiting) break
        if (Date.now() >= deadline) throw new Error('Reuse did not wait on the object lock')
        await delay(25)
      }
      expect(reuseDone).toBe(false)
    } finally {
      finishStorage()
      await releasing
    }

    expect(await reuse).toBe('vanished')
    expect(await db.file.count({ where: { key: keyOf('race-src') } })).toBe(0)
    expect(storage.deleteFile).toHaveBeenCalledTimes(1)
  }, 15_000)
})
