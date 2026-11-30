import { PROFILE_LIMITS } from '@unishare/config'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator'

export class UpdateProfileDto {
  @ApiPropertyOptional({ maxLength: PROFILE_LIMITS.nameMax })
  @IsOptional()
  @IsString()
  @MaxLength(PROFILE_LIMITS.nameMax)
  name?: string

  @ApiPropertyOptional({ maxLength: 500, format: 'uri' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  image?: string

  @ApiPropertyOptional({ maxLength: PROFILE_LIMITS.bioMax })
  @IsOptional()
  @IsString()
  @MaxLength(PROFILE_LIMITS.bioMax)
  bio?: string
}
