import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { CronLockService } from '@/common/cron-lock.service'
import { runWithCronLock } from '@/common/run-with-cron-lock'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LINK_COPY_QUEUE } from './link-copies.constants'
import { LinkCopiesRepository } from './link-copies.repository'

@Injectable()
export class LinkCopiesReaperService {
  private readonly logger = new Logger(LinkCopiesReaperService.name)
  constructor(
    private readonly repository: LinkCopiesRepository,
    private readonly lock: CronLockService,
    @InjectQueue(LINK_COPY_QUEUE) private readonly queue: Queue,
  ) {}

  @Cron('0 */10 * * * *')
  async reap(): Promise<void> {
    await runWithCronLock(this.lock, 'link-copy-reaper', 9 * 60_000, this.logger, async () => {
      const waiting = await this.repository.findWaiting(new Date(Date.now() - 60_000), 100)
      for (const row of waiting) {
        if (!(await this.queue.getJob(row.id))) {
          await this.repository.failQueued(row.id, LinkCopyReason.timeout)
        }
      }
      const dead = await this.repository.findDeadStarted(new Date(Date.now() - 5 * 60_000), 100)
      await this.repository.failIds(
        dead.map(({ id }) => id),
        LinkCopyReason.timeout,
      )
    })
  }
}
