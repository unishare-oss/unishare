import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { AssistantActionStatus, AssistantRole } from '@/generated/prisma/enums'

export class AssistantConversationEntity {
  @ApiProperty() id!: string
  @ApiProperty() title!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty() updatedAt!: Date
}

export class AssistantMessageEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: AssistantRole, enumName: 'AssistantRole' }) role!: AssistantRole
  @ApiProperty() content!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty({ type: [String], description: 'Controls this reply pointed at (point_at)' })
  pointedAt!: string[]
}

export class AssistantStatusEntity {
  @ApiProperty() enabled!: boolean
  @ApiProperty() remainingToday!: number
}

export class AssistantActionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ example: 'comment_on_post' }) tool!: string
  @ApiProperty({ example: 'Comment "Thanks!" on Week 1' }) summary!: string
  @ApiProperty({ enum: AssistantActionStatus, enumName: 'AssistantActionStatus' })
  status!: AssistantActionStatus
  @ApiPropertyOptional({ nullable: true, type: Object }) result?: unknown
  @ApiProperty() createdAt!: Date
  @ApiPropertyOptional({ nullable: true, type: Date }) decidedAt?: Date | null
}

export class AssistantActionDecisionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['CONFIRMED', 'CANCELLED', 'FAILED'] })
  status!: Extract<AssistantActionStatus, 'CONFIRMED' | 'CANCELLED' | 'FAILED'>
  @ApiPropertyOptional({ nullable: true, type: Object }) result?: unknown
  @ApiPropertyOptional() error?: string
}
