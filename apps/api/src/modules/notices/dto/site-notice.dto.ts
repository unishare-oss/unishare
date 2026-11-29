import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator'
import { SiteNoticeKind } from '@/generated/prisma/client'

export const NOTICE_MESSAGE_MAX = 280

export class CreateSiteNoticeDto {
  @ApiProperty({ enum: SiteNoticeKind })
  @IsEnum(SiteNoticeKind)
  kind: SiteNoticeKind

  @ApiProperty({ minLength: 3, maxLength: NOTICE_MESSAGE_MAX })
  // Trimmed first, so a message of only spaces fails the length check.
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(NOTICE_MESSAGE_MAX)
  message: string

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: 500 })
  @IsOptional()
  @ValidateIf((o: CreateSiteNoticeDto) => o.linkUrl != null && o.linkUrl !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  linkUrl?: string | null

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  linkLabel?: string | null

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'One university to show it to; leave out for every university',
  })
  @IsOptional()
  @IsString()
  universityId?: string | null

  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'Defaults to now' })
  // Leaving it out is fine; null is not, since every notice has a start.
  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Date)
  @IsDate()
  startsAt?: Date

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    format: 'date-time',
    description: 'Leave out to keep it up until it is ended by hand',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endsAt?: Date | null
}

/**
 * Every field optional. A null is still checked, so `{ "message": null }` is a 400 rather than a crash;
 * the fields that may be null (link, university, end) allow it with their own `@IsOptional`.
 */
export class UpdateSiteNoticeDto extends PartialType(CreateSiteNoticeDto, {
  skipNullProperties: false,
}) {}
