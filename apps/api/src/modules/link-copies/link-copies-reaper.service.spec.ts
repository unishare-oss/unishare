import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesReaperService } from './link-copies-reaper.service'

jest.mock('@nestjs/bullmq', () => ({ InjectQueue: () => () => undefined }))

describe('LinkCopiesReaperService', () => {
  it('skips recent waiting rows and fails dead started rows from a bounded batch', async () => {
    const repository = {
      findWaiting: jest.fn().mockResolvedValue([{ id: 'old-waiting' }, { id: 'missing-job' }]),
      failQueued: jest.fn(),
      findDeadStarted: jest.fn().mockResolvedValue([{ id: 'dead-1' }, { id: 'dead-2' }]),
      failIds: jest.fn(),
    }
    const lock = {
      acquire: jest.fn().mockResolvedValue(true),
      release: jest.fn().mockResolvedValue(undefined),
    }
    const queue = {
      getJob: jest
        .fn()
        .mockResolvedValueOnce({ id: 'old-waiting' })
        .mockResolvedValueOnce(undefined),
    }
    const service = new LinkCopiesReaperService(repository as any, lock as any, queue as any)

    await service.reap()

    const cutoff = repository.findWaiting.mock.calls[0][0] as Date
    expect(Date.now() - cutoff.getTime()).toBeGreaterThanOrEqual(59_000)
    expect(repository.findWaiting).toHaveBeenCalledWith(cutoff, 100)
    expect(repository.failQueued).toHaveBeenCalledTimes(1)
    expect(repository.failQueued).toHaveBeenCalledWith('missing-job', LinkCopyReason.timeout)
    expect(repository.findDeadStarted).toHaveBeenCalledWith(expect.any(Date), 100)
    expect(repository.failIds).toHaveBeenCalledWith(['dead-1', 'dead-2'], LinkCopyReason.timeout)
  })
})
