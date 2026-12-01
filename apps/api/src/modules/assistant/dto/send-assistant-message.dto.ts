import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator'
import { ASSISTANT_LIMITS } from '@unishare/config'

/** A path on this site: URL path characters only, so nothing else reaches the system prompt. */
const SITE_PATH = /^\/(?!\/)[A-Za-z0-9\-._~%/]*$/
/** A post or course id (cuid, or a seeded id such as demo-post-1). */
const ID = /^[A-Za-z0-9_-]+$/

/**
 * The page a message was sent from. Only ids: access is still checked when a tool reads them.
 * These go into the system prompt, so each must look like an id or a path and nothing more.
 */
export class PageContextDto {
  @ApiProperty({ maxLength: 200, example: '/posts/abc' })
  @IsString()
  @MaxLength(200)
  @Matches(SITE_PATH, { message: 'route must be a path on this site' })
  route!: string

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID, { message: 'postId must be an id' })
  postId?: string

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(ID, { message: 'courseId must be an id' })
  courseId?: string
}

export class SendAssistantMessageDto {
  @ApiProperty({ minLength: 1, maxLength: ASSISTANT_LIMITS.messageMax })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(ASSISTANT_LIMITS.messageMax)
  text!: string

  @ApiPropertyOptional({ type: PageContextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageContextDto)
  context?: PageContextDto
}
