import { DEPARTMENT_LIMITS } from '@unishare/config'
import { ApiProperty } from '@nestjs/swagger'
import { IsString, MaxLength, MinLength } from 'class-validator'

export class CreateDepartmentDto {
  @ApiProperty({ minLength: DEPARTMENT_LIMITS.nameMin, maxLength: DEPARTMENT_LIMITS.nameMax })
  @IsString()
  @MinLength(DEPARTMENT_LIMITS.nameMin)
  @MaxLength(DEPARTMENT_LIMITS.nameMax)
  name: string

  @ApiProperty()
  @IsString()
  facultyId: string
}
