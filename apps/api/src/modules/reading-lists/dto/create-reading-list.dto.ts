import { READING_LIST_LIMITS } from '@unishare/config'
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class CreateReadingListDto {
  @ApiProperty({ example: 'Finals Revision' })
  @IsString()
  @MinLength(1)
  @MaxLength(READING_LIST_LIMITS.nameMax)
  name: string

  @ApiPropertyOptional({ example: 'Materials for final exam prep' })
  @IsOptional()
  @IsString()
  @MaxLength(READING_LIST_LIMITS.descriptionMax)
  description?: string

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean
}
