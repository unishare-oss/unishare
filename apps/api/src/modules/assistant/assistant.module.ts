import { Module } from '@nestjs/common'
import { AssistantController } from './assistant.controller'
import { AssistantRepository } from './assistant.repository'
import { AssistantService } from './assistant.service'
import { GeminiAgentService } from './gemini-agent.service'

@Module({
  controllers: [AssistantController],
  providers: [AssistantService, AssistantRepository, GeminiAgentService],
})
export class AssistantModule {}
