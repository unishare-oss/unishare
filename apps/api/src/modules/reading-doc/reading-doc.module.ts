import { Module } from '@nestjs/common'
import { CronLockModule } from '@/common/cron-lock.module'
import { StorageModule } from '@/modules/storage/storage.module'
import { ReadingDocRepository } from './reading-doc.repository'
import { ReadingDocScheduler } from './reading-doc.scheduler'
import { ReadingDocService } from './reading-doc.service'

@Module({
  imports: [CronLockModule, StorageModule],
  providers: [ReadingDocRepository, ReadingDocService, ReadingDocScheduler],
  exports: [ReadingDocService],
})
export class ReadingDocModule {}
