import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDocxReadingDoc } from './docx-reading-doc'

const fixture = (name: string) => readFileSync(join(__dirname, '../../../test/fixtures', name))

describe('buildDocxReadingDoc', () => {
  it('converts a Word document into page-free blocks and a raster image asset', async () => {
    const result = await buildDocxReadingDoc(fixture('reading.docx'), 'f1')

    expect(result).toEqual({
      status: 'READY',
      doc: {
        version: expect.any(Number),
        source: 'docx',
        blocks: [
          { type: 'heading', level: 1, text: 'Vectors & scalars' },
          {
            type: 'paragraph',
            runs: [
              { text: 'Magnitude', bold: true },
              { text: ' and ' },
              { text: 'direction', italic: true },
            ],
          },
          { type: 'list', ordered: false, items: [[{ text: 'Choose a basis' }]] },
          { type: 'paragraph', runs: [{ text: 'Scalar | Speed' }] },
          { type: 'image', fileKey: 'reading/f1/1.png', alt: 'Chart & axes "A"' },
          { type: 'paragraph', runs: [{ text: '<script>example</script>' }] },
        ],
      },
      images: [
        { fileKey: 'reading/f1/1.png', contentType: 'image/png', bytes: expect.any(Buffer) },
      ],
    })
  })

  it('skips SVG and images over 5 MB while preserving the text', async () => {
    const result = await buildDocxReadingDoc(fixture('reading-skipped-images.docx'), 'f1')

    expect(result).toMatchObject({ status: 'READY', images: [] })
    expect(result.doc?.blocks.some((block) => block.type === 'image')).toBe(false)
  })
})
