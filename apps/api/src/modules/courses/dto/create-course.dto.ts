import { COURSE_LIMITS } from '@unishare/config'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator'

export class CreateCourseDto {
  @ApiProperty({ minLength: COURSE_LIMITS.codeMin, maxLength: COURSE_LIMITS.codeMax })
  @IsString()
  @MinLength(COURSE_LIMITS.codeMin)
  @MaxLength(COURSE_LIMITS.codeMax)
  code: string

  @ApiProperty({ minLength: COURSE_LIMITS.nameMin, maxLength: COURSE_LIMITS.nameMax })
  @IsString()
  @MinLength(COURSE_LIMITS.nameMin)
  @MaxLength(COURSE_LIMITS.nameMax)
  name: string

  @ApiPropertyOptional({ nullable: true, type: Number, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  yearLevel?: number | null

  @ApiProperty()
  @IsString()
  departmentId: string
}
