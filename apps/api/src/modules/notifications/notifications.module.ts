import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NotificationsBus } from './notifications.bus'
import { NotificationsController } from './notifications.controller'
import { NotificationsRepository } from './notifications.repository'
import { NotificationsService } from './notifications.service'

@Module({
  imports: [ConfigModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsRepository, NotificationsBus],
  exports: [NotificationsService],
})
export class NotificationsModule {}
