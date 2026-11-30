import { Module } from '@nestjs/common'
import { CronLockModule } from '@/common/cron-lock.module'
import { FilesModule } from '@/modules/files/files.module'
import { TasksService } from './tasks.service'

@Module({
  imports: [CronLockModule, FilesModule],
  providers: [TasksService],
})
export class TasksModule {}
