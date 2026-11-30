import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { EmbeddingService } from '@/modules/ai/embedding/embedding.service'
import { DocumentExtractorService } from '@/modules/ai/extraction/document-extractor.service'
import { IngestionService } from '@/modules/ai/ingestion/ingestion.service'
import { PrismaService } from '@/prisma/prisma.service'
import { ReadingDocRepository } from './reading-doc.repository'
import { ReadingDocService } from './reading-doc.service'
import type { ReadingBlock, ReadingDoc } from './reading-doc.types'

const fixtures = join(__dirname, '../../../test/fixtures')

describe('Reading doc ingestion', () => {
  it.each<[string, ReadingBlock[]]>([
    [
      'reading-figures.pdf',
      [
        { type: 'figure', page: 1, box: [70, 80, 90, 60] },
        { type: 'figure', page: 3, box: [20, 107, 250, 105] },
      ],
    ],
    ['reading-raster-backgrounds.pdf', [{ type: 'figure', page: 1, box: [30, 130, 240, 137] }]],
  ])(
    'stores the figures from %s after the indexing extractor reads it',
    async (fixture, expected) => {
      const updateMany = jest
        .fn<Promise<{ count: number }>, [{ data: { readingDoc?: ReadingDoc } }]>()
        .mockResolvedValue({ count: 1 })
      const module = await Test.createTestingModule({
        providers: [
          ConfigService,
          DocumentExtractorService,
          IngestionService,
          ReadingDocService,
          ReadingDocRepository,
          { provide: EmbeddingService, useValue: { enabled: false } },
          {
            provide: PrismaService,
            useValue: {
              file: {
                findUnique: async () => ({
                  id: 'f1',
                  key: fixture,
                  mimeType: 'application/pdf',
                  postId: 'p1',
                }),
                updateMany,
              },
            },
          },
        ],
      }).compile()

      try {
        jest
          .spyOn(module.get(DocumentExtractorService), 'download')
          .mockResolvedValue(readFileSync(join(fixtures, fixture)))
        await module.get(IngestionService).ingestFile('f1')

        const reading = updateMany.mock.calls.find(([write]) => write.data.readingDoc)?.[0].data
        expect(reading?.readingDoc?.blocks.filter((block) => block.type === 'figure')).toEqual(
          expected,
        )
        expect(reading).toMatchObject({
          readingStatus: 'READY',
          readingVersion: 6,
          readingDoc: { version: 6 },
        })
      } finally {
        await module.close()
      }
    },
  )
})
