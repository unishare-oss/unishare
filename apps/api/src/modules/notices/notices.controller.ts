import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common'
import {
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger'
import { OptionalAuth, Roles, Session } from '@thallesp/nestjs-better-auth'
import type { Request } from 'express'
import { ResponseMessage } from '@/common/decorators/response-message.decorator'
import type { UserSession } from '@/auth/auth.config'
import { NoticesService } from './notices.service'
import { CreateSiteNoticeDto, UpdateSiteNoticeDto } from './dto/site-notice.dto'
import { SiteNoticeEntity } from './entities/site-notice.entity'

@ApiTags('notices')
@Controller('notices')
export class NoticesController {
  constructor(private readonly noticesService: NoticesService) {}

  /**
   * What to show at the top of the app right now. Open to everyone, signed out included, so a
   * maintenance notice reaches the people it is meant to warn.
   */
  @Get('active')
  @OptionalAuth()
  @ApiOkResponse({ type: [SiteNoticeEntity] })
  @ResponseMessage('Active notices fetched successfully')
  findActive(@Req() request: Request & { session?: UserSession | null }) {
    return this.noticesService.findActive(request.session?.user?.universityId ?? null)
  }
}

@ApiTags('admin')
@Controller('admin/notices')
export class AdminNoticesController {
  constructor(private readonly noticesService: NoticesService) {}

  @Get()
  @Roles(['ADMIN'])
  @ApiOkResponse({ type: [SiteNoticeEntity] })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ResponseMessage('Notices fetched successfully')
  findAll() {
    return this.noticesService.findAll()
  }

  @Post()
  @Roles(['ADMIN'])
  @ApiCreatedResponse({ type: SiteNoticeEntity })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ResponseMessage('Notice created successfully')
  create(@Body() dto: CreateSiteNoticeDto, @Session() session: UserSession) {
    return this.noticesService.create(dto, session.user.id)
  }

  @Patch(':id')
  @Roles(['ADMIN'])
  @ApiOkResponse({ type: SiteNoticeEntity })
  @ApiNotFoundResponse({ description: 'Notice not found' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ResponseMessage('Notice updated successfully')
  update(@Param('id') id: string, @Body() dto: UpdateSiteNoticeDto) {
    return this.noticesService.update(id, dto)
  }

  @Delete(':id')
  @Roles(['ADMIN'])
  @ApiNotFoundResponse({ description: 'Notice not found' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  @ResponseMessage('Notice deleted successfully')
  remove(@Param('id') id: string) {
    return this.noticesService.remove(id)
  }
}
