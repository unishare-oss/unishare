import { Module } from '@nestjs/common'
import { isMcpEnabled } from '@/auth/auth.config'
import { AgentToolsModule } from '@/modules/agent-tools/agent-tools.module'
import { McpAuthGuard } from '@/common/guards/mcp-auth.guard'
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard'
import { McpController } from './mcp.controller'
import { McpService } from './mcp.service'

@Module({
  imports: [AgentToolsModule],
  controllers: isMcpEnabled ? [McpController] : [],
  providers: [McpService, McpAuthGuard, UserThrottlerGuard],
})
export class McpModule {}
