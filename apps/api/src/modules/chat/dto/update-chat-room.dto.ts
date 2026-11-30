import { CHAT_LIMITS } from '@unishare/config'
import { IsString, IsOptional, MinLength, MaxLength, IsUrl } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'

export class UpdateChatRoomDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: CHAT_LIMITS.roomNameMax })
  @IsString()
  @MinLength(1)
  @MaxLength(CHAT_LIMITS.roomNameMax)
  @IsOptional()
  name?: string

  @ApiPropertyOptional({ maxLength: 500 })
  @IsUrl({ protocols: ['https'] })
  @MaxLength(500)
  @IsOptional()
  imageUrl?: string
}
