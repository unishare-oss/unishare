import { ApiProperty } from '@nestjs/swagger'

export class AssistantConversationEntity {
  @ApiProperty() id!: string
  @ApiProperty() title!: string
  @ApiProperty() createdAt!: Date
  @ApiProperty() updatedAt!: Date
}

export class AssistantMessageEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['USER', 'MODEL'] }) role!: 'USER' | 'MODEL'
  @ApiProperty() content!: string
  @ApiProperty() createdAt!: Date
}

export class AssistantStatusEntity {
  @ApiProperty() enabled!: boolean
  @ApiProperty() remainingToday!: number
}
