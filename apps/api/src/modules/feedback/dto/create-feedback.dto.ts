import { FEEDBACK_LIMITS } from '@unishare/config'
import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'
import { FeedbackType } from '@/generated/prisma/client'

export class CreateFeedbackDto {
  @ApiProperty({ enum: FeedbackType, description: 'Type of feedback' })
  @IsEnum(FeedbackType)
  type: FeedbackType

  @ApiProperty({
    description: 'Feedback message',
    minLength: FEEDBACK_LIMITS.messageMin,
    maxLength: FEEDBACK_LIMITS.messageMax,
  })
  @IsString()
  @MinLength(FEEDBACK_LIMITS.messageMin)
  @MaxLength(FEEDBACK_LIMITS.messageMax)
  message: string
}
