import { COMMENT_LIMITS } from '@unishare/config'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class CreateCommentDto {
  @ApiProperty({ minLength: 1, maxLength: COMMENT_LIMITS.contentMax })
  @IsString()
  @MinLength(1)
  @MaxLength(COMMENT_LIMITS.contentMax)
  content: string

  @ApiPropertyOptional({
    description: 'Parent comment ID when creating a nested reply.',
  })
  @IsOptional()
  @IsString()
  parentId?: string

  @ApiPropertyOptional({
    type: [String],
    maxItems: 20,
    description: 'Ids of people mentioned. Only people with a follow link to the author are kept.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(COMMENT_LIMITS.mentionsMax)
  @IsString({ each: true })
  mentions?: string[]
}
