import { NotFoundException } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { Test } from '@nestjs/testing'
import { FilesController } from './files.controller'
import { FilesService } from './files.service'

describe('FilesController reading doc', () => {
  it('documents the reading doc blocks for the web client', async () => {
    const module = await Test.createTestingModule({
      controllers: [FilesController],
      providers: [{ provide: FilesService, useValue: {} }],
    }).compile()
    const app = module.createNestApplication()
    try {
      const { paths, components } = SwaggerModule.createDocument(app, new DocumentBuilder().build())
      const responses = paths['/posts/{postId}/files/{fileId}/reading-doc']?.get?.responses
      expect(responses?.['200']).toMatchObject({
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/ReadingDocEntity' } },
        },
      })
      expect(responses?.['404']).toBeDefined()
      expect(components?.schemas?.ReadingDocEntity).toMatchObject({
        properties: {
          blocks: {
            type: 'array',
            items: {
              oneOf: expect.arrayContaining([
                { $ref: '#/components/schemas/ReadingHeadingEntity' },
                { $ref: '#/components/schemas/ReadingParagraphEntity' },
                { $ref: '#/components/schemas/ReadingListBlockEntity' },
              ]),
            },
          },
        },
      })
      expect(components?.schemas?.ReadingListBlockEntity).toMatchObject({
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'array',
              items: { $ref: '#/components/schemas/ReadingTextRunEntity' },
            },
          },
        },
      })
    } finally {
      await app.close()
    }
  })

  it('delegates the path params and university scope to the scoped service', async () => {
    const getReadingDoc = jest.fn().mockRejectedValue(new NotFoundException())
    const controller = new FilesController({ getReadingDoc } as unknown as FilesService)
    const scope = { kind: 'university', universityId: 'uni-1' } as const

    await expect(controller.getReadingDoc('p1', 'f1', scope)).rejects.toThrow(NotFoundException)
    expect(getReadingDoc).toHaveBeenCalledWith('p1', 'f1', scope)
  })
})
