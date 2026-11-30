import { REPORT_LIMITS } from '@unishare/config'
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ReportReason } from '@/generated/prisma/client'

export class CreateReportDto {
  @ApiProperty({ enum: ReportReason, description: 'Reason for report' })
  @IsEnum(ReportReason)
  reason: ReportReason

  @ApiPropertyOptional({ description: 'Optional context/details for the report' })
  @IsOptional()
  @IsString()
  @MaxLength(REPORT_LIMITS.commentMax)
  comment?: string
}
