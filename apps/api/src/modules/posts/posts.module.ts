import { Module } from '@nestjs/common'
import { FollowsModule } from '../follows/follows.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { TagsModule } from '../tags/tags.module'
import { TrendingModule } from '../trending/trending.module'
import { AiSummaryModule } from '../ai-summary/ai-summary.module'
import { AiModule } from '../ai/ai.module'
import { CommentsController } from './comments/comments.controller'
import { CommentsRepository } from './comments/comments.repository'
import { CommentsService } from './comments/comments.service'
import { PostsController } from './posts.controller'
import { PostsRepository } from './posts.repository'
import { PostsService } from './posts.service'
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard'
import { LinkPreviewModule } from '../link-preview/link-preview.module'

@Module({
  imports: [
    NotificationsModule,
    FollowsModule,
    TagsModule,
    TrendingModule,
    AiSummaryModule,
    // For EmbeddingService.enabled: getAiIndexStatus must report 'unsupported' rather than a
    // permanent 'preparing' when embedding is switched off.
    AiModule,
    LinkPreviewModule,
  ],
  controllers: [PostsController, CommentsController],
  providers: [
    PostsService,
    PostsRepository,
    CommentsService,
    CommentsRepository,
    UserThrottlerGuard,
  ],
  exports: [PostsService, PostsRepository, CommentsService],
})
export class PostsModule {}
