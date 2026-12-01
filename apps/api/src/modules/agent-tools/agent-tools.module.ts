import { Module } from '@nestjs/common'
import { CollabModule } from '@/modules/collab/collab.module'
import { PostsModule } from '@/modules/posts/posts.module'
import { CoursesModule } from '@/modules/courses/courses.module'
import { ExamsModule } from '@/modules/exams/exams.module'
import { MyCoursesModule } from '@/modules/my-courses/my-courses.module'
import { PostRequestsModule } from '@/modules/post-requests/post-requests.module'
import { FilesModule } from '@/modules/files/files.module'
import { PrismaModule } from '@/prisma/prisma.module'
import { McpRepository } from '@/modules/mcp/mcp.repository'
import { McpToolsService } from '@/modules/mcp/mcp-tools.service'
import { AgentToolsService } from './agent-tools.service'

/**
 * The shared function list (US-42). It owns `McpToolsService` so the MCP module and the Assistant
 * can both use the list without importing each other.
 */
@Module({
  imports: [
    CollabModule,
    PostsModule,
    CoursesModule,
    ExamsModule,
    MyCoursesModule,
    PostRequestsModule,
    FilesModule,
    PrismaModule,
  ],
  providers: [AgentToolsService, McpToolsService, McpRepository],
  exports: [AgentToolsService],
})
export class AgentToolsModule {}
