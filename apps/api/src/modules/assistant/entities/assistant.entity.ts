import { ApiProperty } from '@nestjs/swagger'

export class AssistantConversationEntity {
  @ApiProperty() id!: string
  @ApiProperty() title!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty() updatedAt!: Date
}

export class WebSourceEntity {
  @ApiProperty() uri!: string
  @ApiProperty() title!: string
}

export class AssistantMessageEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['USER', 'MODEL'] }) role!: 'USER' | 'MODEL'
  @ApiProperty() content!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty({ type: [String], description: 'Controls this reply pointed at (point_at)' })
  pointedAt!: string[]
  @ApiProperty({ type: [WebSourceEntity], description: 'Web pages a Google Search answer used' })
  webSources!: WebSourceEntity[]
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      "Google's Search Suggestions HTML, shown with a grounded answer as its terms require",
  })
  searchSuggestions!: string | null
}

export class AssistantStatusEntity {
  @ApiProperty() enabled!: boolean
  @ApiProperty() remainingToday!: number
}

export class AssistantActionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ example: 'comment_on_post' }) tool!: string
  @ApiProperty({ example: 'Comment "Thanks!" on Week 1' }) summary!: string
  @ApiProperty({ enum: ['PENDING', 'RUNNING', 'CONFIRMED', 'CANCELLED', 'FAILED'] })
  status!: string
  @ApiProperty({ required: false, nullable: true, type: Object }) result?: unknown
  @ApiProperty() createdAt!: Date
  @ApiProperty({ required: false, nullable: true, type: Date }) decidedAt?: Date | null
}

export class AssistantActionDecisionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['CONFIRMED', 'CANCELLED', 'FAILED'] }) status!: string
  @ApiProperty({ required: false, nullable: true, type: Object }) result?: unknown
  @ApiProperty({ required: false }) error?: string
}
