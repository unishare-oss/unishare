import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopyStatus } from '@/generated/prisma/enums'
import type { PrismaService } from '@/prisma/prisma.service'
import { ConfigService } from '@nestjs/config'
import { LinkCopyBucketUsageService } from './link-copy-bucket-usage.service'
import { LinkCopiesRepository } from './link-copies.repository'
import { LinkCopiesService } from './link-copies.service'

jest.mock('@nestjs/bullmq', () => ({ InjectQueue: () => () => undefined }))

describe('LinkCopiesService.requestFor', () => {
  const post = {
    id: 'post-1',
    authorId: 'user-1',
    externalUrl: 'https://files.example/a.pdf',
    description: 'https://news.example/story https://files.example/b.pdf',
  }

  it.each([
    [500, 0, 0],
    [1, 1024 ** 3, 0],
    [0, 0, 100],
  ])(
    'denies copies with %i daily attempts, %i daily bytes and %i waiting jobs',
    async (attempts, bytes, waiting) => {
      const { service, store, queue } = setup()
      store.linkCopy.aggregate.mockResolvedValueOnce({ _count: 0, _sum: { bytes: null } })
      store.linkCopy.aggregate.mockResolvedValueOnce({ _count: attempts, _sum: { bytes } })
      queue.getWaitingCount.mockResolvedValue(waiting)

      await service.requestFor(post)

      expect(store.linkCopy.createManyAndReturn).toHaveBeenCalledWith(
        expect.objectContaining({
          data: ['a.pdf', 'b.pdf'].map((file) => ({
            postId: post.id,
            requestedById: post.authorId,
            url: `https://files.example/${file}`,
            createdAt: expect.any(Date),
            status: LinkCopyStatus.FAILED,
            reason: LinkCopyReason.daily_limit,
          })),
        }),
      )
      expect(queue.add).not.toHaveBeenCalled()
    },
  )

  it.each([
    [20, null],
    [1, 100 * 1024 ** 2],
  ])(
    'denies a candidate when the student has %i attempts and %s bytes',
    async (attempts, bytes) => {
      const { service, store, queue } = setup()
      store.linkCopy.aggregate.mockResolvedValueOnce({ _count: attempts, _sum: { bytes } })

      await service.requestFor({ ...post, description: 'https://news.example/story' })

      expect(store.linkCopy.createManyAndReturn).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            {
              postId: post.id,
              requestedById: post.authorId,
              url: post.externalUrl,
              createdAt: expect.any(Date),
              status: LinkCopyStatus.FAILED,
              reason: LinkCopyReason.daily_limit,
            },
          ],
        }),
      )
      expect(queue.add).not.toHaveBeenCalled()
    },
  )

  it('uses the remaining slot once across all candidates in a post', async () => {
    const { service, store, queue } = setup()
    store.linkCopy.aggregate.mockResolvedValueOnce({ _count: 19, _sum: { bytes: 0 } })

    await expect(service.requestFor(post)).resolves.toEqual([
      { id: `copy-${post.externalUrl}`, status: LinkCopyStatus.QUEUED },
      { id: 'copy-https://files.example/b.pdf', status: LinkCopyStatus.FAILED },
    ])
    expect(queue.add).toHaveBeenCalledTimes(1)
  })

  it('does not let a student already at their cap exhaust the server allowance', async () => {
    const { service, store, queue } = setup()
    let denied = 0
    store.linkCopy.aggregate.mockImplementation(async ({ where }) => {
      if (where.requestedById) {
        return {
          _count: where.requestedById === post.authorId ? 20 + denied : 0,
          _sum: { bytes: 0 },
        }
      }
      const includesDenied =
        !where.OR ||
        where.OR.some(
          (filter: Record<string, unknown>) =>
            filter.status === LinkCopyStatus.FAILED || filter.reason === LinkCopyReason.daily_limit,
        )
      return { _count: 499 + (includesDenied ? denied : 0), _sum: { bytes: 0 } }
    })
    for (const id of ['spam-1', 'spam-2']) {
      const copies = await service.requestFor({ ...post, id })
      denied += copies.filter(({ status }) => status === LinkCopyStatus.FAILED).length
    }

    expect(denied).toBe(4)
    await expect(
      service.requestFor({
        ...post,
        id: 'other-post',
        authorId: 'other-student',
        description: null,
      }),
    ).resolves.toEqual([{ id: `copy-${post.externalUrl}`, status: LinkCopyStatus.QUEUED }])
    expect(queue.add).toHaveBeenCalledTimes(1)
  })

  it('uses rolling student usage and server usage since UTC midnight under the admission lock', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-29T03:04:05.000Z'))
    try {
      const { service, store } = setup()
      await service.requestFor(post)

      const [sql] = store.$queryRaw.mock.calls[0]
      expect(sql.join('?')).toContain('pg_advisory_xact_lock')
      expect(store.$queryRaw).toHaveBeenCalledTimes(1)
      expect(store.linkCopy.createManyAndReturn).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({ createdAt: new Date('2026-11-29T03:04:05.000Z') }),
          ]),
        }),
      )
      const aggregates = store.linkCopy.aggregate
      expect(store.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        aggregates.mock.invocationCallOrder[0],
      )
      expect(aggregates).toHaveBeenNthCalledWith(1, {
        where: {
          requestedById: post.authorId,
          createdAt: { gte: new Date('2026-11-28T03:04:05.000Z') },
        },
        _count: true,
        _sum: { bytes: true },
      })
      expect(aggregates).toHaveBeenNthCalledWith(2, {
        where: {
          createdAt: { gte: new Date('2026-11-29T00:00:00.000Z') },
          OR: [
            { status: { not: LinkCopyStatus.FAILED } },
            { reason: null },
            { reason: { not: LinkCopyReason.daily_limit } },
          ],
        },
        _count: true,
        _sum: { bytes: true },
      })
    } finally {
      jest.useRealTimers()
    }
  })

  it('reads Redis before the transaction and counts unsubmitted jobs under the lock', async () => {
    const { service, store, queue, cache, transaction } = setup()
    store.linkCopy.count.mockImplementation(async ({ where }) => (where.postId ? 0 : 100))

    const copies = await service.requestFor(post)

    const started = transaction.mock.invocationCallOrder[0]
    expect(cache.get.mock.invocationCallOrder[0]).toBeLessThan(started)
    expect(queue.getWaitingCount.mock.invocationCallOrder[0]).toBeLessThan(started)
    expect(store.linkCopy.count.mock.invocationCallOrder[0]).toBeGreaterThan(
      store.$queryRaw.mock.invocationCallOrder[0],
    )
    expect(copies.map(({ status }) => status)).toEqual([
      LinkCopyStatus.FAILED,
      LinkCopyStatus.FAILED,
    ])
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('records daily_limit and enqueues nothing when cached bucket usage reaches 70%', async () => {
    const { service, queue } = setup(undefined, 700)

    await expect(service.requestFor(post)).resolves.toEqual([
      { id: `copy-${post.externalUrl}`, status: LinkCopyStatus.FAILED },
      { id: 'copy-https://files.example/b.pdf', status: LinkCopyStatus.FAILED },
    ])
    expect(queue.add).not.toHaveBeenCalled()
  })

  it('releases a removed copy, requests the replacement, and leaves an equivalent link alone', async () => {
    const { service, store, queue, releaseFile } = setup()
    const before = {
      externalUrl: 'https://files.example/old.pdf',
      description: 'https://files.example/keep.pdf#chapter-1',
    }
    const after = {
      externalUrl: 'https://files.example/new.pdf',
      description: 'https://files.example/keep.pdf#chapter-2',
    }
    store.linkCopy.findMany.mockResolvedValueOnce([{ id: 'old-copy' }]).mockResolvedValueOnce([])
    store.linkCopy.deleteMany.mockResolvedValueOnce({ count: 0 })
    store.linkCopy.findUnique.mockResolvedValueOnce({ fileId: 'old-file' })

    await service.syncOnEdit(post, before, after)

    expect(store.linkCopy.findMany).toHaveBeenCalledWith({
      where: { postId: post.id, url: { in: ['https://files.example/old.pdf'] } },
      select: { id: true },
    })
    expect(releaseFile).toHaveBeenCalledWith('old-file')
    expect(store.linkCopy.deleteMany).toHaveBeenCalledTimes(1)
    expect(store.linkCopy.deleteMany).toHaveBeenCalledWith({
      where: { id: 'old-copy', status: LinkCopyStatus.QUEUED, startedAt: null },
    })
    expect(queue.add.mock.calls.map(([, data]) => data)).toEqual([
      { linkCopyId: 'copy-https://files.example/new.pdf' },
    ])
  })

  it('leaves an unchanged link alone even if it moves out of the initial copy slots', async () => {
    const { service, store, queue, releaseFile } = setup()
    const before = {
      description:
        'https://files.example/a.pdf https://files.example/b.pdf https://files.example/c.pdf',
    }
    const after = { ...before, externalUrl: 'https://files.example/new.pdf' }

    await service.syncOnEdit(post, before, after)

    expect(releaseFile).not.toHaveBeenCalled()
    expect(store.linkCopy.deleteMany).not.toHaveBeenCalled()
    expect(queue.add.mock.calls.map(([, data]) => data)).toEqual([
      { linkCopyId: 'copy-https://files.example/new.pdf' },
    ])
  })

  it('does not queue a copy again while the same source link is on the post', async () => {
    const { service, store, queue } = setup()
    const before = { externalUrl: 'https://files.example/a.pdf' }
    const after = { externalUrl: 'https://files.example/a.pdf?utm_source=new#page=2' }
    store.linkCopy.findMany.mockResolvedValue([{ url: before.externalUrl, fileId: null }])

    await expect(
      service.requestFor({ id: post.id, authorId: post.authorId, ...before }),
    ).resolves.toEqual([])
    await service.syncOnEdit(post, before, after)

    expect(queue.add).not.toHaveBeenCalled()
    expect(store.linkCopy.deleteMany).not.toHaveBeenCalled()
  })

  it('keeps the author at quota after removing and re-adding an attempted URL', async () => {
    const { service, store, queue } = setup()
    const before = { externalUrl: post.externalUrl }
    const oldCopy = { id: 'old-copy', url: post.externalUrl, status: LinkCopyStatus.COPIED }
    const rows = [oldCopy]
    store.linkCopy.findMany.mockImplementation(async ({ where }) =>
      rows.filter((row) => where.url.in.includes(row.url)),
    )
    store.linkCopy.deleteMany.mockImplementation(async ({ where }) => {
      if (where.status === LinkCopyStatus.QUEUED || !rows.length) return { count: 0 }
      rows.pop()
      return { count: 1 }
    })
    store.linkCopy.findUnique.mockResolvedValue({ fileId: 'old-file' })
    store.linkCopy.aggregate.mockImplementation(async ({ where }) => ({
      _count: where.requestedById === post.authorId ? 19 + rows.length : 0,
      _sum: { bytes: 0 },
    }))

    await service.syncOnEdit(post, before, {})
    await service.syncOnEdit(post, {}, before)
    await service.syncOnEdit(post, before, {
      ...before,
      description: 'https://files.example/new.pdf',
    })

    expect(rows).toEqual([oldCopy])
    expect(queue.add).not.toHaveBeenCalled()
    expect(store.linkCopy.createManyAndReturn).toHaveBeenCalledTimes(1)
    expect(store.linkCopy.createManyAndReturn).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          url: 'https://files.example/new.pdf',
          requestedById: post.authorId,
          status: LinkCopyStatus.FAILED,
          reason: LinkCopyReason.daily_limit,
        }),
      ],
      skipDuplicates: true,
      select: { id: true, status: true },
    })
  })

  it('shares three slots between create and added-only edits', async () => {
    const { service, store, queue } = setup()
    const rows: string[] = []
    store.linkCopy.count.mockImplementation(async ({ where }) =>
      where.postId === post.id ? rows.length : 0,
    )
    store.linkCopy.createManyAndReturn.mockImplementation(async ({ data }) =>
      data.map(({ url, status }) => {
        rows.push(url)
        return { id: url, status }
      }),
    )
    const after = {
      ...post,
      description: `${post.description} https://files.example/c.pdf https://files.example/d.pdf`,
    }

    await service.requestFor(post)
    await service.syncOnEdit(post, post, after)
    await service.syncOnEdit(post, after, {
      ...after,
      description: `${after.description} https://files.example/e.pdf`,
    })

    expect(rows).toEqual([
      'https://files.example/a.pdf',
      'https://files.example/b.pdf',
      'https://files.example/c.pdf',
    ])
    expect(queue.add).toHaveBeenCalledTimes(3)
  })

  it('cancels an unstarted copy on a removed-only edit and refuses a stale attach', async () => {
    const { service, repository, store, queue, releaseFile } = setup()
    const copy = { id: 'queued-copy', status: LinkCopyStatus.QUEUED, startedAt: null }
    let queued = true
    store.linkCopy.findMany.mockResolvedValueOnce([copy])
    store.linkCopy.findUnique.mockImplementation(async () => (queued ? copy : null))
    store.linkCopy.deleteMany.mockImplementation(async ({ where }) => {
      if (where.status !== copy.status || where.startedAt !== copy.startedAt) return { count: 0 }
      queued = false
      return { count: 1 }
    })

    await service.syncOnEdit(post, { externalUrl: post.externalUrl }, {})

    expect(queued).toBe(false)
    expect(queue.add).not.toHaveBeenCalled()
    expect(releaseFile).not.toHaveBeenCalled()
    await expect(
      repository.attach(copy.id, {
        key: 'posts/user-1/link-queued-copy.pdf',
        name: 'a.pdf',
        size: 12,
        mimeType: 'application/pdf',
        copiedFromUrl: post.externalUrl,
      }),
    ).resolves.toBeNull()
  })

  describe('per-post cap counts only active copies', () => {
    type Row = { status: LinkCopyStatus; fileId: string | null }
    const removed: Row = { status: LinkCopyStatus.COPIED, fileId: null }
    const copied: Row = { status: LinkCopyStatus.COPIED, fileId: 'file' }
    const queued: Row = { status: LinkCopyStatus.QUEUED, fileId: null }

    function requestWith(rows: Row[]) {
      const ctx = setup()
      ctx.store.linkCopy.count.mockImplementation(
        async ({ where }: { where: { OR?: { status: LinkCopyStatus; fileId?: unknown }[] } }) =>
          rows.filter((row) =>
            where.OR?.some(
              (clause) => clause.status === row.status && (!clause.fileId || row.fileId !== null),
            ),
          ).length,
      )
      return ctx
    }

    it('lets a post with three removed copies copy a new link', async () => {
      const { service, store } = requestWith([removed, removed, removed])
      await service.requestFor({ ...post, externalUrl: 'https://files.example/new.pdf' })
      expect(store.linkCopy.createManyAndReturn).toHaveBeenCalled()
    })

    it('stops a post with three active copies from copying another link', async () => {
      const { service, store } = requestWith([copied, queued, copied])
      await service.requestFor({ ...post, externalUrl: 'https://files.example/new.pdf' })
      expect(store.linkCopy.createManyAndReturn).not.toHaveBeenCalled()
    })
  })

  function setup(onCommit?: () => void, bucketBytes = 0) {
    const store = {
      linkCopy: {
        aggregate: jest.fn().mockResolvedValue({ _count: 0, _sum: { bytes: null } }),
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createManyAndReturn: jest.fn(
          async ({ data }: { data: { url: string; status: LinkCopyStatus }[] }) =>
            data.map((row) => ({ id: `copy-${row.url}`, status: row.status })),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    }
    const transaction = jest.fn(async (run: (tx: typeof store) => Promise<unknown>) => {
      const result = await run(store)
      onCommit?.()
      return result
    })
    const repository = new LinkCopiesRepository({
      linkCopy: store.linkCopy,
      $transaction: transaction,
    } as unknown as PrismaService)
    const queue = { add: jest.fn(), getWaitingCount: jest.fn().mockResolvedValue(0) }
    const cache = { get: jest.fn().mockResolvedValue(bucketBytes) }
    const config = new ConfigService({ S3_BUCKET_QUOTA_BYTES: '1000' })
    const bucketUsage = new LinkCopyBucketUsageService(
      config,
      { getBucketName: () => 'test' } as never,
      cache as never,
      {} as never,
    )
    const releaseFile = jest.fn()
    const service = new LinkCopiesService(repository, config, queue as never, bucketUsage, {
      releaseFile,
    } as never)

    return { service, repository, store, queue, cache, transaction, releaseFile }
  }

  it('commits candidate rows before adding jobs keyed by LinkCopy id', async () => {
    const order: string[] = []
    const { service, queue } = setup(() => order.push('commit'))
    queue.add.mockImplementation(async (_name, _data, options) => {
      order.push(`queue:${options.jobId}`)
    })

    await service.requestFor({
      id: 'post-1',
      authorId: 'user-1',
      externalUrl: 'https://files.example/a.pdf',
      description: 'https://news.example/story https://files.example/b.docx',
    })

    expect(order).toEqual([
      'commit',
      'queue:copy-https://files.example/a.pdf',
      'queue:copy-https://files.example/b.docx',
    ])
    expect(queue.add).toHaveBeenCalledWith(
      'copy',
      { linkCopyId: 'copy-https://files.example/a.pdf' },
      expect.objectContaining({ jobId: 'copy-https://files.example/a.pdf' }),
    )
  })
  it('fails the copy whose enqueue rejects and continues enqueuing the remaining rows', async () => {
    const { service, store, queue } = setup()
    queue.add.mockRejectedValueOnce(new Error('queue unavailable')).mockResolvedValueOnce({})
    await service.requestFor(post)
    expect(store.linkCopy.updateMany).toHaveBeenCalledTimes(1)
    expect(store.linkCopy.updateMany).toHaveBeenCalledWith({
      where: { id: `copy-${post.externalUrl}`, status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.FAILED, reason: LinkCopyReason.unreachable },
    })
    expect(queue.add).toHaveBeenNthCalledWith(
      2,
      'copy',
      { linkCopyId: 'copy-https://files.example/b.pdf' },
      expect.objectContaining({ jobId: 'copy-https://files.example/b.pdf' }),
    )
  })
})
