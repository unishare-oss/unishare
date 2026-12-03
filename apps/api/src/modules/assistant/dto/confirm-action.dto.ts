import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsObject, IsOptional } from 'class-validator'

/**
 * The student's changes from the confirm card, by field key: `{ body: "Thanks a lot!" }`. Only
 * the fields the action lists as `editable` are accepted, each checked by its write tool's own
 * schema (see `AgentToolsService.withEdits`).
 */
export class ConfirmActionDto {
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { body: 'Thanks, this helped a lot!' },
  })
  @IsOptional()
  @IsObject()
  edits?: Record<string, string>
}
