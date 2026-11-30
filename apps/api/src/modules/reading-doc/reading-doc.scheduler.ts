import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { CronLockService } from '@/common/cron-lock.service'
import { runWithCronLock } from '@/common/run-with-cron-lock'
import { StorageService } from '@/modules/storage/storage.service'
import { ReadingDocRepository } from './reading-doc.repository'
import { ReadingDocService } from './reading-doc.service'

const LOCK_TTL_MS = 15 * 60 * 1000

@Injectable()
export class ReadingDocScheduler {
  private readonly logger = new Logger(ReadingDocScheduler.name)

  constructor(
    private readonly lock: CronLockService,
    private readonly repository: ReadingDocRepository,
    private readonly readingDocs: ReadingDocService,
    private readonly storage: StorageService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES, { waitForCompletion: true })
  async sweep(): Promise<void> {
    try {
      await runWithCronLock(
        this.lock,
        'reading-doc-backfill',
        LOCK_TTL_MS,
        this.logger,
        async () => {
          for (const file of await this.repository.findBackfillBatch()) {
            await this.readingDocs
              .backfill(file.id, file.mimeType, () => this.storage.getObjectBuffer(file.key))
              .catch((err: Error) => {
                this.logger.warn(
                  `Failed to backfill Reading view for file ${file.id}: ${err.message}`,
                )
              })
          }
        },
      )
    } catch (err) {
      this.logger.warn(`Reading view backfill failed: ${(err as Error).message}`)
    }
  }
}
