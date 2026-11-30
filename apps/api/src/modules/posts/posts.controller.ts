import { RequireFeature } from '@/config/require-feature.decorator'
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiCreatedResponse,
  ApiExcludeEndpoint,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger'
import type { Response } from 'express'
import { Throttle } from '@nestjs/throttler'
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard'
import { ThrottleBucket } from '@/common/decorators/throttle-bucket.decorator'
import { UniversityScopeParam } from '@/common/decorators/university-scope.decorator'
import type { UniversityScope } from '@/common/university-scope'
import { Roles, Session } from '@thallesp/nestjs-better-auth'
import { IsArray, IsString, MinLength, MaxLength, Matches, ArrayMaxSize } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'
import { UserRole } from '@/generated/prisma/client'
import { PaginationDto } from '@/common/dto/pagination.dto'
import { ResponseMessage } from '@/common/decorators/response-message.decorator'
import { GuestReadOnly } from '@/common/decorators/guest-read-only.decorator'
import { formatSseEvent, SSE_HEADERS } from '@/common/utils/sse'
import { UserSession } from '@/auth/auth.config'
import { PostsService } from './posts.service'
import { TrendingService } from '@/modules/trending/trending.service'
import { CreatePostDto } from './dto/create-post.dto'
import { ListPostsDto } from './dto/list-posts.dto'
import { UpdatePostDto } from './dto/update-post.dto'
import { UpdatePostStatusDto } from './dto/update-post-status.dto'
import { ReactToPostDto } from './dto/react-to-post.dto'
import { AiChatDto, AiChatResponseDto } from './dto/ai-chat.dto'
import { PracticeQuizDto } from './dto/practice-quiz.dto'
import { AiIndexStatusDto } from './dto/ai-index-status.dto'
import { PostDetailEntity } from './entities/post.entity'
import { PaginatedPostEntity } from './entities/paginated-post.entity'
import { LinkPreviewService } from '../link-preview/link-preview.service'
import { LinkPreviewResponseDto } from '../link-preview/link-preview-response.dto'

class TagPostDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MinLength(2, { each: true })
  @MaxLength(50, { each: true })
  @Matches(/^[a-z0-9\s\-&()]+$/i, { each: true, message: 'Invalid tag name' })
  tags: string[]
}

@ApiTags('posts')
@GuestReadOnly()
@Controller('posts')
export class PostsController {
  private readonly logger = new Logger(PostsController.name)

  constructor(
    private readonly postsService: PostsService,
    private readonly trendingService: TrendingService,
    private readonly linkPreviewService: LinkPreviewService,
  ) {}

  @Post()
  @UseGuards(UserThrottlerGuard)
  @ThrottleBucket('post-write')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiCreatedResponse({ type: PostDetailEntity })
  @ApiNotFoundResponse({ description: 'Course not found in your university' })
  @ResponseMessage('Post created successfully')
  create(
    @Body() dto: CreatePostDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.create(dto, session.user.id, session.user.departmentId, scope)
  }

  @Get()
  @ApiOkResponse({ type: PaginatedPostEntity })
  @ResponseMessage('Posts fetched successfully')
  findAll(
    @Query() query: ListPostsDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.findAll(query, scope, {
      role: session?.user?.role as UserRole | undefined,
      id: session?.user?.id,
    })
  }

  @Get('saved')
  @ApiOkResponse({ type: PaginatedPostEntity })
  @ResponseMessage('Saved posts fetched successfully')
  getSavedPosts(
    @Query() query: PaginationDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.getSavedPosts(session.user.id, scope, query)
  }

  /**
   * Title, description and image for a link in a post, for the preview card. The same fetch and
   * address checks as chat's, with its own rate limit. Guests get no previews: each one is a
   * server-side request, and every new guest would bring a fresh limit.
   */
  @Get('link-preview')
  @RequireFeature('linkPreviews')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ThrottleBucket('post-link-preview')
  @ApiOkResponse({ type: LinkPreviewResponseDto, description: 'Link preview metadata' })
  @ResponseMessage('Link preview fetched successfully')
  getLinkPreview(@Query('url') url: string, @Session() session: UserSession) {
    if (session.user.isAnonymous) throw new ForbiddenException('Sign in to see link previews')
    return this.linkPreviewService.getLinkPreview(url)
  }

  @Get('s/:shortCode')
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Post fetched successfully')
  findByShortCode(
    @Param('shortCode') shortCode: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.findByShortCode(shortCode, scope, {
      role: session?.user?.role as UserRole | undefined,
      id: session?.user?.id,
    })
  }

  @Get('search')
  @ApiOkResponse({ description: 'Search results with pagination' })
  @ResponseMessage('Search completed successfully')
  search(
    @Query('q') q: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    const pageNum = parseInt(page, 10) || 1
    const limitNum = parseInt(limit, 10) || 20
    return this.postsService.searchPosts(q, scope, limitNum, pageNum)
  }

  @Get('trending')
  @ApiQuery({
    name: 'page',
    type: Number,
    required: false,
    description: 'Page number (1-indexed)',
  })
  @ApiQuery({
    name: 'limit',
    type: Number,
    required: false,
    description: 'Results per page',
  })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        success: true,
        data: {
          posts: [
            {
              id: 'post123',
              title: 'Linear Algebra Notes',
              trendingScore: 42.5,
              views: 150,
              createdAt: '2026-03-19T12:00:00Z',
            },
          ],
          total: 250,
          page: 1,
          limit: 20,
        },
      },
    },
  })
  @ResponseMessage('Trending posts fetched successfully')
  async getTrendingPosts(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    const pageNum = parseInt(page, 10) || 1
    const limitNum = parseInt(limit, 10) || 20
    return this.trendingService.getTrendingPosts(scope, limitNum, pageNum)
  }

  @Get(':id/ai-index-status')
  @ApiOperation({ summary: 'Progress of document indexing for AI chat' })
  @ApiOkResponse({ type: AiIndexStatusDto })
  @ResponseMessage('AI index status fetched successfully')
  getAiIndexStatus(@Param('id') id: string, @UniversityScopeParam() scope: UniversityScope) {
    return this.postsService.getAiIndexStatus(id, scope)
  }

  @Get(':id')
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Post fetched successfully')
  findOne(
    @Param('id') id: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.findOne(id, scope, {
      role: session?.user?.role as UserRole | undefined,
      id: session?.user?.id,
    })
  }

  @Post(':id/save')
  @ResponseMessage('Post saved successfully')
  savePost(
    @Param('id') id: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.savePost(id, session.user.id, scope)
  }

  @Delete(':id/save')
  @ResponseMessage('Post unsaved successfully')
  unsavePost(@Param('id') id: string, @Session() session: UserSession) {
    return this.postsService.unsavePost(id, session.user.id)
  }

  @Post(':id/react')
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Reaction updated')
  react(
    @Param('id') id: string,
    @Body() dto: ReactToPostDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.toggleReaction(
      id,
      dto,
      session.user.id,
      scope,
      session.user.role as UserRole,
    )
  }

  @Patch(':id/status')
  @Roles(['MODERATOR', 'ADMIN'])
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Post status updated successfully')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdatePostStatusDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.updateStatus(id, dto, scope, {
      id: session.user.id,
      role: session.user.role as UserRole,
    })
  }

  @Patch(':id')
  @UseGuards(UserThrottlerGuard)
  @ThrottleBucket('post-write')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Post updated successfully')
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.update(id, dto, session.user.id, scope)
  }

  @Delete(':id')
  @ResponseMessage('Post deleted successfully')
  remove(
    @Param('id') id: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.remove(id, session.user.id, session.user.role as UserRole, scope)
  }

  @Post(':id/ai-chat')
  @RequireFeature('aiChat')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ThrottleBucket('ai-chat')
  @ApiOperation({ summary: 'Chat with a post using AI' })
  @ApiOkResponse({ type: AiChatResponseDto, description: 'AI response to the user message' })
  @ResponseMessage('AI response generated')
  aiChat(
    @Param('id') id: string,
    @Body() dto: AiChatDto,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.chatWithPost(id, dto, scope)
  }

  /**
   * Questions the student might ask about a post, for the chat panel's one-tap suggestions.
   * Hidden from Swagger like the other chat helpers; the frontend reads it with `fetch`.
   */
  @Get(':id/ai-chat/suggestions')
  @RequireFeature('aiChat')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ThrottleBucket('ai-chat')
  @ApiExcludeEndpoint()
  @ResponseMessage('Suggested questions generated')
  aiChatSuggestions(@Param('id') id: string, @UniversityScopeParam() scope: UniversityScope) {
    return this.postsService.suggestedQuestions(id, scope)
  }

  /**
   * Practice questions about a post, as A2UI messages for the chat to draw.
   *
   * Excluded from Swagger like the stream endpoint: the response is A2UI protocol messages, not
   * a contract Orval should generate a hook for, and the frontend reads it with `fetch`. Shares
   * the `ai-chat` bucket, because it costs an LLM call just as a chat turn does.
   */
  @Post(':id/ai-chat/quiz')
  @RequireFeature('aiChat')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ThrottleBucket('ai-chat')
  @ApiExcludeEndpoint()
  @ResponseMessage('Practice questions generated')
  aiChatQuiz(
    @Param('id') id: string,
    @Body() dto: PracticeQuizDto,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.practiceQuiz(id, dto, scope)
  }

  /**
   * The same answer as `aiChat`, streamed.
   *
   * A POST rather than `@Sse()`, because EventSource can only issue GETs and the conversation
   * history — up to 20 messages of 4000 characters — does not belong in a query string. The
   * frames are therefore written by hand; `ResponseInterceptor` leaves them alone both because
   * `@Res()` takes the response out of Nest's hands and because it already skips
   * `accept: text/event-stream`.
   *
   * Hidden from Swagger with `@ApiExcludeEndpoint`. An SSE endpoint generates nothing useful
   * through Orval — the frontend calls it with `fetch` directly — and excluding it keeps
   * openapi.json, and every generated hook, byte-identical.
   *
   * Guarded and throttled exactly as `aiChat` is. Note the buckets are per-handler, so a user has
   * 20 streamed turns and 20 one-shot turns per minute rather than 20 shared; the frontend only
   * uses one path at a time.
   */
  @Post(':id/ai-chat/stream')
  @RequireFeature('aiChat')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ThrottleBucket('ai-chat')
  @ApiExcludeEndpoint()
  async aiChatStream(
    @Param('id') id: string,
    @Body() dto: AiChatDto,
    @UniversityScopeParam() scope: UniversityScope,
    @Res() res: Response,
  ) {
    const stream = await this.postsService.chatWithPostStream(id, dto, scope)
    const iterator = stream[Symbol.asyncIterator]()

    // The first event is pulled BEFORE a single header goes out, and that ordering is the whole
    // reason this handler is written by hand. Everything that can fail up front — an unconfigured
    // provider (503), a rate-limited first call (503), a post that cannot be read (404/403) —
    // fails here, while the response is still an ordinary one that HttpExceptionFilter can turn
    // into a real status code. The frontend's error copy is keyed on those codes.
    const first = await iterator.next()

    let clientGone = false
    res.on('close', () => {
      clientGone = true
    })

    res.writeHead(200, SSE_HEADERS)
    res.flushHeaders?.()

    try {
      for (let result = first; !result.done; result = await iterator.next()) {
        if (clientGone) break
        res.write(formatSseEvent(result.value))
      }
    } catch (err) {
      // Past this point the status line has been sent and cannot be changed, so a failure has to
      // travel as an event. It carries the status the client would otherwise have read off the
      // response, so a mid-stream 429 still renders as "the AI service is busy" rather than as an
      // answer that simply stopped mid-sentence.
      const status = err instanceof HttpException ? err.getStatus() : 500
      const message =
        err instanceof HttpException ? err.message : 'Something went wrong. Please try again.'
      this.logger.warn(`AI chat stream failed for post ${id} after opening: ${String(err)}`)
      if (!clientGone) res.write(formatSseEvent({ type: 'error', status, message }))
    } finally {
      // Runs on the client-disconnect break too, and `return()` is what propagates the abort down
      // to the provider so a browser tab closing stops the generation.
      await iterator.return?.()
      res.end()
    }
  }

  @Post(':id/summarize')
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Summary generation started')
  summarize(
    @Param('id') id: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.regenerateSummary(
      id,
      session.user.id,
      session.user.role as UserRole,
      scope,
    )
  }

  @Post(':id/tags')
  @ApiOkResponse({ type: PostDetailEntity })
  @ResponseMessage('Tags added successfully')
  addTags(
    @Param('id') id: string,
    @Body() dto: TagPostDto,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.tagPost(
      id,
      dto.tags,
      session.user.id,
      session.user.role as UserRole,
      scope,
    )
  }

  @Delete(':id/tags/:tagId')
  @ResponseMessage('Tag removed successfully')
  removeTag(
    @Param('id') id: string,
    @Param('tagId') tagId: string,
    @Session() session: UserSession,
    @UniversityScopeParam() scope: UniversityScope,
  ) {
    return this.postsService.untagPost(
      id,
      tagId,
      session.user.id,
      session.user.role as UserRole,
      scope,
    )
  }
}
