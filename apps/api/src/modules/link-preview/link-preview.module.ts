import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { LinkPreviewCache } from './link-preview.cache'
import { LinkPreviewService } from './link-preview.service'

@Module({
  imports: [ConfigModule],
  providers: [LinkPreviewService, LinkPreviewCache],
  exports: [LinkPreviewService],
})
export class LinkPreviewModule {}
