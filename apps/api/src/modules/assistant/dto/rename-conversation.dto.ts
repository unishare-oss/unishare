import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsString, MaxLength, MinLength } from 'class-validator'
import { ASSISTANT_LIMITS } from '@unishare/config'

export class RenameConversationDto {
  @ApiProperty({ minLength: 1, maxLength: ASSISTANT_LIMITS.titleMax })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(ASSISTANT_LIMITS.titleMax)
  title!: string
}
