import { Module, OnModuleInit } from '@nestjs/common'
import { BullModule, InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { FilesModule } from '@/modules/files/files.module'
import { CronLockModule } from '@/common/cron-lock.module'
import { LINK_COPY_CONCURRENCY, LINK_COPY_QUEUE } from './link-copies.constants'
import { LinkCopiesService } from './link-copies.service'
import { LinkCopiesProcessor } from './link-copies.processor'
import { LinkCopiesReaperService } from './link-copies-reaper.service'
import { LinkCopiesRepository } from './link-copies.repository'
import { LinkCopyBucketUsageService } from './link-copy-bucket-usage.service'

@Module({
  imports: [BullModule.registerQueue({ name: LINK_COPY_QUEUE }), FilesModule, CronLockModule],
  providers: [
    LinkCopiesService,
    LinkCopiesRepository,
    LinkCopiesProcessor,
    LinkCopiesReaperService,
    LinkCopyBucketUsageService,
  ],
})
export class LinkCopiesModule implements OnModuleInit {
  constructor(@InjectQueue(LINK_COPY_QUEUE) private readonly queue: Queue) {}
  async onModuleInit() {
    await this.queue.setGlobalConcurrency(LINK_COPY_CONCURRENCY)
  }
}
