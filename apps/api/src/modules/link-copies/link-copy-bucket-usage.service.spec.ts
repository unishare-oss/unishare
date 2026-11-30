import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import { Test } from '@nestjs/testing'
import { StorageService } from '@/modules/storage/storage.service'
import { LinkCopyBucketUsageService } from './link-copy-bucket-usage.service'

describe('LinkCopyBucketUsageService', () => {
  afterEach(() => jest.restoreAllMocks())

  function setup(quota = '1000') {
    const config = new ConfigService({
      S3_BUCKET: 'files',
      S3_ENDPOINT: 'https://storage.example',
      S3_ACCESS_KEY_ID: 'access',
      S3_SECRET_ACCESS_KEY: 'secret',
      STORAGE_PUBLIC_URL: 'https://files.example',
    })
    const storage = new StorageService(config, {} as never)
    storage.onModuleInit()
    const send = jest.spyOn(S3Client.prototype, 'send')
    const cache = {
      get: jest.fn(),
      set: jest.fn().mockResolvedValue(undefined),
    }
    const lock = {
      acquire: jest.fn().mockResolvedValue(true),
      release: jest.fn().mockResolvedValue(undefined),
    }
    const service = new LinkCopyBucketUsageService(
      new ConfigService({ S3_BUCKET_QUOTA_BYTES: quota }),
      storage,
      cache as never,
      lock as never,
    )
    return { service, cache, lock, send }
  }

  it('publishes the full paged bucket size and blocks admission at 70% of quota', async () => {
    const { service, cache, lock, send } = setup()
    send.mockImplementationOnce(async () => ({
      Contents: [{ Size: 300 }, { Size: 100 }],
      IsTruncated: true,
      NextContinuationToken: 'page-2',
    }))
    send.mockImplementationOnce(async () => ({ Contents: [{ Size: 300 }] }))

    await service.refresh()

    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[0][0]).toBeInstanceOf(ListObjectsV2Command)
    expect(send.mock.calls[0][0].input).toEqual({ Bucket: 'files', ContinuationToken: undefined })
    expect(send.mock.calls[1][0].input).toEqual({ Bucket: 'files', ContinuationToken: 'page-2' })
    expect(cache.set).toHaveBeenCalledWith('link-copy:bucket-usage:files', 700, 10_800_000)
    expect(lock.release).toHaveBeenCalledWith(lock.acquire.mock.calls[0][0])
    cache.get.mockResolvedValue(700)
    await expect(service.allowsCopy()).resolves.toBe(false)
    expect(cache.get).toHaveBeenCalledWith(cache.set.mock.calls[0][0])
  })

  it('refreshes under the cron lock five seconds after bootstrap', async () => {
    jest.useFakeTimers()
    const { service, cache, lock, send } = setup()
    send.mockImplementationOnce(async () => ({ Contents: [{ Size: 42 }] }))
    const module = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [{ provide: LinkCopyBucketUsageService, useValue: service }],
    }).compile()
    try {
      await module.init()
      expect(send).not.toHaveBeenCalled()

      await jest.advanceTimersByTimeAsync(5_000)

      expect(lock.acquire).toHaveBeenCalledWith('link-copy:bucket-usage:files', expect.any(Number))
      expect(cache.set).toHaveBeenCalledWith('link-copy:bucket-usage:files', 42, 10_800_000)
      expect(send).toHaveBeenCalledTimes(1)
    } finally {
      await module.close()
      jest.useRealTimers()
    }
  })

  it('skips the bucket scan when another replica holds the lock', async () => {
    const { service, cache, lock, send } = setup()
    lock.acquire.mockResolvedValue(false)

    await service.refresh()

    expect(send).not.toHaveBeenCalled()
    expect(cache.set).not.toHaveBeenCalled()
    expect(lock.release).not.toHaveBeenCalled()
  })

  it('allows requests and warns once while the first bucket total is missing', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { service, cache } = setup()
    cache.get.mockResolvedValue(undefined)

    await expect(service.allowsCopy()).resolves.toBe(true)
    await expect(service.allowsCopy()).resolves.toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)

    cache.get.mockResolvedValueOnce(700)
    await expect(service.allowsCopy()).resolves.toBe(false)
    await expect(service.allowsCopy()).resolves.toBe(true)
    await expect(service.allowsCopy()).resolves.toBe(true)
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('warns and skips storage checks when the quota is unset', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { service, cache, lock, send } = setup('')
    service.onModuleInit()

    await expect(service.allowsCopy()).resolves.toBe(true)
    await service.refresh()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(cache.get).not.toHaveBeenCalled()
    expect(lock.acquire).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
