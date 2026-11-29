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
    store.linkCopy.count.mockResolvedValue(100)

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

  function setup(onCommit?: () => void, bucketBytes = 0) {
    const store = {
      linkCopy: {
        aggregate: jest.fn().mockResolvedValue({ _count: 0, _sum: { bytes: null } }),
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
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
      linkCopy: { updateMany: store.linkCopy.updateMany },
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
    const service = new LinkCopiesService(repository, config, queue as never, bucketUsage)

    return { service, store, queue, cache, transaction }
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
