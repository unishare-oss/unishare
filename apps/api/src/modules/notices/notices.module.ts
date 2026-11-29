import { Module } from '@nestjs/common'
import { NoticesController, AdminNoticesController } from './notices.controller'
import { NoticesService } from './notices.service'

@Module({
  controllers: [NoticesController, AdminNoticesController],
  providers: [NoticesService],
})
export class NoticesModule {}
