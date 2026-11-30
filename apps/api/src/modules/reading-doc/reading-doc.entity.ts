import { ApiExtraModels, ApiProperty, ApiPropertyOptional, getSchemaPath } from '@nestjs/swagger'
import type { ReadingBlock, ReadingDoc, TextRun } from './reading-doc.types'

class ReadingTextRunEntity implements TextRun {
  @ApiProperty()
  text: string

  @ApiPropertyOptional()
  bold?: boolean

  @ApiPropertyOptional()
  italic?: boolean
}

class ReadingHeadingEntity implements Extract<ReadingBlock, { type: 'heading' }> {
  @ApiProperty({ enum: ['heading'] })
  type: 'heading'

  @ApiProperty({ enum: [1, 2, 3] })
  level: 1 | 2 | 3

  @ApiProperty()
  text: string

  @ApiPropertyOptional()
  page?: number
}

class ReadingParagraphEntity implements Extract<ReadingBlock, { type: 'paragraph' }> {
  @ApiProperty({ enum: ['paragraph'] })
  type: 'paragraph'

  @ApiProperty({ type: [ReadingTextRunEntity] })
  runs: TextRun[]

  @ApiPropertyOptional()
  page?: number
}

class ReadingListBlockEntity implements Extract<ReadingBlock, { type: 'list' }> {
  @ApiProperty({ enum: ['list'] })
  type: 'list'

  @ApiProperty()
  ordered: boolean

  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { $ref: getSchemaPath(ReadingTextRunEntity) } },
  })
  items: TextRun[][]

  @ApiPropertyOptional()
  page?: number
}

class ReadingFigureEntity implements Extract<ReadingBlock, { type: 'figure' }> {
  @ApiProperty({ enum: ['figure'] })
  type: 'figure'

  @ApiProperty()
  page: number

  @ApiProperty({ type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 })
  box: [number, number, number, number]
}

class ReadingImageEntity implements Extract<ReadingBlock, { type: 'image' }> {
  @ApiProperty({ enum: ['image'] })
  type: 'image'

  @ApiProperty()
  fileKey: string

  @ApiPropertyOptional()
  alt?: string

  @ApiPropertyOptional({ description: 'Time-limited browser URL for the stored image' })
  url?: string
}

const blockEntities = [
  ReadingHeadingEntity,
  ReadingParagraphEntity,
  ReadingListBlockEntity,
  ReadingFigureEntity,
  ReadingImageEntity,
]

@ApiExtraModels(ReadingTextRunEntity, ...blockEntities)
export class ReadingDocEntity implements ReadingDoc {
  @ApiProperty()
  version: number

  @ApiProperty({ enum: ['pdf', 'docx'] })
  source: ReadingDoc['source']

  @ApiProperty({
    type: 'array',
    items: { oneOf: blockEntities.map((entity) => ({ $ref: getSchemaPath(entity) })) },
  })
  blocks: ReadingBlock[]
}
