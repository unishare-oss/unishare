import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Logger,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiCreatedResponse,
  ApiExcludeEndpoint,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { Session } from '@thallesp/nestjs-better-auth'
import type { Response } from 'express'
import type { UserSession } from '@/auth/auth.config'
import { GuestReadOnly } from '@/common/decorators/guest-read-only.decorator'
import { ResponseMessage } from '@/common/decorators/response-message.decorator'
import { ThrottleBucket } from '@/common/decorators/throttle-bucket.decorator'
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard'
import { formatSseEvent, SSE_HEADERS, SSE_KEEP_ALIVE } from '@/common/utils/sse'

/** How long a reply may be quiet before a keep-alive goes out. */
export const KEEP_ALIVE_MS = 15_000
import { AssistantService, type AssistantStreamEvent } from './assistant.service'
import { ConfirmActionDto } from './dto/confirm-action.dto'
import { RenameConversationDto } from './dto/rename-conversation.dto'
import { SendAssistantMessageDto } from './dto/send-assistant-message.dto'
import {
  AssistantActionDecisionEntity,
  AssistantActionEntity,
  AssistantSurfaceEntity,
  AssistantConversationEntity,
  AssistantMessageEntity,
  AssistantStatusEntity,
} from './entities/assistant.entity'

/**
 * The Assistant (US-41): a student's saved conversations with Gemini. Guests get 403 everywhere,
 * reads included, in the service.
 */
@ApiTags('assistant')
@GuestReadOnly()
@Controller('assistant')
export class AssistantController {
  private readonly logger = new Logger(AssistantController.name)

  constructor(private readonly assistantService: AssistantService) {}

  private async user(session: UserSession) {
    return this.assistantService.userFromSession(session.user)
  }

  @Get('status')
  @ApiOkResponse({ type: AssistantStatusEntity })
  @ResponseMessage('Assistant status fetched')
  async status(@Session() session: UserSession) {
    return this.assistantService.status(await this.user(session))
  }

  @Get('conversations')
  @ApiOkResponse({ type: [AssistantConversationEntity] })
  @ResponseMessage('Conversations fetched')
  async listConversations(@Session() session: UserSession) {
    return this.assistantService.listConversations(await this.user(session))
  }

  @Post('conversations')
  @ApiCreatedResponse({ type: AssistantConversationEntity })
  @ResponseMessage('Conversation created')
  async createConversation(@Session() session: UserSession) {
    return this.assistantService.createConversation(await this.user(session))
  }

  @Patch('conversations/:id')
  @ApiOkResponse({ type: AssistantConversationEntity })
  @ResponseMessage('Conversation renamed')
  async rename(
    @Param('id') id: string,
    @Body() dto: RenameConversationDto,
    @Session() session: UserSession,
  ) {
    return this.assistantService.rename(id, await this.user(session), dto.title)
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(@Param('id') id: string, @Session() session: UserSession) {
    await this.assistantService.remove(id, await this.user(session))
  }

  @Get('conversations/:id/messages')
  @ApiOkResponse({ type: [AssistantMessageEntity] })
  @ResponseMessage('Messages fetched')
  async getMessages(@Param('id') id: string, @Session() session: UserSession) {
    return this.assistantService.getMessages(id, await this.user(session))
  }

  @Get('conversations/:id/surfaces')
  @ApiOkResponse({ type: [AssistantSurfaceEntity] })
  @ResponseMessage('Surfaces fetched')
  async listSurfaces(@Param('id') id: string, @Session() session: UserSession) {
    return this.assistantService.listSurfaces(id, await this.user(session))
  }

  @Get('conversations/:id/actions')
  @ApiOkResponse({ type: [AssistantActionEntity] })
  @ResponseMessage('Actions fetched')
  async listActions(@Param('id') id: string, @Session() session: UserSession) {
    return this.assistantService.listActions(id, await this.user(session))
  }

  /**
   * The student's Confirm click on an action card: runs it once, with the saved arguments and any
   * changes made on the card.
   */
  @Post('actions/:id/confirm')
  @HttpCode(200)
  @ApiOkResponse({ type: AssistantActionDecisionEntity })
  @ResponseMessage('Action decided')
  async confirmAction(
    @Param('id') id: string,
    @Body() dto: ConfirmActionDto,
    @Session() session: UserSession,
  ) {
    return this.assistantService.confirmAction(id, await this.user(session), dto.edits)
  }

  @Post('actions/:id/cancel')
  @HttpCode(200)
  @ApiOkResponse({ type: AssistantActionDecisionEntity })
  @ResponseMessage('Action cancelled')
  async cancelAction(@Param('id') id: string, @Session() session: UserSession) {
    return this.assistantService.cancelAction(id, await this.user(session))
  }

  /**
   * Streams the reply over SSE, written by hand like `PostsController.aiChatStream`: the first
   * event is pulled before any header goes out, so a 403, 404, 429 or 503 is still a real status.
   */
  @Post('conversations/:id/messages')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ThrottleBucket('assistant')
  @ApiExcludeEndpoint()
  async sendMessage(
    @Param('id') id: string,
    @Body() dto: SendAssistantMessageDto,
    @Session() session: UserSession,
    @Res() res: Response,
  ) {
    // Listen before anything is awaited: Gemini can take seconds to start, and a student who
    // leaves in that time should stop the generation too. A close after the last write is the
    // normal end, not the student leaving.
    const abort = new AbortController()
    let clientGone = false
    res.on('close', () => {
      if (res.writableFinished) return
      clientGone = true
      abort.abort()
    })
    const stream = this.assistantService.sendMessage(
      id,
      await this.user(session),
      dto.text,
      abort.signal,
      dto.context,
    )
    const iterator = stream[Symbol.asyncIterator]()
    let first: IteratorResult<AssistantStreamEvent>
    try {
      first = await iterator.next()
    } catch (err) {
      // The student left, and stopping Gemini made the first pull fail: nobody to answer.
      if (clientGone) return
      throw err
    }
    if (clientGone) {
      await iterator.return?.(undefined)
      return
    }

    res.writeHead(200, SSE_HEADERS)
    res.flushHeaders?.()
    // A slow model or function can leave the stream silent for a while, which some proxies take
    // for a dead connection and close. A comment frame every so often says it is still there.
    const keepAlive = setInterval(() => {
      if (!clientGone) res.write(SSE_KEEP_ALIVE)
    }, KEEP_ALIVE_MS)

    try {
      for (let result = first; !result.done; result = await iterator.next()) {
        if (clientGone) break
        res.write(formatSseEvent(result.value))
      }
    } catch (err) {
      const status = err instanceof HttpException ? err.getStatus() : 500
      const message =
        err instanceof HttpException ? err.message : 'Something went wrong. Please try again.'
      this.logger.warn(`Assistant stream failed for conversation ${id}: ${String(err)}`)
      if (!clientGone) res.write(formatSseEvent({ type: 'error', status, message }))
    } finally {
      clearInterval(keepAlive)
      try {
        await iterator.return?.(undefined)
      } catch (err) {
        this.logger.warn(`Assistant stream cleanup failed for conversation ${id}: ${String(err)}`)
      }
      res.end()
    }
  }
}
