import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager'
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Cron, CronExpression, Timeout } from '@nestjs/schedule'
import { CronLockService } from '@/common/cron-lock.service'
import { runWithCronLock } from '@/common/run-with-cron-lock'
import { StorageService } from '@/modules/storage/storage.service'

const QUOTA_SETTING = 'S3_BUCKET_QUOTA_BYTES'
const USAGE_LIMIT = 0.7
const REFRESH_LOCK_TTL_MS = 55 * 60_000
const USAGE_CACHE_TTL_MS = 3 * 60 * 60_000
const INITIAL_REFRESH_DELAY_MS = 5_000

@Injectable()
export class LinkCopyBucketUsageService implements OnModuleInit {
  private readonly logger = new Logger(LinkCopyBucketUsageService.name)
  private readonly quotaBytes: number | undefined
  private warnedMissingUsage = false

  constructor(
    config: ConfigService,
    private readonly storage: StorageService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly lock: CronLockService,
  ) {
    const quota = Number(config.get<string>(QUOTA_SETTING))
    this.quotaBytes = Number.isSafeInteger(quota) && quota > 0 ? quota : undefined
  }

  private get cacheKey(): string {
    return `link-copy:bucket-usage:${this.storage.getBucketName()}`
  }

  onModuleInit() {
    if (!this.quotaBytes) {
      this.logger.warn(
        `Link copy bucket usage guard disabled: set ${QUOTA_SETTING} to a positive byte quota`,
      )
    }
  }

  @Timeout(INITIAL_REFRESH_DELAY_MS)
  async refreshAfterStartup(): Promise<void> {
    await this.refresh()
  }

  @Cron(CronExpression.EVERY_HOUR, { waitForCompletion: true })
  async refresh(): Promise<void> {
    if (!this.quotaBytes) return
    const key = this.cacheKey
    await runWithCronLock(this.lock, key, REFRESH_LOCK_TTL_MS, this.logger, async () => {
      await this.cache.set(key, await this.storage.sumBucketObjectBytes(), USAGE_CACHE_TTL_MS)
    })
  }

  async allowsCopy(): Promise<boolean> {
    if (!this.quotaBytes) return true
    const bytes = await this.cache.get<number>(this.cacheKey)
    if (bytes != null) {
      this.warnedMissingUsage = false
      return bytes < this.quotaBytes * USAGE_LIMIT
    }
    if (!this.warnedMissingUsage) {
      this.warnedMissingUsage = true
      this.logger.warn('Link copy bucket usage has no current measurement; allowing copies')
    }
    return true
  }
}
