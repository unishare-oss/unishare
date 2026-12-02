import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { AssistantActionStatus, AssistantRole } from '@/generated/prisma/enums'
import { SURFACE_KINDS, type SurfaceKind } from '@/modules/agent-tools/surfaces/surface.types'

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

/** A field the confirm card lets the student change before it runs. */
export class AssistantEditableFieldEntity {
  @ApiProperty({ example: 'body' }) key!: string
  @ApiProperty({ example: 'Comment' }) label!: string
  @ApiProperty({ example: 'Thanks, this helped!' }) value!: string
  @ApiProperty({ description: 'In characters (code points)' }) maxLength!: number
  @ApiProperty() required!: boolean
  @ApiProperty() multiline!: boolean
}

export class AssistantActionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ example: 'comment_on_post' }) tool!: string
  @ApiProperty({ example: 'Comment "Thanks!" on Week 1' }) summary!: string
  @ApiProperty({ example: 'Post comment', description: 'What the confirm button says' })
  confirmLabel!: string
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    example: 'reaction:LOVE',
    description: 'An icon for the confirm button, by name; the page picks the picture',
  })
  confirmIcon?: string | null
  @ApiProperty({
    type: [AssistantEditableFieldEntity],
    description: 'Fields the card may change; empty once the action is decided',
  })
  editable!: AssistantEditableFieldEntity[]
  @ApiProperty({ enum: AssistantActionStatus, enumName: 'AssistantActionStatus' })
  status!: AssistantActionStatus
  @ApiPropertyOptional({ nullable: true, type: Object }) result?: unknown
  @ApiProperty() createdAt!: Date
  @ApiPropertyOptional({ nullable: true, type: Date }) decidedAt?: Date | null
}

export class AssistantSurfaceEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: SURFACE_KINDS, enumName: 'AssistantSurfaceKind' }) kind!: SurfaceKind
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description: 'A2UI v1.0 messages, basic catalog',
  })
  messages!: Record<string, unknown>[]
  @ApiPropertyOptional({
    nullable: true,
    type: 'array',
    // The element depends on the surface kind: quiz answers are objects, card backs are text.
    items: {},
    description: 'What the student checks or reveals, kept outside the surface',
  })
  answers?: unknown[]
  @ApiProperty() createdAt!: Date
}

export class AssistantActionDecisionEntity {
  @ApiProperty() id!: string
  @ApiProperty({ enum: ['CONFIRMED', 'CANCELLED', 'FAILED'] })
  status!: Extract<AssistantActionStatus, 'CONFIRMED' | 'CANCELLED' | 'FAILED'>
  @ApiPropertyOptional({ nullable: true, type: Object }) result?: unknown
  @ApiPropertyOptional() error?: string
}
