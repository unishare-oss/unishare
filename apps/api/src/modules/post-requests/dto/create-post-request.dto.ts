import { REQUEST_LIMITS } from '@unishare/config'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

export class CreatePostRequestDto {
  @ApiProperty({ maxLength: REQUEST_LIMITS.titleMax })
  @IsString()
  @IsNotEmpty()
  @MaxLength(REQUEST_LIMITS.titleMax)
  title: string

  @ApiPropertyOptional({ maxLength: REQUEST_LIMITS.descriptionMax })
  @IsOptional()
  @IsString()
  @MaxLength(REQUEST_LIMITS.descriptionMax)
  description?: string

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  courseId: string
}
