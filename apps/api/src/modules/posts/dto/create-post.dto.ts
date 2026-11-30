import { POST_LIMITS } from '@unishare/config'
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { PostType } from '@/generated/prisma/client'

export class CreatePostDto {
  @ApiProperty({ enum: PostType })
  @IsEnum(PostType)
  type: PostType

  @ApiProperty({
    description: 'Course ID. Must belong to the authenticated user department.',
  })
  @IsString()
  courseId: string

  @ApiProperty({ minLength: POST_LIMITS.titleMin, maxLength: POST_LIMITS.titleMax })
  @IsString()
  @MinLength(POST_LIMITS.titleMin)
  @MaxLength(POST_LIMITS.titleMax)
  title: string

  @ApiProperty({ maxLength: POST_LIMITS.descriptionMax })
  @IsString()
  @MaxLength(POST_LIMITS.descriptionMax)
  description: string

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean

  @IsOptional()
  @ApiPropertyOptional({ maxLength: POST_LIMITS.externalUrlMax })
  @ValidateIf((o: CreatePostDto) => o.externalUrl != null && o.externalUrl !== '')
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(POST_LIMITS.externalUrlMax)
  externalUrl?: string

  @ApiPropertyOptional({ minimum: 1900, maximum: 2100 })
  @ValidateIf((o: CreatePostDto) => o.type === PostType.OLD_QUESTION || o.examYear !== undefined)
  @IsInt()
  @Min(1900)
  @Max(2100)
  examYear?: number

  @ApiProperty({ minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  moduleNumber: number

  @ApiProperty({ minimum: 1, maximum: 6 })
  @IsInt()
  @Min(1)
  @Max(6)
  year: number

  @ApiProperty({ minimum: 1, maximum: 3 })
  @IsInt()
  @Min(1)
  @Max(3)
  semester: number

  @ApiPropertyOptional({
    type: [String],
    example: ['Linear Algebra', 'Calculus'],
    description: 'Array of tag names (max 5 tags)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(0)
  @ArrayMaxSize(POST_LIMITS.tagsMax)
  tags?: string[]
}
