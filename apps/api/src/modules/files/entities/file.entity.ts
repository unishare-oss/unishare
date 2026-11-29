import { ApiProperty } from '@nestjs/swagger'

export class FileEntity {
  @ApiProperty()
  id: string

  @ApiProperty()
  key: string

  @ApiProperty()
  name: string

  @ApiProperty()
  size: number

  @ApiProperty()
  mimeType: string

  @ApiProperty()
  createdAt: Date

  @ApiProperty()
  downloads: number

  @ApiProperty({ required: false, nullable: true })
  copiedFromUrl?: string | null

  @ApiProperty({ required: false, nullable: true })
  copiedAt?: Date | null
}
