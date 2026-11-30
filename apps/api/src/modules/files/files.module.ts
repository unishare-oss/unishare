import { Module } from '@nestjs/common'
import { PostsModule } from '@/modules/posts/posts.module'
import { AiSummaryModule } from '@/modules/ai-summary/ai-summary.module'
import { AiModule } from '@/modules/ai/ai.module'
import { StorageModule } from '@/modules/storage/storage.module'
import { FilesController } from './files.controller'
import { FilesRepository } from './files.repository'
import { FilesService } from './files.service'
import { FileReleaseService } from './file-release.service'

@Module({
  imports: [PostsModule, AiSummaryModule, AiModule, StorageModule],
  controllers: [FilesController],
  providers: [FilesService, FilesRepository, FileReleaseService],
  exports: [FilesService, FileReleaseService],
})
export class FilesModule {}
