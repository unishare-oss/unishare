import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesService } from './link-copies.service'

jest.mock('@nestjs/bullmq', () => ({ InjectQueue: () => () => undefined }))

describe('LinkCopiesService.requestFor', () => {
  it('commits candidate rows before adding jobs keyed by LinkCopy id', async () => {
    const order: string[] = []
    const repository = {
      createForPost: jest.fn(async (_postId, _userId, urls) => {
        order.push('commit')
        return urls.map((url) => ({ id: `copy-${url}` }))
      }),
      failQueued: jest.fn(),
    }
    const queue = {
      add: jest.fn(async (_name, _data, options) => {
        order.push(`queue:${options.jobId}`)
      }),
    }
    const config = {
      get: (key: string) =>
        key === 'FRONTEND_URL' ? 'https://app.example' : 'https://storage.example',
    }
    const service = new LinkCopiesService(repository as any, config as any, queue as any)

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
    const repository = {
      createForPost: jest.fn().mockResolvedValue([{ id: 'copy-1' }, { id: 'copy-2' }]),
      failQueued: jest.fn().mockResolvedValue({ count: 1 }),
    }
    const queue = {
      add: jest
        .fn()
        .mockRejectedValueOnce(new Error('queue unavailable'))
        .mockResolvedValueOnce({}),
    }
    const service = new LinkCopiesService(repository as any, { get: () => '' } as any, queue as any)
    await service.requestFor({
      id: 'post-1',
      authorId: 'user-1',
      externalUrl: 'https://files.example/a.pdf',
      description: 'https://files.example/b.pdf',
    })
    expect(repository.failQueued).toHaveBeenCalledTimes(1)
    expect(repository.failQueued).toHaveBeenCalledWith('copy-1', LinkCopyReason.unreachable)
    expect(queue.add).toHaveBeenNthCalledWith(
      2,
      'copy',
      { linkCopyId: 'copy-2' },
      expect.objectContaining({ jobId: 'copy-2' }),
    )
  })
})
