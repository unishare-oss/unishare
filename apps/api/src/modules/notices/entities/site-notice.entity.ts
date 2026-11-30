import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { SiteNoticeKind } from '@/generated/prisma/client'

export class SiteNoticeEntity {
  @ApiProperty()
  id: string

  @ApiProperty({ enum: SiteNoticeKind })
  kind: SiteNoticeKind

  @ApiProperty()
  message: string

  @ApiPropertyOptional({ nullable: true, type: String })
  linkUrl: string | null

  @ApiPropertyOptional({ nullable: true, type: String })
  linkLabel: string | null

  @ApiPropertyOptional({ nullable: true, type: String })
  universityId: string | null

  @ApiProperty()
  startsAt: Date

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  endsAt: Date | null
}
