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

/** The page a message was sent from. Only ids: access is still checked when a tool reads them. */
export class PageContextDto {
  @ApiProperty({ maxLength: 200, example: '/posts/abc' })
  @IsString()
  @MaxLength(200)
  @Matches(/^\/(?!\/)/, { message: 'route must be a path on this site' })
  route!: string

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  postId?: string

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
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
