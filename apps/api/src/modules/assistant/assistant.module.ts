import { Module } from '@nestjs/common'
import { AgentToolsModule } from '@/modules/agent-tools/agent-tools.module'
import { AssistantController } from './assistant.controller'
import { AssistantRepository } from './assistant.repository'
import { AssistantService } from './assistant.service'
import { GeminiAgentService } from './gemini-agent.service'

@Module({
  imports: [AgentToolsModule],
  controllers: [AssistantController],
  providers: [AssistantService, AssistantRepository, GeminiAgentService],
})
export class AssistantModule {}
