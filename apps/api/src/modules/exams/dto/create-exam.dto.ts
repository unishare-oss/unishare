import { EXAM_LIMITS } from '@unishare/config'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class CreateExamDto {
  @ApiProperty()
  @IsString()
  courseId: string

  @ApiProperty({ minLength: EXAM_LIMITS.titleMin, maxLength: EXAM_LIMITS.titleMax })
  @IsString()
  @MinLength(EXAM_LIMITS.titleMin)
  @MaxLength(EXAM_LIMITS.titleMax)
  title: string

  @ApiProperty()
  @IsDateString()
  startsAt: string

  @ApiPropertyOptional({ nullable: true, type: String })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: EXAM_LIMITS.roomMax })
  @IsOptional()
  @IsString()
  @MaxLength(EXAM_LIMITS.roomMax)
  examRoom?: string | null

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: EXAM_LIMITS.notesMax })
  @IsOptional()
  @IsString()
  @MaxLength(EXAM_LIMITS.notesMax)
  notes?: string | null
}
